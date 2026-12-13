import {cameraCache} from './camera-cache'

// Build-time constants. A standalone HTML export carries the worker with it.
const source=typeof __DETAIL_WORKER__==='string'?__DETAIL_WORKER__:''
const assets=typeof __DAY_DETAILS__==='object'?__DAY_DETAILS__:{}
const pending=new Map()
const recent=new Map()
const images=new WeakMap()

// Multiple <img> elements also share one decoded image, not just the inference.
export function shareDetail(blob){
 let asset=images.get(blob)
 if(!asset){
  asset={url:URL.createObjectURL(blob),users:0}
  images.set(blob,asset)
 }
 asset.users++
 return {url:asset.url,release(){
  if(!--asset.users){
   URL.revokeObjectURL(asset.url)
   images.delete(blob)
  }
 }}
}

export function registerDetails(frames,mode){
 return frames.map(frame=>({...frame,...assets[mode+'/'+frame.minute]}))
}

function enhance(image,thermal,signal){
 return new Promise(resolve=>{
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
  let worker,timeout
  const abort=()=>finish(null)
  function finish(blob){
   signal.removeEventListener('abort',abort)
   clearTimeout(timeout)
   worker?.terminate()
   URL.revokeObjectURL(url)
   if(image.width)image.close()
   resolve(blob)
  }
  try{
   signal.addEventListener('abort',abort,{once:true})
   worker=new Worker(url)
   worker.onmessage=e=>finish(e.data)
   worker.onerror=()=>finish(null)
   worker.onmessageerror=()=>finish(null)
   timeout=setTimeout(()=>finish(null),45000)
   worker.postMessage({image,thermal},[image])
  }catch{finish(null)}
 })
}

async function generate(key,signature,image,thermal,signal){
 if(signature){
  const saved=await cameraCache.read(key).catch(()=>null)
  if(saved?.signature===signature&&saved.history?.[0] instanceof Blob)return saved.history[0]
 }
 if(signal.aborted||!image.complete||!image.naturalWidth)return null
 const bitmap=await createImageBitmap(image)
 if(signal.aborted){bitmap.close();return null}
 const blob=await enhance(bitmap,thermal,signal)
 if(blob&&signature&&blob.type==='image/jpeg'){
  // One version per sensor and festival minute. Never overwrite an original.
  void cameraCache.write(key,{signature,history:[blob],limit:1}).catch(()=>{})
 }
 return blob
}

// The six camera cards share one job and one cached result per exposure.
// Browser-only albums use their unique blob URL in memory, never a guess by time.
const finished=blob=>({result:Promise.resolve(blob),release(){}})
export function detailFor(frame,mode,image){
 if(!source||!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.createImageBitmap)return finished(null)
 const key='aerial-detail|'+mode+'|'+frame.minute
 const signature=frame.detailHash||null
 const identity=key+'|'+(signature||frame.url)
 if(recent.has(identity))return finished(recent.get(identity))
 let job=pending.get(identity)
 if(!job){
  const controller=new AbortController()
  job={controller,users:0}
  job.result=generate(key,signature,image,mode==='thermal',controller.signal).then(blob=>{
   if(blob){
    recent.set(identity,blob)
    if(recent.size>3)recent.delete(recent.keys().next().value)
   }
   return blob
  }).catch(()=>null).finally(()=>{
   if(pending.get(identity)===job)pending.delete(identity)
  })
  pending.set(identity,job)
 }
 job.users++
 return {result:job.result,release(){
  // Don't queue superseded frames at high playback speeds.
  if(!--job.users&&pending.get(identity)===job){
   pending.delete(identity)
   job.controller.abort()
  }
 }}
}
