import {useEffect,useMemo,useState} from 'react'
import {hazardRun} from './hazards'
import {vegetationSpots} from './thermal-spots'
import {STEP} from './monitoring'
import {forecast} from './forecast'
import {usePlanTwin} from './twin-map'
import {LIVE_DAY,LIVE_RATE,liveModel,liveSnapshot,liveTime} from './live-feed'

const noEvents=[]
const anchorKey='festival-twin:live-start:v1'
function readStart(result){
 try{
  const saved=Number(sessionStorage.getItem(anchorKey)),now=Date.now()
  if(saved>0&&saved<=now&&liveTime(result,saved,now)<result.close)return saved
 }catch{}
 return null
}

// Real seconds for the sensors, even if the festival clock is already at closing.
// Keep ticking for the 30-second recovery window after a stop.
function useHazards(plan){
 const [run,setRun]=useState(null)
 const [elapsed,setElapsed]=useState(0)
 const events=run?.events??noEvents
 const running=events.filter(h=>h.start<=elapsed&&h.end>elapsed).length
 const pending=events.filter(h=>h.start>elapsed).length
 const on=running+pending>0
 useEffect(()=>{
  if(!run)return
  const tick=()=>{
   const at=Math.floor((Date.now()-run.start)/(STEP*1000))*STEP
   setElapsed(at)
   if(at>=run.end+30)setRun(null)
  }
  const timer=setInterval(tick,STEP*1000)
  return ()=>clearInterval(timer)
 },[run])
 function toggle(){
  if(on){setRun({...run,events:[],end:elapsed});return}
  const now=Date.now(),events=hazardRun(now,elapsed,{spots:vegetationSpots(plan)})
  setRun({start:now-elapsed*1000,events,end:Math.max(...events.map(h=>h.end))})
 }
 return {elapsed,running,pending,on,toggle,events}
}

export function useLiveFeed({enabled,plan,event,slots,shows,trains,weather}){
 const hazard=useHazards(plan)
 const result=useMemo(()=>forecast({event,slots,shows,trains,day:LIVE_DAY,weather}),[event,slots,shows,trains,weather])
 const [anchor,setAnchor]=useState(()=>readStart(result))
 const [stamp,setStamp]=useState(Date.now)
 // Keep the pedestrian model between live screens, without constructing
 // a second one for visitors who only use the simulation editor.
 const twin=usePlanTwin(enabled||anchor!=null?plan:null,result)
 const model=useMemo(()=>liveModel(result,twin.motion),[result,twin.motion])
 const minute=Math.floor(anchor===null?result.open:liveTime(result,anchor,stamp))
 useEffect(()=>{
  if(!enabled||hazard.on)return
  if(anchor===null){
   const start=Date.now()
   setStamp(start)
   setAnchor(start)
   try{sessionStorage.setItem(anchorKey,String(start))}catch{}
   return
  }
  let timer
  function tick(){
   clearTimeout(timer)
   const now=Date.now()
   setStamp(t=>Math.max(t,now))
   const instant=liveTime(result,anchor,now)
   if(instant<result.close){
    const untilNextMinute=(1-(instant%1))*60000/LIVE_RATE
    timer=setTimeout(tick,Math.ceil(untilNextMinute))
   }
  }
  tick()
  document.addEventListener('visibilitychange',tick)
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick)}
 },[enabled,anchor,result,hazard.on])
 const {on,elapsed,events}=hazard
 const monitor=useMemo(()=>liveSnapshot(model,slots,minute,on?{elapsed,events}:null),[model,slots,minute,on,elapsed,events])
 return {monitor,twin,anchor,hazard}
}
