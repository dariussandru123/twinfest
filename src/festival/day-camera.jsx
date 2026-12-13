import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Download,Square,Info} from 'lucide-react'
import {Button,Tabs,time,useUI} from './ui'
import {LiveBar,LiveImage,LiveStats,sensors} from './live-panels'
import {latestCapture} from './live-feed'
import {dronePhotoPath} from './drone-reference'
import {frameInterval} from './camera-profile'
import {dayCameraPlan} from './day-camera-plan'
import {readArchive,saveMissing} from './day-archive-client'
import {saveLocalDay} from './day-local'
import included from '../../public/media/day-1/manifest.json'

// Keep the clock and labels attached to the stored photo even when a user
// edits the timetable or the app retrieves new popularity scores.
const sameSlot=(f,s)=>s&&Object.keys(s).every(k=>JSON.stringify(s[k])===JSON.stringify(f[k]))
const sameDay=(frames,day)=>frames.length===day.frames.length&&frames.every((f,i)=>sameSlot(f,day.frames[i]))
const archiveKey=a=>JSON.stringify([a.pending,a.frames.map(f=>[f.minute,f.createdAt])])
const missing=(archive,day)=>{
 const used=new Set([...archive.pending,...archive.frames.map(f=>f.minute)])
 return day.frames.filter(f=>!used.has(f.minute)).length
}
const matchesSite=day=>day.frames.every(f=>f.zones.length===6)&&
 included.frames[0].areas.every(({position},i)=>position.every((v,k)=>
  Math.abs(v-day.frames[0].areas[i]?.position[k])<1))

function LiveDrone({frames,thermal,children}){
 const {monitor}=useUI()
 const frame=latestCapture(frames,monitor.live.minute)
 return <div className="day-grid">
  <div className="camera-view day-preview">
   <LiveImage mode={thermal?'thermal':'rgb'} label={monitor.drone.id+' · Vedere aeriană'} expand/>
   {frame&&<a className="save-frame" aria-label="Salvează cadrul" title="Salvează cadrul"
    download={'NIBIRU-ziua-1-'+(thermal?'termic-':'')+frame.time.replace(':','-')+(frame.url.startsWith('/api/')?'':'.webp')} href={frame.url}><Download size={17}/></a>}
   {thermal&&<div className="thermal-key"><div><span>Rece</span><i/><span>Cald</span></div></div>}
  </div>
  {children}
 </div>
}

export function DayCamera({scene,mode,choose,openMode,children}){
 const {event,plan,slots,shows,trains,forecasts,can,open,liveImages}=useUI()
 const day=useMemo(()=>dayCameraPlan({event,plan,slots,shows,trains,forecasts}),[event,plan,slots,shows,trains,forecasts])
 const {select,archives,setArchives,local,setLocal,problems,setProblems,legacy,choices,current}=liveImages
 const [job,busy]=useState(null),[error,setError]=useState('')
 const thermal=mode==='thermal',archive=archives[mode],problem=problems[mode]
 const setArchive=value=>setArchives(all=>({...all,[mode]:value}))
 const setProblem=value=>setProblems(all=>({...all,[mode]:value}))
 const [confirm,ask]=useState(false)
 const stop=useRef(false),mounted=useRef(false)
 const offline=globalThis.location?.protocol==='file:'
 const admin=can('editCameras')
 useEffect(()=>{
  mounted.current=true
  return ()=>{mounted.current=false;stop.current=true}
 },[])
 useEffect(()=>ask(false),[day,archive,mode])
 const hasLocal=local&&(!thermal||!legacy)
 const aligned=matchesSite(day)
 const synced=sameDay(current.frames,day)
 const count=archive?missing(archive,day):0
 const canAdapt=aligned&&(legacy||!choices.slice(0,hasLocal?2:1).some(c=>sameDay(c.frames,day)))
 const conflicting=archive?.frames.some(f=>!sameSlot(f.dayContext,day.frames.find(s=>s.minute===f.minute)))
 const start=async paid=>{
  if(job||!admin)return
  ask(false);setError('');stop.current=false
  const progress=n=>{if(mounted.current)busy({paid,n})}
  progress(paid?archive.frames.length:0)
  try{
   const shouldStop=()=>stop.current
   if(paid){
    // Reconcile with other tabs before spending. A changed set of missing
    // slots requires another explicit confirmation, even for the same count.
    const fresh=await readArchive(fetch,mode)
    if(!mounted.current)return
    setArchive(fresh)
    if(archiveKey(archive)!==archiveKey(fresh))throw Error('Arhiva s-a schimbat. Verifică imaginile salvate înainte de a continua.')
    await saveMissing({plan:day,scene,mode,archive:fresh,shouldStop,onProgress:value=>{
     if(!mounted.current)return
     setArchive(value);progress(value.frames.length)
     if(value.frames.length)select('Arhivă AI')
    }})
   }else{
    const value=await saveLocalDay({plan:day,shouldStop,onProgress:progress})
    if(!mounted.current)return value?.release()
    if(value){setLocal(value);select('Seria mea')}
   }
  }catch(e){
   if(mounted.current)setError(e.message)
  }finally{if(mounted.current)busy(null)}
 }
 async function refresh(){
  try{setArchive(await readArchive(fetch,mode));setProblem('');setError('')}
  catch(e){setProblem(e.message)}
 }
 return <>
  <LiveBar>
   <div className="tabs" role="group" aria-label="Modul dronei">
    {Object.entries(sensors).map(([id,label])=><button key={id} disabled={job?.paid} aria-pressed={mode===id}
     onClick={()=>{ask(false);setError('');choose(id)}}>{label}</button>)}
   </div>
  </LiveBar>
  <LiveDrone frames={current.frames} thermal={thermal}>{children}</LiveDrone>
  <LiveStats/>
  <div className="camera-notice">
   <small>Dronă · Imaginile sunt generate cu AI pentru demonstrație. Un cadru la {frameInterval/60} min. Camere fixe · Previzualizare 3D. Numărătorile sunt simulate. Cadrele incidentelor se generează automat pentru administratori și pot consuma credit AI.</small>
   <button className="link row" onClick={()=>open('method')}><Info size={14}/>Cum estimăm</button>
  </div>
  <details className="live-library">
   <summary>Surse și arhivă · {current.frames.length} cadre salvate</summary>
   <div className="day-bottom">
   {choices.length>1&&<Tabs values={choices.map(c=>c.name)} value={choices.indexOf(current)} onChange={i=>select(choices[i].name)}/>}
   <div className="between wrap">
    <div className="row wrap">
     <button className="link row" disabled={!!job} onClick={()=>openMode('rgb')}><img src={dronePhotoPath} alt=""/>Fotografie etalon · Color</button>
    </div>
    <p>Estimări din scenariu · Fără măsurători live</p>
   </div>
   {!synced&&<p>Fotografiile păstrează condițiile de la salvare. Numărătorile folosesc configurația actuală.</p>}
   {thermal&&legacy&&<p>Seria mea conține doar cadre color. Pentru termoviziune este disponibilă seria inclusă.</p>}
   {job?<div className="between wrap" role="status">
    <strong>{job.paid?'Generare cu plată · '+sensors[mode]:'Se salvează ambele moduri'} · {job.n} / {day.frames.length}</strong>
    <Button icon={Square} disabled={stop.current} onClick={()=>{stop.current=true;busy({...job})}}>{stop.current?'Se oprește…':'Oprește după cadrul curent'}</Button>
   </div>:admin&&<>
    {canAdapt&&<div className="between wrap">
     <p>{local?'Înlocuiește doar seria mea din browser.':'Folosește programul, vremea și trenurile actuale.'} Se salvează ambele moduri.</p>
     <Button onClick={()=>start(false)}>Adaptează gratuit · {day.frames.length} perechi de cadre</Button>
    </div>}
    {!aligned&&<p>Planul s-a schimbat. Seria inclusă folosește amplasarea originală NIBIRU.</p>}
    {!offline&&<details className="day-paid" onToggle={e=>{if(!e.currentTarget.open)ask(false)}}>
     <summary>Versiune AI opțională · {sensors[mode]} · cu plată</summary>
     <p>Fiecare imagine nouă consumă credit. Se generează doar modul selectat. Serverul păstrează separat cadrele color și termice, inclusiv după repornire. Seria se pregătește în ordine, fără pauze de 20 de minute. Lasă pagina deschisă până la final.</p>
     {problem&&<p>{problem}</p>}
     {archive?.pending.length>0&&<p>Cadre în curs sau cu plată neconfirmată la {archive.pending.map(time).join(', ')}. Le omitem pentru a evita plata dublă.</p>}
     {conflicting&&count>0&&<p>Configurația diferă de seria AI începută. Revino la setările inițiale pentru a o completa.</p>}
     <div className="row wrap">
      <button className="link" onClick={refresh}>Verifică arhiva</button>
      {archive&&!problem&&!conflicting&&count>0&&(confirm?
       <><button className="link" onClick={()=>ask(false)}>Renunță</button>
        <Button onClick={()=>start(true)}>Confirm generarea cu plată · {sensors[mode]} · {count} {count===1?'cadru':'cadre'}</Button></>:
       <Button onClick={()=>ask(true)}>Pregătește seria AI · {count} {count===1?'cadru lipsă':'cadre lipsă'}</Button>)}
      {archive&&!count&&!archive.pending.length&&<strong>Seria AI este salvată integral.</strong>}
     </div>
    </details>}
   </>}
   {(error||problems.local)&&<p className="studio-error" role="alert">{error||problems.local}</p>}
   </div>
  </details>
 </>
}
