import {cameraReference} from './camera-scene'
import {droneId,frameTimeout} from './camera-profile'

const source={id:droneId,drone:true,zone:null,sector:null}
const invalid='Răspuns incomplet de la server. Verifică arhiva înainte de a continua.'
function archiveEndpoint(mode){
 if(mode==='rgb')return '/api/day-camera'
 if(mode==='thermal')return '/api/day-camera/thermal'
 throw Error('Alege imagine color sau termoviziune.')
}
const validFrame=(f,endpoint)=>Number.isInteger(f?.minute)&&f.url===endpoint+'/'+f.minute&&
 f.dayContext?.day===0&&f.dayContext.minute===f.minute&&Number.isFinite(f.createdAt)
const validArchive=(archive,endpoint)=>Array.isArray(archive?.frames)&&archive.frames.every(f=>validFrame(f,endpoint))&&
 Array.isArray(archive.pending)&&archive.pending.every(Number.isInteger)

async function archiveRequest(request,endpoint,body){
 if(globalThis.location?.protocol==='file:')throw Error('Deschide aplicația prin Porneste-Festival-Twin.cmd pentru a accesa arhiva.')
 const options=body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{method:'GET'}
 let response
 try{
  response=await request(endpoint,{...options,cache:'no-store',signal:AbortSignal.timeout(body?frameTimeout+10000:6000)})
 }catch{
  throw Error(body?'Conexiunea s-a întrerupt. Verifică arhiva înainte de a continua.':'Serverul local nu răspunde.')
 }
 const data=await response.json().catch(()=>null)
 if(!response.ok){
  const error=Error(data?.error||'Nu am putut accesa arhiva. Repornește serverul local.')
  error.pending=data?.pending===true
  throw error
 }
 if(!data)throw Error(invalid)
 return data
}

export async function readArchive(request=fetch,mode='rgb'){
 const endpoint=archiveEndpoint(mode)
 const archive=await archiveRequest(request,endpoint)
 if(!validArchive(archive,endpoint))throw Error(invalid)
 return archive
}

// Called only after explicit approval. Finish the current paid request before
// stopping so its durable result is visible even if the user pauses the batch.
export async function saveMissing({plan,scene,archive,mode='rgb',onProgress=()=>{},shouldStop=()=>false,
 request=fetch,makeGuide=cameraReference}){
 const endpoint=archiveEndpoint(mode)
 if(!validArchive(archive,endpoint))throw Error(invalid)
 const {open,close}=plan
 const reserved=new Set([...archive.pending,...archive.frames.map(f=>f.minute)])
 let reference
 for(const slot of plan.frames){
  const {minute}=slot
  if(reserved.has(minute))continue
  if(shouldStop())break
  reference??=makeGuide(scene)
  const frame={source,scene,mode,at:((minute-1350+1440)%1440)*60,
   count:slot.total,occupancy:slot.occupancy,areas:slot.areas,reference,
   dayContext:{...slot,day:0,open,close}}
  let result
  try{result=await archiveRequest(request,endpoint,{minute,frame})}
  catch(error){
   if(error.pending)onProgress({...archive,pending:[...archive.pending,minute].sort((a,b)=>a-b)})
   throw error
  }
  if(!validFrame(result.frame,endpoint)||result.frame.minute!==minute)throw Error(invalid)
  reserved.add(minute)
  archive={...archive,frames:[...archive.frames,result.frame].sort((a,b)=>a.minute-b.minute)}
  onProgress(archive)
 }
 return archive
}
