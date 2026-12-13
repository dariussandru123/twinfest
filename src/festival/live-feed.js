import {frameAt} from './forecast'
import {CLOCK_ORIGIN,STEP,snapshot} from './monitoring'
import {frameInterval} from './camera-profile'
import {closedAt} from './trains.js'

export const LIVE_RATE=120
export const LIVE_RATES=[1,10,30,60,LIVE_RATE,240,480]
export const LIVE_DAY=0
export const secondsAt=minute=>(minute-CLOCK_ORIGIN)*60
export const minuteAt=seconds=>CLOCK_ORIGIN+seconds/60

// The anchor is shared by every live route. Hidden tabs catch up to elapsed
// time on their next paint. A completed broadcast holds its last frame.
export function liveTime({open,close},anchor,now){
 if(anchor==null)return open
 const {at,offset,rate,paused}=typeof anchor==='number'
  ?{at:anchor,offset:0,rate:LIVE_RATE,paused:false}:anchor
 return Math.min(close,open+offset+(paused?0:Math.max(0,now-at)*rate/60000))
}

// Preserve partial minutes so changing speed or resuming never drops time.
export function updatePlayback(result,anchor,now,rate){
 const position=liveTime(result,anchor,now)
 const toggle=rate==null
 const restart=toggle&&position>=result.close
 const paused=toggle?(!restart&&!anchor?.paused):!!anchor?.paused
 return {at:now,offset:restart?0:position-result.open,rate:rate??anchor?.rate??LIVE_RATE,paused}
}

export function latestCapture(frames,minute){
 // Festival minutes remain monotonic through midnight (01:00 = 1500).
 let frame=null
 for(const f of frames)if(f.minute<=minute&&(!frame||f.minute>frame.minute))frame=f
 return frame
}

// Only root groups enter, and only the final branches cross the exit.
// Splits on the grounds are not arrivals or departures.
function gateActivity(tracks,open,close){
 const length=close-open+1
 const arrivals=new Float64Array(length),departures=new Float64Array(length)
 for(const track of tracks){
  if(track.parent==null&&track.enter>=open&&track.enter<=close)arrivals[Math.ceil(track.enter-open)]+=track.n
  if(!track.children&&track.exit>=open&&track.exit<=close)departures[Math.ceil(track.exit-open)]+=track.n
 }
 for(let i=1;i<length;i++){
  arrivals[i]+=arrivals[i-1]
  departures[i]+=departures[i-1]
 }
 return minute=>{
  const i=minute-open
  return {entering:arrivals[i]-(arrivals[i-5]??0),leaving:departures[i]-(departures[i-5]??0)}
 }
}

export function liveModel(result,motion){
 const {open,close}=result
 const traffic=motion?.tracks&&gateActivity(motion.tracks,open,close)
 const cache=new Map()
 function read(minute){
  const m=Math.min(close,Math.max(open,minute))
  if(!cache.has(m)){
   const f=frameAt(result,m)
   cache.set(m,motion?{...motion.countFrame(f,true),...traffic?.(m)}:f)
  }
  return cache.get(m)
 }
 // Keep a lane on the density layer for a few minutes after the rush.
 // Reuse only already observed frames, always showing the current value.
 function recentLanes(minute){
  const lanes=new Set()
  for(let m=minute-4;m<minute;m++){
   for(const lane of cache.get(m)?.hot??[])lanes.add(lane.id)
  }
  return lanes
 }
 // Brief simulated link outages affect one camera, never the entire site.
 const losses=[28,277,496].map(delay=>secondsAt(open+delay))
 function lastReading(device,t){
  if(device.zone===5&&t<secondsAt(close)){
   const lost=losses.find(start=>t>=start&&t<start+6*60)
   if(lost!=null)return lost-STEP
  }
  return t
 }
 function zone(index,t){
  const m=minuteAt(t),lo=Math.floor(m)
  const a=read(lo).zones.find(z=>z.index===index)
  if(!a||m===lo)return a
  const b=read(lo+1).zones.find(z=>z.index===index)
  return {...a,n:Math.round(a.n+(b.n-a.n)*(m-lo))}
 }
 function captureTime(at){
  if(at>=secondsAt(close))return secondsAt(close)
  const first=secondsAt(open)
  return first+Math.floor((at-first)/frameInterval)*frameInterval
 }
 return {read,zone,lastReading,captureTime,result,recentLanes,closingTime:secondsAt(close)}
}

export function liveSnapshot(model,slots,minute,demo=null,playback=null){
 const {result,read}=model
 const {open,close,barriers,acts}=result
 // The incident exercise runs at 1× from 22:30. Keep its sensor readings
 // separate from the accelerated crowd forecast and its scheduled outages.
 minute=demo?Math.floor(minuteAt(demo.elapsed)):Math.min(close,Math.max(open,Math.floor(minute)))
 const frame=read(minute),ended=!demo&&minute===close
 const current=demo?snapshot(demo.elapsed,slots,demo.events):snapshot(secondsAt(minute),slots,[],model)
 const barrier=ended?null:closedAt(barriers,minute)
 const next=barriers.find(b=>b.start>minute&&b.start<close)
 const shows=ended?[]:acts.filter(a=>a.start<=minute&&a.end>minute)
 const upcoming=ended?[]:acts.filter(a=>a.start>minute).sort((a,b)=>a.start-b.start)
 return {...current,live:{minute,frame,barrier,next,shows,upcoming,ended,demo:!!demo,rate:demo?1:playback?.rate??LIVE_RATE,paused:!demo&&!ended&&!!playback?.paused}}
}
