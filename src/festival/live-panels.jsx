import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,TrainFront,VideoOff,Maximize,Minimize} from 'lucide-react'
import {Drone} from '../signs'
import {clock} from './monitoring'
import {weatherLabel} from './conditions'
import {WeatherSymbol} from './weather-editor'
import {fmt,time,useUI} from './ui'
import {latestCapture} from './live-feed'
import {cameraScene} from './camera-scene'
import {matchesDronePhoto} from './drone-reference'
import {readLocalDay} from './day-local'
import {readArchive} from './day-archive-client'
import included from '../../public/media/day-1/manifest.json'
import infrared from '../../public/media/day-1-thermal/manifest.json'

export const sensors={rgb:'Color',thermal:'Termoviziune'}
const bundled={rgb:included.frames,thermal:infrared.frames}
const savedFrames=archive=>archive.frames.map(({url,dayContext})=>({...dayContext,url}))

// A single collection for the drone, the operations view and all zone crops.
// Loading an archive only reads stored frames. Generation stays opt-in.
export function useLiveImages(plan,monitor,enabled){
 const [mode,choose]=useState('rgb')
 const [selected,select]=useState(null),[archives,setArchives]=useState({}),[local,setLocal]=useState(null)
 const [problems,setProblems]=useState({})
 const registered=useMemo(()=>enabled&&matchesDronePhoto(cameraScene(plan,monitor.drone)),[enabled,plan])
 useEffect(()=>{
  if(!registered)return
  let valid=true
  readLocalDay().then(value=>{if(valid)setLocal(value);else value?.release()})
   .catch(e=>{if(valid)setProblems(all=>({...all,local:e.message}))})
  if(globalThis.location?.protocol!=='file:')for(const sensor of Object.keys(sensors)){
   readArchive(fetch,sensor)
    .then(value=>{if(valid)setArchives(all=>({...all,[sensor]:value}))})
    .catch(e=>{if(valid)setProblems(all=>({...all,[sensor]:e.message}))})
  }
  return ()=>{valid=false}
 },[registered])
 useEffect(()=>()=>local?.release(),[local])
 const legacy=local&&!local.frames.every(f=>f.thermalUrl)
 const choices=useMemo(()=>Object.fromEntries(Object.keys(sensors).map(sensor=>{
  const list=[{name:'Seria inclusă',frames:bundled[sensor]}]
  if(local&&(sensor==='rgb'||!legacy))list.push({name:'Seria mea',frames:sensor==='thermal'?local.frames.map(f=>({...f,url:f.thermalUrl})):local.frames})
  const archive=archives[sensor]
  if(archive?.frames.length)list.push({name:'Arhivă AI',frames:savedFrames(archive)})
  return [sensor,list]
 })),[local,legacy,archives])
 function collection(sensor){
  const list=choices[sensor]
  return list.find(c=>c.name===selected)??list.findLast(c=>c.frames.length===bundled[sensor].length)??list[0]
 }
 return {mode,choose,select,archives,setArchives,local,setLocal,problems,setProblems,legacy,registered,
  choices:choices[mode],current:collection(mode),frames:sensor=>collection(sensor).frames}
}

export function LiveBar(){
 const {monitor,active=[],open}=useUI()
 const {live,online,sources}=monitor
 if(!live)return null
 const {minute,frame:{weather},ended,barrier,next}=live
 const train=barrier?.trains.find(t=>t.minute>=minute)??barrier?.trains.at(-1)??next?.trains[0]
 return <div className="broadcast" aria-label="Starea transmisiunii" data-ended={ended}>
  <div className="broadcast-time"><i/><strong>{time(minute)}{minute>=1440&&<sup>+1</sup>}</strong><span>Ziua 1<small>{live.demo?'Hazard · 1×':ended?'Încheiată':'Simulat · '+live.rate+'×'}</small></span></div>
  <div><WeatherSymbol frame={live.frame} size={19}/><span>{weather.temp}°C<small>{weatherLabel(weather)}</small></span></div>
  <div className="rail-report" data-closed={!!barrier}><TrainFront size={19}/><span>
   {barrier?'Barieră coborâtă':train?'Următorul tren · '+train.time:'Barieră ridicată'}
   <small>{barrier?'Acces blocat până la '+time(barrier.end):train?.name??'Fără alte treceri'}</small>
  </span></div>
  <div className="broadcast-cams">
   {active.length>0&&<button className="on-air-alert" onClick={()=>open('notifications')} data-critical={active.some(a=>a.level==='Critică')}>{active.length===1?'1 alertă':active.length+' alerte'}</button>}
   <span>{online} / {sources.length}<small>Surse online</small></span>
  </div>
 </div>
}

export function LiveStats(){
 const {monitor,open}=useUI()
 const {live,zones}=monitor
 if(!live)return null
 const {frame,shows,upcoming}=live
 return <div className="live-stats">
  {live.demo?<div className="live-total"><span>Public monitorizat</span><strong>{monitor.total==null?'—':fmt(monitor.total)}</strong>
   <div><small>Exercițiu · {clock(monitor.at)}</small></div>
  </div>:<div className="live-total"><span>În festival</span><strong>{fmt(frame.total)}</strong>
   <div><span><ArrowDownLeft size={15}/>{fmt(frame.entering)} intrări</span><span><ArrowUpRight size={15}/>{fmt(frame.leaving)} ieșiri</span><small>în 5 min</small></div>
  </div>}
  <div className="stage-watch">
   {!zones.some(z=>z.index<3)&&<p>Planul salvat nu include scene.</p>}
   {zones.filter(z=>z.index<3).map(z=>{
    const act=shows.find(a=>a.s===z.index),next=upcoming.find(a=>a.s===z.index)
    return <button key={z.index} onClick={()=>open('camera',{zone:z.index})}>
     <span>{z.name}<strong title={act?.name??next?.name}>{act?<><i/>{act.name}</>:next?time(next.start)+' · '+next.name:live.ended?'Încheiat':'Pauză'}</strong></span>
     <b>{z.n==null?'—':fmt(z.n)}<small>{z.n==null?'Fără semnal':z.v+'%'}</small></b>
     <span className="stage-fill"><i style={{width:Math.min(100,z.v??0)+'%',background:z.v>=100?'var(--critical)':z.v>=80?'var(--warning)':'var(--coverage)'}}/></span>
    </button>
   })}
  </div>
 </div>
}

// Embedded browsers may advertise fullscreen and still reject it. In that
// case keep the same live image in a dialog confined to the current tab.
export function ExpandView({children}){
 const panel=useRef(null)
 const [opened,setOpen]=useState(false)
 async function expand(e){
  const view=e.currentTarget.parentElement
  if(document.fullscreenElement===view){
   await document.exitFullscreen().catch(()=>{})
   return
  }
  if(document.fullscreenEnabled){
   try{await view.requestFullscreen();return}catch{}
  }
  if(panel.current){
   setOpen(true)
   panel.current.showModal()
  }
 }
 return <>
  <button className="expand-drone" aria-label="Comută ecranul complet" onClick={expand}><Maximize size={17}/></button>
  <dialog ref={panel} className="camera-theater" aria-label="Imagine mărită" onClose={()=>setOpen(false)} onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}}>
   <div className="camera-view">
    {opened&&children}
    <button className="expand-drone" aria-label="Revino la dimensiunea normală" onClick={()=>panel.current.close()}><Minimize size={17}/></button>
   </div>
  </dialog>
 </>
}

// Projected centres on the registered 1672 × 941 reference, in pixels.
// The image is an aerial detail, never a purported ground-level camera.
const views=[[725,655,3.8],[842,415,4.4],[614,499,4.1],[652,601,3.6],[889,391,3.6],[735,511,3.9]]
export function LiveImage({mode='rgb',zone,online=true,expand=false,label}){
 const {monitor,liveImages}=useUI()
 const {live}=monitor
 const frames=liveImages?.frames(mode)??bundled[mode]
 const frame=latestCapture(frames,live?.minute??included.frames[0].minute)
 const [failed,fail]=useState(null)
 const [x,y,scale]=views[zone]??[]
 const style=scale?{transform:'scale('+scale+') translate('+(50-100*x/1672)+'%,'+(50-100*y/941)+'%)'}:undefined
 const error=!online?'Fără semnal':!frame?'În așteptarea primului cadru':frame.url===failed?'Cadru indisponibil':null
 const stamp=frame&&frame.time+(frame.minute>=1440?' +1':'')
 return <>
  {error?<span className="signal-loss"><VideoOff size={24}/>{error}</span>:
   <img key={frame.url} className="generated-frame live-still" style={style} src={frame.url} onError={()=>fail(frame.url)}
    alt={(scale?'Detaliu aerian · ':'Dronă · ')+sensors[mode]+' · '+stamp}/>}
  <span className="live">{label??<><Drone size={15}/>{sensors[mode]}</>}</span>
  {!error&&<span className="cam-time">Cadru {stamp}</span>}
  {scale&&online&&<span className="frame-caption">Detaliu aerian</span>}
  {expand&&<ExpandView><LiveImage {...{mode,zone,online,label}}/></ExpandView>}
  {!scale&&<span className="broadcast-overlay">{live?.ended?'Încheiat':clock(monitor.at,true)+(live?.minute>=1440?' +1':'')+' · Live simulat'}</span>}
 </>
}
