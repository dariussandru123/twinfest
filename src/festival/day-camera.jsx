import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Download,Maximize,Pause,Play,Square} from 'lucide-react'
import {Atlas,Drone} from '../signs'
import {Button,IconButton,Tabs,fmt,time,useUI} from './ui'
import {weatherNames} from './conditions'
import {dronePhotoPath} from './drone-reference'
import {replayInterval} from './camera-profile'
import {dayCameraPlan} from './day-camera-plan'
import {readArchive,saveMissing} from './day-archive-client'
import {readLocalDay,saveLocalDay} from './day-local'
import included from '../../public/media/day-1/manifest.json'
import infrared from '../../public/media/day-1-thermal/manifest.json'

const sensors={rgb:'Color',thermal:'Termoviziune'}

// Keep the clock and labels attached to the stored photo even when a user
// edits the timetable or the app retrieves new popularity scores.
const sameSlot=(f,s)=>s&&Object.keys(s).every(k=>JSON.stringify(s[k])===JSON.stringify(f[k]))
const sameDay=(frames,day)=>frames.length===day.frames.length&&frames.every((f,i)=>sameSlot(f,day.frames[i]))
const savedFrames=archive=>archive.frames.map(({url,dayContext})=>({...dayContext,url}))
const archiveKey=a=>JSON.stringify([a.pending,a.frames.map(f=>[f.minute,f.createdAt])])
const missing=(archive,day)=>{
 const used=new Set([...archive.pending,...archive.frames.map(f=>f.minute)])
 return day.frames.filter(f=>!used.has(f.minute)).length
}
const matchesSite=day=>day.frames.every(f=>f.zones.length===6)&&
 included.frames[0].areas.every(({position},i)=>position.every((v,k)=>
  Math.abs(v-day.frames[0].areas[i]?.position[k])<1))

function DayReadout({frame,first,last}){
 const {acts,weather,zones,total,trains}=frame
 const active=acts.filter(a=>a.phase==='live')
 const next=acts.filter(a=>a.phase==='soon').sort((a,b)=>a.start-b.start)[0]
 const rail=trains.filter(t=>t.start!=null).map(t=>t.name+' la '+time(t.minute)).join(' · ')
 return <div className="day-readout">
  <div className="between wrap">
   <h3>{frame.time}{frame.minute>=1440&&<sup>+1</sup>}</h3>
   <span>{weatherNames[weather.kind]} · {weather.temp} °C</span>
  </div>
  <strong>{fmt(total)} persoane în festival</strong>
  <p>{first?'Deschiderea porților':last?'Închiderea festivalului':
    'Intrări '+fmt(frame.entering)+' · Ieșiri '+fmt(frame.leaving)+' în interval'}</p>
  <div className="day-acts">
   {zones.filter(z=>z.index<3).map(z=>{
    const show=active.find(a=>a.stage===z.index)
    return <div key={z.index}>
     <span>{z.name}{show&&<b>{show.name}</b>}</span><b>{fmt(z.n)}</b>
    </div>
   })}
  </div>
  {next&&<p>Urmează {next.name} la {time(next.start)}</p>}
  {!active.length&&!next&&!first&&!last&&<p>{frame.entering>=frame.leaving?'Publicul sosește la festival.':'Publicul se îndreaptă spre ieșiri.'}</p>}
  {rail&&<p>Treceri feroviare în interval · {rail}</p>}
 </div>
}

function DayPlayer({frames,thermal}){
 const {simulate,can}=useUI()
 // Retain the festival minute across sensors and albums, including the
 // hours after midnight. An incomplete archive can have gaps.
 const [at,seek]=useState(null),[playing,play]=useState(false),[failed,fail]=useState(false)
 const index=at==null?0:frames.reduce((best,f,i)=>Math.abs(f.minute-at)<Math.abs(frames[best].minute-at)?i:best,0)
 const last=frames.length-1,frame=frames[index],next=frames[index===last?0:index+1].minute
 const {url,minute}=frame
 useEffect(()=>fail(false),[url])
 useEffect(()=>{
  if(!playing||!last)return
  const timer=setTimeout(()=>seek(next),replayInterval*1000)
  return ()=>clearTimeout(timer)
 },[next,playing,last])
 function move(i){play(false);seek(frames[i].minute)}
 const peak=Math.max(1,...frames.map(f=>f.total))
 return <div className="day-grid">
  <div className="day-preview">
   <div className="camera-view">
    <img key={url} src={url} className="generated-frame" alt={(thermal?'Termoviziune simulată':'Simulare aeriană')+' NIBIRU la '+frame.time}
     onError={()=>{fail(true);play(false)}}/>
    <span className="live"><Drone size={15}/>{thermal?'Termoviziune simulată':'Ziua 1 · Simulare'}</span>
    <span className="cam-time">{frame.time}{minute>=1440?' +1':''}</span>
    {failed&&<div role="alert" className="in-progress">Cadrul salvat nu este disponibil.</div>}
    {globalThis.document?.fullscreenEnabled&&<button className="expand-drone" aria-label="Comută ecranul complet" onClick={e=>document.fullscreenElement?document.exitFullscreen():e.currentTarget.parentElement.requestFullscreen()}><Maximize size={17}/></button>}
   </div>
   <div className="day-controls">
    <IconButton icon={playing?Pause:Play} label={playing?'Pauză':'Redă ziua 1'} disabled={!last||failed} onClick={()=>play(!playing)}/>
    <IconButton icon={ChevronLeft} label="Cadrul anterior" disabled={!index} onClick={()=>move(index-1)}/>
    <label className="day-timeline">
     <span aria-hidden="true">{frames.map((f,i)=><i key={f.minute} className={index===i?'current':''} style={{height:Math.max(5,100*f.total/peak)+'%'}}/>)}</span>
     <input type="range" min="0" max={last} value={index} aria-label="Ora cadrului din ziua 1" aria-valuetext={frame.time}
      onChange={e=>move(+e.target.value)}/>
     <small>{frames[0].time}</small><small>{frames[last].time}{frames[last].minute>=1440?' +1':''}</small>
    </label>
    <IconButton icon={ChevronRight} label="Cadrul următor" disabled={index>=last} onClick={()=>move(index+1)}/>
    <span>{index+1} / {frames.length}</span>
   </div>
  </div>
  <div className="day-summary">
   <DayReadout {...{frame,first:index===0&&frame.total===0,last:index===last&&frame.total===0}}/>
   {thermal&&<div className="thermal-key">
    <div><span>Mai rece</span><i aria-hidden="true"/><span>Mai cald</span></div>
    <p>Contrast termic simulat. Temperatura afișată este cea din prognoză.</p>
   </div>}
   <div className="between wrap">
    {can('simulare')&&simulate&&<button className="link row" onClick={()=>simulate(0,minute)}><Atlas size={16}/>Simulare GIS la {frame.time}</button>}
    {!failed&&<a className="link row" download={'NIBIRU-ziua-1-'+(thermal?'termic-':'')+frame.time.replace(':','-')+(url.startsWith('/api/')?'':'.webp')} href={url}><Download size={15}/>Salvează</a>}
   </div>
  </div>
 </div>
}

export function DayCamera({scene,mode,choose,openMode}){
 const {event,plan,slots,shows,trains,forecasts,can,monitor}=useUI()
 const day=useMemo(()=>dayCameraPlan({event,plan,slots,shows,trains,forecasts}),[event,plan,slots,shows,trains,forecasts])
 const [selected,select]=useState(null),[archives,setArchives]=useState({}),[local,setLocal]=useState(null)
 const [job,busy]=useState(null),[error,setError]=useState(''),[problems,setProblems]=useState({})
 const thermal=mode==='thermal',archive=archives[mode],problem=problems[mode]
 const setArchive=value=>setArchives(all=>({...all,[mode]:value}))
 const setProblem=value=>setProblems(all=>({...all,[mode]:value}))
 const [confirm,ask]=useState(false)
 const stop=useRef(false),mounted=useRef(false)
 const offline=globalThis.location?.protocol==='file:'
 const admin=can('editCameras')
 useEffect(()=>{
  let valid=true
  mounted.current=true
  readLocalDay().then(value=>{if(valid)setLocal(value);else value?.release()}).catch(e=>{if(valid)setError(e.message)})
  if(!offline)for(const sensor of Object.keys(sensors)){
   readArchive(fetch,sensor)
    .then(value=>{if(valid)setArchives(all=>({...all,[sensor]:value}))})
    .catch(e=>{if(valid)setProblems(all=>({...all,[sensor]:e.message}))})
  }
  return ()=>{valid=false;mounted.current=false;stop.current=true}
 },[offline])
 useEffect(()=>()=>local?.release(),[local])
 useEffect(()=>ask(false),[day,archive,mode])
 const choices=[{name:'Seria inclusă',frames:thermal?infrared.frames:included.frames}]
 const legacy=local&&!local.frames.every(f=>f.thermalUrl)
 const hasLocal=local&&(!thermal||!legacy)
 if(hasLocal)choices.push({name:'Seria mea',frames:thermal?local.frames.map(f=>({...f,url:f.thermalUrl})):local.frames})
 if(archive?.frames.length)choices.push({name:'Arhivă AI',frames:savedFrames(archive)})
 const preferred=archive?.frames.length===day.frames.length?choices.at(-1):hasLocal?choices[1]:choices[0]
 const current=choices.find(c=>c.name===selected)??preferred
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
 return <section className="panel day-camera">
  <div className="between wrap day-heading">
   <div><h3>{monitor.drone.id} · Ziua 1</h3><p>{current.frames.length} cadre salvate · Redare fără costuri</p></div>
   <div className="tabs" role="group" aria-label="Modul dronei">
    {Object.entries(sensors).map(([id,label])=><button key={id} disabled={job?.paid} aria-pressed={mode===id}
     onClick={()=>{ask(false);setError('');choose(id)}}>{label}</button>)}
   </div>
  </div>
  {choices.length>1&&<Tabs values={choices.map(c=>c.name)} value={choices.indexOf(current)} onChange={i=>select(choices[i].name)}/>}
  <DayPlayer frames={current.frames} thermal={thermal}/>
  <div className="day-bottom">
   <div className="between wrap">
    <div className="row wrap">
     <button className="link row" disabled={!!job} onClick={()=>openMode('rgb')}><img src={dronePhotoPath} alt=""/>Fotografie etalon · Color</button>
    </div>
    <p>Estimări din scenariu · Fără măsurători live</p>
   </div>
   {!synced&&<p>Imaginile păstrează datele de la salvare. Simularea GIS folosește configurația actuală.</p>}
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
   {error&&<p className="studio-error" role="alert">{error}</p>}
  </div>
 </section>
}
