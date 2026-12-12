import {createHash} from 'node:crypto'
import {mkdir,readFile,readdir,rename,rmdir,stat,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {imageURL,validDayTime,validDaySource} from './camera-api.mjs'
import {frameTimeout} from './src/festival/camera-profile.js'

const root=fileURLToPath(new URL('./camera-archive/day-1/',import.meta.url))
const rgbPath='/api/day-camera',thermalPath=rgbPath+'/thermal'
const guideLimit=1024*1024,sceneLimit=64*1024,contextLimit=32*1024
const bodyLimit=8*1024*1024+guideLimit+sceneLimit+contextLimit+4096
const types=new Map([['image/png','png'],['image/webp','webp'],['image/jpeg','jpg']])
const minuteKey=/^(?:0|[1-9]\d{0,3})$/
const headers={'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}
const pendingMessage='Cadrul este în curs sau plata nu a putut fi confirmată. Generarea nu se repetă automat.'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

// The existence of a slot is itself the persistent reservation. Only a
// complete, atomically published file makes it available for playback.
async function saved(directory,minute,endpoint){
  const folder=join(directory,String(minute))
  try{
    const meta=JSON.parse(await readFile(join(folder,'metadata.json'),'utf8'))
    if(!types.has(meta?.type)||!validDayTime(minute,meta.dayContext)||!Number.isFinite(meta.createdAt))return null
    const file=join(folder,'frame.'+types.get(meta.type))
    const info=await stat(file)
    if(!info.isFile()||info.size!==meta.size||!info.size)return null
    return {file,type:meta.type,digest:meta.digest,
      frame:{minute,url:endpoint+'/'+minute,dayContext:meta.dayContext,createdAt:meta.createdAt}}
  }catch(e){
    if(e.code==='ENOENT'||e instanceof SyntaxError)return null
    throw e
  }
}

async function list(directory,endpoint){
  let slots
  try{slots=await readdir(directory,{withFileTypes:true})}
  catch(e){if(e.code==='ENOENT')return {frames:[],pending:[]};throw e}
  const frames=[],pending=[]
  const minutes=slots.filter(s=>s.isDirectory()&&minuteKey.test(s.name)).map(s=>+s.name).sort((a,b)=>a-b)
  for(const minute of minutes){
    const entry=await saved(directory,minute,endpoint)
    if(entry)frames.push(entry.frame)
    else pending.push(minute)
  }
  return {frames,pending}
}

export async function dayArchiveRoute(req,res,{generate,directory=root}={}){
  const reply=(status,data)=>{
    if(!res.destroyed)res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data))
  }
  const fail=(status,error,pending=false)=>reply(status,pending?{error,pending:true}:{error})
  const path=req.url.split('?')[0]
  // Keep the existing RGB URLs and numeric folders intact. Each sensor
  // owns its own set of exclusive reservations, even at the same minute.
  const thermal=path===thermalPath||path.startsWith(thermalPath+'/')
  const endpoint=thermal?thermalPath:rgbPath
  if(thermal)directory=join(directory,'thermal')
  let reserved=false
  try{
    if(req.method==='GET'){
      if(path===endpoint)return reply(200,await list(directory,endpoint))
      const key=path.slice(endpoint.length+1)
      if(!path.startsWith(endpoint+'/')||!minuteKey.test(key))return fail(404,'Cadru inexistent.')
      const entry=await saved(directory,Number(key),endpoint)
      if(!entry)return fail(404,'Cadrul nu este disponibil.')
      const bytes=await readFile(entry.file)
      if(hash(bytes)!==entry.digest)return fail(409,'Fișierul salvat este deteriorat.',true)
      if(!res.destroyed)res.writeHead(200,{...headers,'Content-Type':entry.type,'Content-Length':bytes.length}).end(bytes)
      return
    }
    if(path!==endpoint||req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
       !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return fail(403,'Cerere nepermisă.')
    const tooBig=()=>fail(413,'Cererea depășește limita pentru un cadru.')
    if(Number(req.headers['content-length'])>bodyLimit)return tooBig()
    const chunks=[]
    let bytes=0
    for await(const part of req){
      bytes+=part.length
      if(bytes>bodyLimit)return tooBig()
      chunks.push(part)
    }
    let body
    try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return fail(400,'Cerere invalidă.')}
    const {minute,frame}=body??{}
    if(frame?.reference?.length>guideLimit||Buffer.byteLength(JSON.stringify(frame?.scene??null))>sceneLimit||
       Buffer.byteLength(JSON.stringify(frame?.dayContext??null))>contextLimit)return tooBig()
    if(frame?.mode!==(thermal?'thermal':'rgb')||!validDaySource(minute,frame))
      return fail(400,'Verifică ziua, ora, modul dronei și planul GIS.')
    const folder=join(directory,String(minute))
    await mkdir(directory,{recursive:true})
    // mkdir is exclusive across processes, even on different server ports.
    // Never reclaim a slot on a timeout or restart: billing may have occurred.
    try{await mkdir(folder);reserved=true}
    catch(e){
      if(e.code!=='EEXIST')throw e
      const existing=await saved(directory,minute,endpoint)
      if(existing)return reply(200,{frame:existing.frame,cached:true})
      return fail(409,pendingMessage,true)
    }
    if(!generate||res.destroyed){
      await rmdir(folder)
      return fail(503,'Generarea nu este disponibilă.')
    }
    // Finish saving a paid request even if the user closes the browser tab.
    const result=await generate(frame,AbortSignal.timeout(frameTimeout))
    if(!imageURL(result?.image)){
      const status=result?.status
      if(result?.billable===false||result?.billable==null&&[400,401,402,403,404,409,413,429].includes(status)){
        await rmdir(folder)
        return fail(status>=400&&status<=599?status:502,result.error||'Generarea a fost refuzată.')
      }
      return fail(502,pendingMessage,true)
    }
    const [prefix,data]=result.image.split(',')
    const type=prefix.slice(5,-7),image=Buffer.from(data,'base64')
    const meta={type,size:image.length,digest:hash(image),createdAt:Date.now(),dayContext:frame.dayContext}
    const temporary=join(folder,'image.partial')
    await writeFile(join(folder,'metadata.json'),JSON.stringify(meta),{flag:'wx',flush:true})
    await writeFile(temporary,image,{flag:'wx',flush:true})
    await rename(temporary,join(folder,'frame.'+types.get(type)))
    return reply(200,{frame:{minute,url:endpoint+'/'+minute,createdAt:meta.createdAt,dayContext:meta.dayContext},cached:false})
  }catch{
    if(reserved)return fail(502,pendingMessage,true)
    return fail(500,'Nu am putut accesa arhiva de imagini.')
  }
}
