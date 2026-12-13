import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,TrainFront,VideoOff,Maximize,Minimize} from 'lucide-react'
import {Drone} from '../signs'
import {clock} from './monitoring'
import {weatherLabel} from './conditions'
import {WeatherSymbol} from './weather-editor'
import {Avatar,fmt,time,useUI} from './ui'
import {isEvent} from './lineup'
import {registerDetails,detailFor,shareDetail} from './detail-cache'
import {aerialViews,detailBounds,detailScale,droneSize,zoneStyle} from './drone-zones'
import {latestCapture} from './live-feed'
import {cameraScene} from './camera-scene'
import {matchesDronePhoto} from './drone-reference'
import {readLocalDay} from './day-local'
import {readArchive} from './day-archive-client'
import included from '../../public/media/day-1/manifest.json'
import infrared from '../../public/media/day-1-thermal/manifest.json'

export const sensors={rgb:'Color',thermal:'Termoviziune'}
const bundled={rgb:registerDetails(included.frames,'rgb'),thermal:registerDetails(infrared.frames,'thermal')}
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

export function LiveBar({children}){
 const {monitor,active=[],open}=useUI()
 const {live}=monitor
 if(!live)return <h2>Camere</h2>
 const {minute,frame:{weather},ended,barrier,next}=live
 const train=barrier?.trains.find(t=>t.minute>=minute)??barrier?.trains.at(-1)??next?.trains[0]
 return <div className="broadcast" aria-label="Starea transmisiunii" data-ended={ended||live.paused}>
  <h2>Camere</h2>
  <div className="broadcast-time"><i/><strong>{time(minute)}{minute>=1440&&<sup>+1</sup>}</strong><span>Ziua 1<small>{live.demo?'Hazard · 1×':ended?'Încheiată':live.paused?'În pauză':'Simulat · '+live.rate+'×'}</small></span></div>
  <div><WeatherSymbol frame={live.frame} size={19}/><span>{weather.temp}°C<small>{weatherLabel(weather)}</small></span></div>
  <div className="rail-report" data-closed={!!barrier}><TrainFront size={19}/><span>
   {barrier?'Barieră coborâtă':train?'Următorul tren · '+train.time:'Barieră ridicată'}
   <small>{barrier?'Acces blocat până la '+time(barrier.end):train?.name??'Fără alte treceri'}</small>
  </span></div>
  <div className="broadcast-cams">
   {active.length>0&&<button className="on-air-alert" onClick={()=>open('notifications')} data-critical={active.some(a=>a.level==='Critică')}>{active.length===1?'1 alertă':active.length+' alerte'}</button>}
   {children}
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
    const act=shows.find(a=>a.s===z.index)
    const artist=act??upcoming.find(a=>a.s===z.index&&!isEvent(a))
    const event=artist&&isEvent(artist)
    const name=artist?.name??(live.ended?'Încheiat':'Pauză')
    return <button key={z.index} disabled={!artist} data-playing={!!act}
      aria-label={artist?(event?'Detalii · ':'Profil artist · ')+name+' · '+z.name:z.name+' · '+name}
      onClick={()=>open(event?'artist':'artistProfile',artist)}>
     {artist?<Avatar set={artist} size={48} portrait/>:<span className="stage-empty"/>}
     <span className="stage-artist"><small>{z.name}</small>
      <strong title={name}>{name}</strong>
      {artist&&<small>{act?<><i/>Pe scenă</>:'Urmează'} · {time(artist.start)} – {time(artist.end)}</small>}
     </span>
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

// One exposure is shared by the wall, the map and the open camera.
// Hold the previous resolution in place while the next layer is decoding.
function ZoneFrame({frame,mode,zone,crop,alt,onFail}){
 const source=useRef(null)
 const [asset,setAsset]=useState(frame.detailUrl)
 const [ready,show]=useState(false)
 const [preview,setPreview]=useState(frame.previewUrl)
 const needsDetail=!frame.detailUrl||!asset
 useEffect(()=>{
  if(!needsDetail)return
  let active=true,shared,job
  const node=source.current
  function enhance(){
   job=detailFor(frame,mode,node)
   job.result.then(blob=>{
    if(!blob||!active)return
    shared=shareDetail(blob)
    setAsset(shared.url)
   })
  }
  if(node.complete&&node.naturalWidth)enhance()
  else node.addEventListener('load',enhance,{once:true})
  return ()=>{
   active=false
   node.removeEventListener('load',enhance)
   job?.release()
   shared?.release()
  }
 },[needsDetail,mode,frame])
 const bounds=zoneStyle(zone,detailBounds,crop)
 return <span className="aerial-window live-still" role="img" aria-label={alt}><span className="aerial-aperture">
  <img ref={source} className="aerial-detail" style={zoneStyle(zone,droneSize,crop)}
   src={frame.url} alt="" decoding="async" onError={onFail}/>
  {!ready&&preview&&<img className="aerial-detail" style={bounds} src={preview} alt="" decoding="async" onError={()=>setPreview(null)}/>}
  {asset&&<img className="aerial-detail" style={{...bounds,opacity:ready?1:0}}
   src={asset} alt="" decoding="async" onError={()=>{setAsset(null);show(false)}} onLoad={()=>show(true)}/>}
 </span>
 {crop&&ready&&<span className="frame-caption">Detaliu {detailScale}×</span>}
 </span>
}

export function LiveImage({mode='rgb',zone,crop,online=true,expand=false,label,compact=false}){
 const {monitor,liveImages}=useUI()
 const {live}=monitor
 const frames=liveImages?.frames(mode)??bundled[mode]
 const frame=latestCapture(frames,live?.minute??included.frames[0].minute)
 const [failed,fail]=useState(null)
 const detail=!!aerialViews[zone]
 const error=!online?'Fără semnal':!frame?'În așteptarea primului cadru':frame.url===failed?'Cadru indisponibil':null
 const stamp=frame&&frame.time+(frame.minute>=1440?' +1':'')
 const alt=(crop?label+' · ':detail?'Detaliu aerian · ':'Dronă · ')+sensors[mode]+' · '+stamp
 return <>
  {error?<span className="signal-loss"><VideoOff size={24}/>{error}</span>:
   detail?<ZoneFrame key={mode+'-'+(frame.detailHash||frame.url)+'-'+zone} {...{frame,mode,zone,crop,alt}} onFail={()=>fail(frame.url)}/>:
   <img key={frame.url} className="generated-frame live-still" src={frame.url} onError={()=>fail(frame.url)} alt={alt}/>}
  {!compact&&<><span className="live">{label??<><Drone size={15}/>{sensors[mode]}</>}</span>
  {!error&&<span className="cam-time">Cadru {stamp}</span>}
  </>}
  {expand&&!error&&<ExpandView><LiveImage {...{mode,zone,crop,online,label}}/></ExpandView>}
  {!compact&&!detail&&<span className="broadcast-overlay">{live?.ended?'Încheiat':clock(monitor.at,true)+(live?.minute>=1440?' +1':'')+(live?.paused?' · În pauză':' · Live simulat')}</span>}
 </>
}
