import React,{useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {LocateFixed,Video,Loader2} from 'lucide-react'
import {useUI,Button} from './ui'
import {renderAlert} from './alert-render'
import {cameraStill} from './camera-still'
import {captureSeconds,isPersonAlert} from './alert-capture'
import {ThermalZoom} from './thermal-zoom'

export const displayDate=date=>date?.replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3.$2.$1')

const noop=()=>()=>{}
export function useIncidentStatus(id){
 const {incidentImages}=useUI()
 const get=()=>incidentImages?.get(id)
 return useSyncExternalStore(incidentImages?.subscribe??noop,get,get)
}

export function useIncidentPicture(item){
 const {plan,liveGeometry}=useUI()
 const id=item?.id
 const current=useIncidentStatus(id)
 // An older journal entry or a read-only profile can use the local
 // reconstruction and a saved photograph. Opening it never pays for a new one.
 const capture=item?.capture
 const local=useMemo(()=>{
  if(!capture||current)return null
  try{return renderAlert(plan,liveGeometry,capture)}catch{return null}
 },[current,plan,liveGeometry,capture,id])
 const [saved,setSaved]=useState(null)
 useEffect(()=>{
  if(!local)return
  let open=true
  cameraStill(local,false).then(image=>{if(open&&image)setSaved({frame:local,image})}).catch(()=>{})
  return ()=>{open=false}
 },[local])
 return current??(local&&saved?.frame===local?saved:{frame:local})
}

export function AlertFrame({item,onLocate,fallback}){
 if(isPersonAlert(item)){
  const {capture}=item,reading=capture?.thermal??item.thermal
  if(!reading?.spot?.point)return fallback
  return <div className="incident-photo incident-thermal">
   <ThermalZoom {...reading} temp={capture?.incident.heat??reading.temp}
     at={capture&&captureSeconds(capture)} counts={capture?.counts} embedded/>
   <Button variant="primary" icon={LocateFixed} className="incident-locate" onClick={onLocate}>Localizează</Button>
  </div>
 }
 return <CameraFrame item={item} onLocate={onLocate} fallback={fallback}/>
}

function CameraFrame({item,onLocate,fallback}){
 const {frame,image,loading,error}=useIncidentPicture(item)
 const [broken,setBroken]=useState(false)
 const [failed,setFailed]=useState(false)
 if(!frame||broken)return fallback
 const {source,incident,reference,mode}=frame
 const ready=image&&!failed
 return <div className="incident-photo">
  <img src={reference} alt={ready?'':'Simulare 3D · '+incident.site} onError={()=>setBroken(true)}/>
  {ready&&<img src={image} alt={'Simulare AI · '+incident.site} onError={()=>setFailed(true)}/>}
  <div className="incident-stamp">
   <span><Video size={14}/>{source.drone?source.id:'Stâlp · '+source.id}{mode==='thermal'&&' · IR'}</span>
   <time>{displayDate(incident.date)} · {incident.time}</time>
  </div>
  <span className="incident-origin" role="status" title={error}>
   {loading&&<Loader2 size={13}/>}
   {ready?'Simulare AI':loading?'3D · Se generează…':'Simulare 3D'}
   {incident.heat!=null&&' · '+String(incident.heat).replace('.',',')+' °C'}
  </span>
  <Button variant="primary" icon={LocateFixed} className="incident-locate" onClick={onLocate}>Localizează</Button>
 </div>
}
