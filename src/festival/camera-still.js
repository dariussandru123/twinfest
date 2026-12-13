import {cameraCache} from './camera-cache'

const pending=new Map(),recent=new Map()

// Use the projection itself and the frozen context, never the current clock.
// Identical replays can reuse a frame, including after a page reload.
async function imageKey(frame){
 const bytes=new TextEncoder().encode(JSON.stringify(frame))
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

export async function cameraStill(frame,allow,{cache=cameraCache,request}={}){
 const prefix=frame.poleStill?'pole-still-v1|':'alert-still-v1|'
 const key=await imageKey(frame)
 if(recent.has(key))return recent.get(key)
 if(pending.has(key))return pending.get(key)
 async function load(){
  const keys=(await cache.keys().catch(()=>[])).filter(k=>k.startsWith(prefix)).sort()
  const match=keys.find(k=>k.endsWith('|'+key))
  if(match){
   const saved=await cache.read(match).catch(()=>null)
   const data=saved?.history?.[0]
   if(saved?.signature===key&&typeof data==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(data))return data
  }
  if(!allow)return null
  const image=await request(frame,AbortSignal.timeout(50000))
  recent.set(key,image)
  if(recent.size>6)recent.delete(recent.keys().next().value)
  // Browsers without storage still display the decoded result.
  try{
   await cache.write(prefix+Date.now()+'|'+key,{signature:key,history:[image],limit:1})
   for(const old of keys.slice(0,Math.max(0,keys.length-23)))await cache.remove(old)
  }catch{}
  return image
 }
 // Finish a requested frame even if the user switches cameras. A new viewer
 // joins the same request instead of issuing a second paid edit.
 // A cache-only lookup must never occupy the slot of a paid request.
 if(!allow)return load()
 const locks=globalThis.navigator?.locks
 const job=locks?locks.request(prefix+key,load):load()
 pending.set(key,job)
 try{return await job}finally{pending.delete(key)}
}
