import {useEffect,useMemo,useState} from 'react'
import {Crew as Users,Wave as Activity,Camera as Video} from '../signs'
import {CloudRain,CloudLightning,Flame,ShieldAlert,TrendingDown,PersonStanding,TrainFront,AlertTriangle} from 'lucide-react'
import {demoIssues as liveIssues} from './ui'
import {demoIssues,advanceAlertLog,REVIEW_MS} from './alert-rules'
import {captureAlert} from './alert-capture'
import {clock} from './monitoring'

const icons={Users,Activity,Video,CloudRain,CloudLightning,Flame,ShieldAlert,TrendingDown,PersonStanding,TrainFront}
const names=new Map(Object.entries(icons).map(([name,icon])=>[icon,name]))

function restore(key){
 try{
  const {issues,status}=JSON.parse(sessionStorage.getItem(key))
  if(Array.isArray(issues)&&status&&typeof status==='object'){
   return {key,status,detected:null,issues:issues.map(i=>({...i,icon:icons[i.icon]??AlertTriangle,restored:true}))}
  }
 }catch{}
 return {key,status:{},issues:[],detected:null}
}

export function alertSignals(monitor,geometry,event){
 const demo=monitor.live.demo
 const detected=demo?demoIssues(monitor):liveIssues(monitor)
 const lastWhen=clock(monitor.at,!demo)+(monitor.live.minute>=1440?' +1':'')
 return detected.map(d=>{
  // A queue becoming over capacity is an escalation of the same incident.
  const key=d.key==='queue-3'?'cap-3':d.key
  // Keep the last measured crowd peak when the threshold stops firing.
  const peak=!demo&&key.startsWith('crowd-')&&monitor.live.frame?.zones?.find(z=>z.index===d.zone)?.peakPoint
  const point=peak&&geometry?geometry.unproject(peak):undefined
  const issue={...d,point,key:(demo?'exercise:':'live:')+key,exercise:demo,lastWhen}
  return {...issue,capture:captureAlert(issue,monitor,geometry,event)}
 })
}

export function useAlertLog(monitor,enabled,scope,geometry,event){
 const key='festival-twin:alerts:v1:'+scope
 const [log,setLog]=useState(()=>restore(key))
 const detected=useMemo(()=>enabled?alertSignals(monitor,geometry,event):null,[monitor,enabled,geometry,event])
 // Reconcile once per sensor update, before rendering children. This keeps
 // the open dialog and all counters on the same snapshot as the GIS map.
 if(log.key!==key)setLog(restore(key))
 else if(log.detected!==detected){
  const previous=log.detected==null&&detected?log.issues.map(a=>a.capture?a:{...a,capture:captureAlert(a,monitor,geometry,event)}):log.issues
  const update=detected?advanceAlertLog(previous,detected,log.status,Date.now(),monitor):null
  setLog({...log,...update,detected})
 }
 const {issues,status}=log
 const next=issues.reduce((due,a)=>a.quietSince!=null&&!a.recovery&&!a.review?Math.min(due,a.quietSince+REVIEW_MS):due,Infinity)
 useEffect(()=>{
  if(!Number.isFinite(next))return
  // The review badge must also update when playback is paused or has ended.
  const timer=setTimeout(()=>{
   const now=Date.now()
   setLog(prev=>({...prev,issues:prev.issues.map(a=>
    a.quietSince!=null&&!a.recovery&&!a.review&&now-a.quietSince>=REVIEW_MS?{...a,review:true}:a)}))
  },Math.max(0,next-Date.now())+1)
  return ()=>clearTimeout(timer)
 },[next])
 useEffect(()=>{
  if(!issues.length)return
  try{
   sessionStorage.setItem(log.key,JSON.stringify({issues,status},(k,v)=>k==='icon'?names.get(v):v))
  }catch{}
 },[log.key,issues,status])
 function setStatus(value){
  setLog(prev=>({...prev,status:typeof value==='function'?value(prev.status):value}))
 }
 const active=useMemo(()=>issues.filter(a=>status[a.id]?.state!=='Rezolvată'),[issues,status])
 return {issues,status,setStatus,active}
}
