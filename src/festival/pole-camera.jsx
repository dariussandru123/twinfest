import React,{useMemo,useState,useSyncExternalStore} from 'react'
import {ArrowUpRight,Camera,Users,Loader2} from 'lucide-react'
import {Button,fmt,useUI} from './ui'
import {ExpandView} from './live-panels'
import {useIncidentPicture} from './alert-frame'
import {cameraScene} from './camera-scene'
import {frameInterval} from './camera-profile'
import {clock,CLOCK_ORIGIN} from './monitoring'
import {polePreview,poleRequest} from './camera-preview'

// Keep the wall light: redraw at a change in daylight, weather, or crowd
// band. The actual request always uses the clock and counts at the click.
function usePoleView(source,z,scene,compact=false){
 const {monitor}=useUI()
 const step=compact?frameInterval:60
 const at=Math.floor((monitor.at+CLOCK_ORIGIN*60)/step)*step-CLOCK_ORIGIN*60
 const weather=monitor.conditions?.warning?'storm':monitor.conditions?.rain>=4?'rain':monitor.live?.frame?.weather?.kind??'clear'
 const occupancy=z.v==null?0:compact?Math.ceil(z.v/10)*10:z.v
 const {sector}=source
 const reference=useMemo(()=>{
  if(!scene||typeof document==='undefined')return null
  try{return polePreview(scene,{at,sector,occupancy,weather,compact})}catch{return null}
 },[scene,at,sector,occupancy,weather,compact])
 return {weather,reference}
}

export function PoleTile({z}){
 const {plan,open,active=[]}=useUI()
 const issue=active.find(a=>!a.recovery&&a.capture?.source?.zone===z.index&&!a.capture.source.drone)
 const source=z.sources.find(s=>s.id===issue?.capture.source.id)??z.sources.find(s=>!s.online)??z.sources[0]
 const picture=useIncidentPicture(issue)
 const scene=useMemo(()=>{
  try{return cameraScene(plan,source)}catch{return null}
 },[plan,source.id])
 const {reference}=usePoleView(source,z,scene,true)
 const online=source.online&&z.n!=null
 const photo=picture.image||picture.frame?.reference||reference
 const label=issue?'Incident · '+(picture?.image?'AI':'3D'):'3D'
 return <button className="camera-view camera-tile" data-offline={!online}
  aria-label={'Deschide camera · '+z.name+' · '+source.id+' · stâlp · '+label}
  onClick={()=>open('camera',{zone:z.index,id:source.id,mode:'rgb'})}>
  {photo&&<img className="generated-frame" src={photo} alt=""/>}
  <span className="pole-id">{source.id} · {label}</span>
  <span className="tile-name"><strong>{z.name}</strong>
   <small>{online?<><Users size={13}/>{fmt(z.n)}</>:'Fără semnal'}</small>
  </span>
  <ArrowUpRight className="tile-expand" size={17} aria-hidden="true"/>
 </button>
}

export function PoleScreen({source,z,info,feed,view,setView,children}){
 const {studio,can,monitor,active=[]}=useUI()
 const issue=active.find(a=>!a.recovery&&a.capture?.source?.id===source.id)
 const picture=useIncidentPicture(issue)
 const incident=(view==='auto'||view==='incident')&&picture.frame?picture:null
 const {scene}=info
 const {weather,reference}=usePoleView(source,z,scene)
 const stills=useSyncExternalStore(studio.subscribe,studio.getStills,studio.getStills)
 const shot=stills[source.id]
 const latest=feed?.history.at(-1)
 const selected=view==='series'?latest:view==='single'&&!shot?.pending&&!shot?.error?shot:null
 const [failed,setFailed]=useState(null)
 const frame=selected?.image&&selected.image!==failed?selected:null
 const waiting=view==='single'&&shot?.pending
 const generated=incident?.image&&incident.image!==failed?incident.image:frame?.image
 const photo=generated||incident?.frame.reference||(waiting?shot.preview:reference)
 const stamp=incident?.frame.incident.time??clock(waiting?shot.requestedAt:frame?.at??monitor.at)
 const offline=!source.online
 const generate=()=>{
  if(offline||!reference||shot?.pending||!can('editCameras'))return
  setView('single')
  setFailed(null)
  studio.takeStill(poleRequest(scene,reference,source,z,monitor.at,weather))
 }
 const visual=photo&&<img className="generated-frame" src={photo} onError={()=>setFailed(photo)}
  alt={source.id+' · '+z.name+(generated?' · simulare AI':' · perspectivă 3D de pe stâlp')}/>
 return <div className="monitor-screen">
  <div className="camera-view studio-screen">
   {visual}
   <span className="live">{source.id} · Stâlp</span>
   <span className="cam-time">{stamp}</span>
   <span className="frame-caption">{incident&&'Incident · '}{generated?'Simulare AI':'Model 3D'} · Sector {source.sector+1}</span>
   {photo&&<ExpandView>{visual}</ExpandView>}
   {(waiting||incident?.loading)&&<span className="pole-busy" role="status"><Loader2 size={15}/>Se generează cadrul</span>}
  </div>
  <div className="pole-actions">
   {(issue||shot?.image||latest)&&<div className="pole-views" role="group" aria-label="Imaginea camerei">
    <button aria-pressed={!frame&&!incident} onClick={()=>setView('model')}>Model 3D</button>
    {issue&&<button aria-pressed={!!incident} onClick={()=>setView('incident')}>Incident · {issue.when}</button>}
    {shot?.image&&<button aria-pressed={frame===shot} onClick={()=>setView('single')}>Cadru AI · {clock(shot.at,true)}</button>}
    {latest&&<button aria-pressed={frame===latest} onClick={()=>setView('series')}>Ultimul cadru din serie</button>}
   </div>}
   {!incident&&can('editCameras')&&<div className="pole-create">
    <Button variant="primary" icon={Camera} onClick={generate} disabled={offline||!reference||shot?.pending||feed?.active}>
     {shot?.pending?'Se generează…':shot?.image?'Generează alt cadru':'Generează cadrul AI'}
    </Button>
    <small>{offline?'Camera nu are semnal.':feed?.active?'Seria este în curs.':'Un singur cadru · Consumă credit'}</small>
   </div>}
  </div>
  {shot?.error&&<p className="studio-error" role="alert">{shot.error}</p>}
  {scene?<div className="shot-meta">
   <strong>Cameră pe stâlp · {z.name} · sector {source.sector+1}</strong>
   <span>Înălțime virtuală {scene.camera.position[2].toLocaleString('ro-RO')} m · unghi {scene.camera.horizontalFov}° · {1+scene.nearby.length} elemente GIS</span>
  </div>:<p className="studio-error">{info.error}</p>}
  {frame&&frame===latest&&children}
 </div>
}
