import {parseEnv} from 'node:util'
import {readLocal} from './env.mjs'

// Only follow redirects to validated basemap assets. Never forward browser credentials.
// CARTO also uses tiles.basemaps.cartocdn.com for TileJSON, PBF and fonts.
const cdn=/^(?:[a-z0-9-]+\.)?basemaps\.cartocdn\.com$/i
const prefix='/api/carto/'
function supported(url){
  return url.protocol==='https:'&&cdn.test(url.hostname)&&!url.port&&!url.username&&!url.password&&
    /^\/(?:v|gl|rastertiles|vector|fonts|glyphs|tiles|styles|data)\/.+\.(?:json|png|pbf|mvt)$/i.test(url.pathname)
}
export async function basemapKey(){
  const local=parseEnv(await readLocal('.env.local')).CARTO_API_KEY?.trim()
  return local||parseEnv(await readLocal('.env')).CARTO_API_KEY?.trim()||process.env.CARTO_API_KEY?.trim()
}

// In particular, never put the upstream key into style.json or tiles.json.
// Keep braces intact so MapLibre can still substitute {z}, {fontstack}, etc.
function localResource(value,origin,upstream){
  const u=new URL(value,upstream)
  if(!supported(u))throw Error('Invalid map resource')
  u.searchParams.delete('key')
  const template=(u.pathname+u.search).replace(/%7B/gi,'{').replace(/%7D/gi,'}')
  return origin+prefix+u.hostname+template
}

function localStyle(data,origin,upstream){
  const local=value=>localResource(value,origin,upstream)
  const rewrite=source=>{
    if(source.url)source.url=local(source.url)
    if(source.tiles)source.tiles=source.tiles.map(local)
  }
  if(data.sources){
    for(const [id,source] of Object.entries(data.sources)){
      if(source.type!=='vector')delete data.sources[id]
      else rewrite(source)
    }
    if(data.glyphs)data.glyphs=local(data.glyphs)
    // The local coast renderer uses its own layers and no provider sprites.
    delete data.sprite
  }else rewrite(data)
  return JSON.stringify(data)
}

let lastStatus=null
export async function cartoRoute(req,res,{getKey=basemapKey,request=fetch}={}){
  const fail=(code,status='unavailable')=>{
    lastStatus=status
    return res.writeHead(code,{'Cache-Control':'no-store'}).end()
  }
  if(req.method!=='GET')return fail(405)
  if(req.headers['sec-fetch-site']==='cross-site')return fail(403)
  try{
    if(req.url===prefix+'status'){
      const configured=!!(await getKey())
      return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store',
        'Cross-Origin-Resource-Policy':'same-origin'}).end(JSON.stringify({configured,status:configured?lastStatus:'missing'}))
    }
    const origin='http://'+req.headers.host
    let target=new URL('https://'+req.url.slice(prefix.length))
    if(!supported(target))return fail(404)
    const key=await getKey()
    if(!key)return fail(503,'missing')
    const signal=AbortSignal.timeout(9000)
    let upstream
    for(let i=0;i<3;i++){
      target.searchParams.set('key',key)
      upstream=await request(target.href,{redirect:'manual',signal})
      if(![301,302,303,307,308].includes(upstream.status))break
      const next=upstream.headers.get('location')
      if(!next)return fail(502)
      target=new URL(next,target)
      if(!supported(target))return fail(502)
    }
    if([401,403].includes(upstream.status))return fail(upstream.status,'refused')
    if(upstream.status===429)return fail(429,'limit')
    if(!upstream.ok)return fail(upstream.status===404?404:502)
    const json=target.pathname.endsWith('.json'),png=target.pathname.endsWith('.png')
    let body
    if(json){
      const text=localStyle(await upstream.json(),origin,target)
      if(text.includes(key)||text.includes(encodeURIComponent(key)))return fail(502)
      body=Buffer.from(text)
    }else{
      body=Buffer.from(await upstream.arrayBuffer())
      if(png&&body.readUInt32BE(0)!==0x89504e47)return fail(502)
      if(!png&&/json|html|text\//i.test(upstream.headers.get('content-type')||''))return fail(502)
    }
    lastStatus='ok'
    res.writeHead(200,{
      'Content-Type':json?'application/json':png?'image/png':'application/x-protobuf',
      'Cache-Control':json?'no-store':'private, max-age=3600',
      'Cross-Origin-Resource-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff'
    }).end(body)
  }catch(error){return fail(502,error.cause?.code||error.name==='TimeoutError'?'network':'unavailable')}
}
