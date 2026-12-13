import {useEffect,useMemo,useState} from 'react'
import {hazardRun} from './hazards'
import {vegetationSpots} from './thermal-spots'
import {STEP} from './monitoring'
import {forecast} from './forecast'
import {twinGeometry} from './twin-geometry'
import {prepareCrowd} from './prepared-crowd'
import {LIVE_DAY,LIVE_RATE,LIVE_RATES,liveModel,liveSnapshot,liveTime,updatePlayback} from './live-feed'

const noEvents=[]
const anchorKey='festival-twin:live-start:v1'
function readStart(result){
 try{
  const saved=JSON.parse(sessionStorage.getItem(anchorKey))
  // Previous sessions only stored the start timestamp.
  const clock=typeof saved==='number'?{at:saved,offset:0,rate:LIVE_RATE,paused:false}:saved
  const now=Date.now()
  if(clock&&Number.isFinite(clock.at)&&clock.at>0&&clock.at<=now&&
     Number.isFinite(clock.offset)&&clock.offset>=0&&LIVE_RATES.includes(clock.rate)&&
     typeof clock.paused==='boolean'&&liveTime(result,clock,now)<result.close)return clock
 }catch{}
 return null
}

// Real seconds for the sensors, even if the festival clock is already at closing.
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
   if(at>=run.end)setRun(null)
  }
  const timer=setInterval(tick,STEP*1000)
  return ()=>clearInterval(timer)
 },[run])
 function toggle(){
  if(on){setRun(null);return}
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
 // Only the sensor data model is shared with the simulation. No map renderer
 // or animation loop is needed to read the cameras.
 const loaded=enabled||anchor!=null
 const geometry=useMemo(()=>loaded?twinGeometry(plan):null,[loaded,plan])
 const {layout,motion}=useMemo(()=>enabled&&geometry&&typeof document!=='undefined'?
   prepareCrowd(plan,geometry,result):{layout:null,motion:null},[enabled,plan,geometry,result])
 const model=useMemo(()=>liveModel(result,motion),[result,motion])
 const minute=Math.floor(liveTime(result,anchor,stamp))
 useEffect(()=>{
  if(!anchor)return
  try{sessionStorage.setItem(anchorKey,JSON.stringify(anchor))}catch{}
 },[anchor])
 useEffect(()=>{
  if(!enabled||hazard.on||anchor?.paused)return
  if(!anchor){
   const at=Date.now()
   setStamp(at)
   setAnchor({at,offset:0,rate:LIVE_RATE,paused:false})
   return
  }
  let timer
  function tick(){
   clearTimeout(timer)
   const now=Date.now()
   setStamp(t=>Math.max(t,now))
   const instant=liveTime(result,anchor,now)
   if(instant<result.close){
    const untilNextMinute=(1-(instant%1))*60000/anchor.rate
    timer=setTimeout(tick,Math.ceil(untilNextMinute))
   }
  }
  tick()
  document.addEventListener('visibilitychange',tick)
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick)}
 },[enabled,anchor,result,hazard.on])
 function change(rate){
  if(hazard.on||!anchor||(rate!=null&&!LIVE_RATES.includes(rate)))return
  const now=Date.now()
  setAnchor(current=>updatePlayback(result,current,now,rate))
  setStamp(now)
 }
 const {on,elapsed,events}=hazard
 const monitor=useMemo(()=>liveSnapshot(model,slots,minute,on?{elapsed,events}:null,anchor),[model,slots,minute,on,elapsed,events,anchor])
 const playback={open:result.open,close:result.close,anchor,toggle:()=>change(),setRate:change}
 return {monitor,geometry,layout,hazard,playback}
}
