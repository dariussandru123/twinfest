import {overviewPoint} from './camera-scene'
import {frameInterval} from './camera-profile'
import {initialWeather} from './conditions'
import {forecast} from './forecast'
import {clockText,isEvent,planningScore} from './lineup'
import {anchors,zoneNames} from './plan'
import {fromAttraction} from './popularity'

const interval=frameInterval/60

// Use the same buildup and dispersal windows as the stage demand model.
function nearbyActs(acts,minute){
 return acts.filter(a=>a.start<minute+45&&a.end>minute-25).map(a=>({
  stage:a.s,name:a.name,score:planningScore(a)??fromAttraction(3),
  start:a.start,end:a.end,kind:isEvent(a)?'event':'artist',
  phase:minute<a.start?'soon':minute<a.end?'live':'ended'
 }))
}

export function dayCameraPlan({event,shows,trains,forecasts=initialWeather(),plan,slots=plan?zoneNames(plan):[]}){
 const result=forecast({event,shows,trains,slots,day:0,weather:forecasts[0]})
 const {open,close,attendance,acts}=result
 const positions=plan?anchors(plan).map(f=>f&&overviewPoint(plan,f)):[]
 const frames=[]
 let samples=[]
 for(const sample of result.frames){
  samples.push(sample)
  const {minute,total,weather}=sample
  if((minute-open)%interval!==0&&minute!==close)continue

  // Counts measure the preceding interval, while people and weather are
  // instantaneous. Include any short final interval exactly once.
  const sum=key=>samples.reduce((n,f)=>n+f[key],0)
  const zones=sample.zones.map(({index,name,n,cap,v})=>({index,name,n,cap,v}))
  const areas=zones.filter(z=>positions[z.index]).map(z=>({
   name:z.name.slice(0,80),people:z.n,capacity:z.cap,position:positions[z.index]
  }))
  const capacity=zones.reduce((n,z)=>n+z.cap,0)
  const covered=zones.reduce((n,z)=>n+z.n,0)
  frames.push({
   minute,time:clockText(minute),total,entering:sum('entering'),leaving:sum('leaving'),
   weather,zones,
   acts:minute===close?[]:nearbyActs(acts,minute),
   // Include passages since the preceding shot, even between two frames.
   trains:result.trains.filter(t=>t.minute>(frames.at(-1)?.minute??open-1)&&t.minute<=minute)
    .map(({name,minute,start,end})=>({name,minute,start,end})),
   areas,occupancy:capacity?Math.round(100*covered/capacity):null
  })
  samples=[]
 }
 return {open,close,frames,attendance}
}
