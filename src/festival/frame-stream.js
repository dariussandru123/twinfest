import {cameraStill} from './camera-still'
import {snapshot,sectors} from './monitoring'
import {cameraScene,cameraReference,overviewPoint,overviewShapes} from './camera-scene'
import {anchors} from './plan'
import {analyzeFrame} from './photo-analysis'
import {usesDronePhoto} from './drone-reference'
import {cameraRevision,frameInterval,replayInterval,frameTimeout} from './camera-profile'

const endpoint='/api/camera'
const restart='Repornește serverul cu Porneste-Festival-Twin.cmd pentru a activa imaginile AI.'
const isImage=value=>typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(value)
export const frameKey=(id,mode)=>id+'-'+mode
export const activeFeeds=feeds=>Object.values(feeds).filter(f=>f.active)
export const MAX_STREAMS=3

async function localAPI(options,path=endpoint){
 if(globalThis.location?.protocol==='file:')throw Error('Deschide aplicația prin Porneste-Festival-Twin.cmd pentru a genera imagini.')
 let res
 try{res=await fetch(path,{cache:'no-store',...options})}
 catch(e){
  if(e.name==='AbortError')throw e
  throw Error(e.name==='TimeoutError'?'Cererea a expirat. Generarea s-a oprit.':'Serverul local nu răspunde. '+restart)
 }
 if(res.status===404||!res.headers.get('content-type')?.includes('application/json'))throw Error(restart)
 const data=await res.json().catch(()=>null)
 if(!res.ok||!data)throw Error(data?.error||'Răspuns incomplet de la server.')
 return data
}
export async function cameraConfig(){
 const config=await localAPI({signal:AbortSignal.timeout(6000)})
 if(config.revision!==cameraRevision||!config.profileId)throw Error('Repornește serverul cu Porneste-Festival-Twin.cmd pentru a actualiza setările camerelor.')
 return config
}
export async function generateFrame(payload,signal){
 const body=JSON.stringify(payload)
 const {image}=await localAPI({method:'POST',headers:{'Content-Type':'application/json'},
   body,signal:AbortSignal.any([signal,AbortSignal.timeout(frameTimeout+10000)])},payload.incident?endpoint+'/alert':endpoint)
 if(!isImage(image))throw Error('Răspunsul nu conține un cadru valid.')
 const check=new Image()
 check.src=image
 await check.decode().catch(()=>{throw Error('Imaginea generată nu se poate afișa.')})
 signal.throwIfAborted()
 return image
}

export const BATCH_SIZES=[10,11,12,13,14,15]
export const complete=f=>!!f&&f.history.length===f.limit
export const displayed=f=>f?.history[f.index]
const allowed=(source,mode)=>mode==='rgb'||(mode==='thermal'&&source.drone)
const intervalMs=frameInterval*1000
const replayMs=replayInterval*1000
const signature=scene=>JSON.stringify([frameInterval,scene,scene.site?.overview?overviewShapes(scene):null])
const storageKey=(key,profileId)=>[cameraRevision,profileId,frameInterval,key].join('|')

function savedProfiles(keys){
 const result=new Map()
 for(const savedKey of keys){
  const [version,profile,seconds,key]=savedKey.split('|')
  if(!key||!profile||Number(version)!==cameraRevision||Number(seconds)!==frameInterval)continue
  if(!result.has(profile))result.set(profile,new Map())
  result.get(profile).set(key,savedKey)
 }
 return result
}

// The generator and local player have independent timers. Playback never
// makes a model request.
export function createStudio({plan,slots,start,autoplay=true,now=Date.now,request=generateFrame,cache,profile=cameraConfig,
 analyze=request===generateFrame?analyzeFrame:null,makeGuide=cameraReference,later=setTimeout,cancel=clearTimeout}){
 let feeds={},captures={},stills={},epoch=0
 const listeners=new Set(),jobs=new Map(),players=new Map(),nextRequest=new Map()
 function waitForFrame(delay,signal){
  return new Promise(resolve=>{
   function abort(){cancel(timer);resolve()}
   const timer=later(()=>{
    signal.removeEventListener('abort',abort)
    resolve()
   },delay)
   signal.addEventListener('abort',abort,{once:true})
  })
 }
 const notify=()=>listeners.forEach(fn=>fn())
 // Manual stills have no timer, vision analysis, or effect on the live map.
 // Retain results by camera even if another sector is selected mid-request.
 async function takeStill(frame){
  const {id,drone}=frame.source
  if(drone||!frame.poleStill||stills[id]?.pending)return
  const token=epoch
  function save(changes){
   if(epoch!==token)return
   stills={...stills,[id]:{...stills[id],...changes}}
   notify()
  }
  save({pending:true,error:'',preview:frame.reference,requestedAt:frame.at})
  try{
   const image=await cameraStill(frame,true,{cache,request})
   save({pending:false,preview:null,image,at:frame.at})
  }catch(e){save({pending:false,preview:null,error:e.message||'Încearcă din nou.'})}
 }
 function update(key,changes){
  feeds={...feeds,[key]:{...feeds[key],...changes}}
  if(changes.history)captures={...captures,[key]:feeds[key]}
  notify()
 }
 function pause(key){
  if(players.has(key))cancel(players.get(key))
  players.delete(key)
  if(feeds[key]?.playing)update(key,{playing:false})
 }
 function seek(key,index){
  const f=feeds[key]
  if(!f||!Number.isInteger(index)||index<0||index>=f.history.length)return
  pause(key)
  update(key,{index})
 }
 function play(key){
  if(!complete(feeds[key])||players.has(key))return
  const tick=()=>{
   const f=feeds[key]
   if(!f?.playing)return
   players.set(key,later(tick,replayMs))
   update(key,{index:(f.index+1)%f.limit})
  }
  players.set(key,later(tick,replayMs))
  update(key,{playing:true})
 }
 function stop(key,error=''){
  const job=jobs.get(key)
  if(!job)return
  jobs.delete(key)
  job.abort()
  const {history}=feeds[key]
  const last=history.at(-1)
  const interrupted=last?.analysis?.status==='pending'
  update(key,{active:false,nextAt:null,error,...(interrupted?{
   history:[...history.slice(0,-1),{...last,analysis:{status:'interrupted'}}]
  }:{})})
 }
 function stopAll(){for(const key of jobs.keys())stop(key)}
 function dispose(){
  epoch++
  stopAll()
  for(const key of players.keys())pause(key)
 }
 async function forget(key){
  const feed=feeds[key]
  if(!feed||feed.active)return
  pause(key)
  if(feed.history.length&&cache){
   try{await cache.remove(storageKey(key,feed.profileId))}catch{
    if(feed.stored)throw Error('Nu s-a putut șterge seria din browser.')
   }
  }
  const next={...feeds}
  delete next[key]
  captures={...captures}
  delete captures[key]
  feeds=next
  notify()
 }
 // Restore paid frames for this exact GIS scene. A partial series stays
 // paused until the user explicitly resumes billable requests.
 async function restore(){
  if(!cache)return
  const token=epoch
  try{
   const keys=savedProfiles(await cache.keys())
   if(!keys.size||token!==epoch)return
   const {profileId}=await profile().catch(()=>({profileId:keys.size===1?keys.keys().next().value:null}))
   const saved=keys.get(profileId)
   if(!saved||token!==epoch)return
   for(const source of snapshot(0,slots).sources){
    if(!source.online)continue
    for(const mode of source.drone?['rgb','thermal']:['rgb']){
     const {id,zone}=source,key=frameKey(id,mode)
     const savedKey=saved.get(key)
     if(!savedKey||feeds[key])continue
     const item=await cache.read(savedKey)
     if(token!==epoch)return
     if(!item||feeds[key]||item.signature!==signature(cameraScene(plan,source)))continue
     const {history,limit}=item
     if(!Array.isArray(history)||!history.length||!BATCH_SIZES.includes(limit)||history.length>limit||
      !history.every(f=>f?.mode===mode&&isImage(f.image)&&Number.isFinite(f.at)&&Number.isFinite(f.receivedAt)))continue
     for(const frame of history)if(frame.analysis?.status==='pending')frame.analysis={status:'interrupted'}
     const done=history.length===limit
     update(key,{id,zone,mode,profileId,limit,history,index:done?0:history.length-1,active:false,playing:false,stored:true})
     if(done&&autoplay)play(key)
    }
   }
  }catch{ /* Private browsing can disable local storage. In-memory playback still works. */ }
 }
 function begin(id,mode,limit,profileId){
  const base=snapshot(Math.floor((now()-start)/1000),slots).sources.find(d=>d.id===id)
  if(!base?.online)throw Error('Această sursă nu are semnal.')
  if(!allowed(base,mode))throw Error('Termoviziunea este disponibilă doar pe dronă.')
  if(!BATCH_SIZES.includes(limit))throw Error('Alege între 10 și 15 cadre.')
  if(activeFeeds(feeds).some(f=>f.id===id))throw Error('O serie se generează deja pentru această sursă.')
  if(jobs.size>=MAX_STREAMS)throw Error('Se pregătesc deja trei serii. Așteaptă finalizarea uneia.')
  const {zone,sector,drone}=base,source={id,zone,sector,drone}
  const key=frameKey(id,mode),existing=feeds[key]
  if(complete(existing))throw Error('Seria este deja pregătită.')
  const history=existing?.history||[]
  if(history.length&&existing.profileId!==profileId)throw Error('Setările de generare s-au schimbat. Începe o serie nouă.')
  if(history.length&&limit!==existing.limit)throw Error('Continuă seria cu lungimea inițială.')
  const scene=cameraScene(plan,source)
  const positions=drone?anchors(plan).map(f=>f&&overviewPoint(plan,f)):null
  const other=feeds[frameKey(id,mode==='rgb'?'thermal':'rgb')]
  // A local replay can be paused on an old frame. Keep the drone clock
  // moving forward from the latest capture, independent of the playhead.
  const latest=history.at(-1),alternate=other?.profileId===profileId?other?.history.at(-1):null
  const anchor=alternate&&(!latest||alternate.at>latest.at)?alternate:latest
  const reference=makeGuide(scene)
  const job=new AbortController()
  jobs.set(key,job)
  update(key,{id,zone,mode,profileId,limit,active:true,nextAt:null,playing:false,index:Math.max(0,history.length-1),error:'',history})
  async function prepare(){
   let prior=anchor
   try{
    for(let n=history.length;n<limit;n++){
     if(job!==jobs.get(key))return
     // Count from the previous request's start, including time spent generating.
     while(true){
      const current=now(),nextAt=nextRequest.get(id)??0
      if(nextAt>current){
       if(feeds[key].nextAt!==nextAt)update(key,{nextAt})
       await waitForFrame(nextAt-current,job.signal)
       if(job!==jobs.get(key))return
       continue
      }
      if(cache?.reserve){
       let reserved
       try{reserved=await cache.reserve(id,current,intervalMs)}catch{ /* In-memory pacing if IndexedDB is unavailable. */ }
       if(job!==jobs.get(key))return
       if(reserved>current){nextRequest.set(id,reserved);continue}
      }
      break
     }
     const at=prior?prior.at+frameInterval:Math.max(0,Math.floor((now()-start)/1000))
     const sample=snapshot(at,slots)
     const measurement=sample.sources.find(d=>d.id===id)
     if(!measurement?.online)return stop(key,'Sursa nu mai are semnal.')
     const area=sample.zones.find(z=>z.index===zone)
     const context=drone?{
      occupancy:sample.drone.occupancy,
      areas:sample.zones.map(z=>({name:z.name.slice(0,80),people:z.n,capacity:z.cap,position:positions[z.index]}))
     }:{occupancy:area.v,zonePeople:area.n,zoneCapacity:area.cap,sectorCount:sectors[zone]}
     nextRequest.set(id,now()+intervalMs)
     if(feeds[key].nextAt)update(key,{nextAt:null})
     // Never use a rejected photo as the next image reference.
     const previous=prior&&(!prior.analysis||prior.analysis.status==='ready')?prior:null
     const image=await request({scene,source,mode,profileId,at,count:measurement.count,...context,
      reference,previous:previous?.image??null,
      previousMode:previous?.mode??null,elapsed:previous?frameInterval:null},job.signal)
     if(job!==jobs.get(key))return
     prior={image,mode,at,sourceId:id,receivedAt:now(),count:measurement.count,occupancy:context.occupancy,
      usedBenchmark:usesDronePhoto(source,scene),
      previousAt:previous?.at??null,previousMode:previous?.mode??null}
     if(analyze){
      // Make the untouched photograph available immediately. Persist it
      // before waiting for a separate, fallible vision request.
      const interim=[...feeds[key].history,{...prior,analysis:{status:'pending'}}]
      update(key,{history:interim,index:n,nextAt:n+1<limit?nextRequest.get(id):null,stored:null})
      if(cache){
       try{await cache.write(storageKey(key,profileId),{signature:signature(scene),history:interim,limit})}
       catch{if(feeds[key]?.history===interim)update(key,{stored:false})}
      }
      if(job!==jobs.get(key))return
      try{prior.analysis=await analyze({image,source,scene,plan,mode,reference},job.signal)}
      catch{prior.analysis={status:'error'}}
      if(job!==jobs.get(key))return
      prior.analyzedAt=now()
     }
     const frames=[...feeds[key].history.slice(0,n),prior],done=frames.length===limit
     if(done)jobs.delete(key)
     update(key,{history:frames,index:done?0:n,active:!done,nextAt:done?null:nextRequest.get(id),stored:null})
     if(done&&autoplay)play(key)
     if(cache){
      let stored=true
      try{await cache.write(storageKey(key,profileId),{signature:signature(scene),history:frames,limit})}catch{stored=false}
      if(feeds[key]?.history===frames)update(key,{stored})
     }
    }
   }catch(e){
    if(jobs.get(key)===job)stop(key,e.message||'Imaginea nu a putut fi generată.')
   }
  }
  return prepare()
 }
 return {getSnapshot:()=>feeds,getCaptures:()=>captures,getStills:()=>stills,takeStill,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
  begin,stop,stopAll,play,pause,seek,forget,restore,dispose}
}
