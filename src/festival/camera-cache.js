const storeName='series'

function openCache(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB)return reject(Error('Stocarea locală nu este disponibilă.'))
  const request=globalThis.indexedDB.open('festival-twin-camera',1)
  let blocked=false
  request.onupgradeneeded=()=>request.result.createObjectStore(storeName)
  request.onerror=()=>reject(request.error)
  request.onblocked=()=>{
   blocked=true
   reject(Error('Stocarea seriilor este blocată în altă filă.'))
  }
  request.onsuccess=()=>{
   const db=request.result
   if(blocked)return db.close()
   db.onversionchange=()=>db.close()
   resolve(db)
  }
 })
}

async function transact(mode,operation){
 const db=await openCache()
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName,mode)
   tx.onabort=()=>reject(tx.error||Error('Operația de stocare a fost anulată.'))
   const request=operation(tx.objectStore(storeName))
   // A successful put can still be rolled back if the disk quota is exceeded.
   tx.oncomplete=()=>resolve(request.result)
  })
 }finally{db.close()}
}

export const cameraCache={
 // Claim the next billable slot atomically across tabs, reloads and camera
 // modes. Keep the deadline even if a series is interrupted or removed.
 async reserve(id,at,interval){
  const key='deadline|'+id
  const previous=await transact('readwrite',store=>{
   const read=store.get(key)
   read.onsuccess=()=>{if(!(read.result>at))store.put(at+interval,key)}
   return read
  })
  return previous>at?previous:0
 },
 async keys(){
  const keys=await transact('readonly',store=>store.getAllKeys())
  return keys.filter(key=>typeof key==='string')
 },
 async read(key){
  return transact('readonly',store=>store.get(key))
 },
 async write(key,{signature,history,limit}){
  await transact('readwrite',store=>store.put({signature,history,limit},key))
 },
 async remove(key){
  await transact('readwrite',store=>store.delete(key))
 }
}
