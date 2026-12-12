import {droneId,frameInterval} from './camera-profile'
import {crowdFactor,lostSince,conditions} from './hazards'

// Demo clock in seconds from 22:30. Each reading represents a headcount
// within a ground sector, not a cumulative count of entries.
export const STEP=5, MAX_AGE=3*STEP, CLOCK_ORIGIN=22*60+30
export const clock=(sec,short=false)=>{
  const t=((CLOCK_ORIGIN*60+sec)%86400+86400)%86400
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(0,short?2:3).map(v=>String(v).padStart(2,'0')).join(':')
}
export const sectors=[16,6,4,1,2,1]
export const capacities=[50000,10000,16000,750,2600,3000]
export const pictures=[8,11,12,10,9,13]
const profiles=[
 [27700,30200,33900,36100,37000,38750,39200],
 [6200,7100,7300,8950,9200,9450,9300],
 [7100,6900,7050,7290,8340,8150,8640],
 [390,460,510,475,545,560,530],
 [1910,1530,1610,1420,1270,1410,1240],
 [1340,1510,1690,1580,1720,1640,1800]
]
const devices=sectors.flatMap((size,zone)=>Array.from({length:size},(_,sector)=>({
  zone,sector,drone:false,period:STEP
}))).map((d,i)=>({...d,id:'CAM '+String(i+1).padStart(2,'0'),seed:i}))
// A reproducible replay with slow arrivals/departures, uneven distribution
// within a zone, and small independent measurement errors on each frame.
function frame(device,t,hazards,reading){
  const {zone,sector,seed,id}=device
  if(reading){
    // Round cumulative boundaries so that the sectors add up to the zone,
    // including small groups just arriving or leaving a stage.
    const size=sectors[zone],edge=i=>Math.round(reading.n*(i/size+.03*Math.sin(2*Math.PI*i/size)))
    return {id,zone,sector,t,count:edge(sector+1)-edge(sector)}
  }
  const p=profiles[zone],u=Math.max(0,Math.min(6,6+t/600)),i=Math.min(5,Math.floor(u))
  const baseline=p[i]+(p[i+1]-p[i])*(u-i)
  const flow=1+.008*Math.sin(t/105+zone*2)+.003*Math.sin(t/38+zone)+.016*Math.sin(t/420)
  const size=sectors[zone],share=(1+.21*Math.sin(2*Math.PI*sector/size))/size
  // Neighbouring frames share most lighting and occlusion errors. Let the
  // bias drift slowly, leaving only a small frame-to-frame residual.
  const noise=1+.015*Math.sin(1.37*seed+t*.033)+.009*Math.cos(seed*2.7+t*.052)+.0015*Math.sin(seed+t*.37)
  return {id,zone,sector,t,count:Math.round(baseline*flow*share*noise*crowdFactor(hazards,zone,sector,t))}
}
export function observations(at,slots,hazards=[],model){
  // The closing reading is final. Earlier samples would leave departing
  // groups in the gate estimate after the broadcast clock stops.
  const offsets=at===model?.closingTime?[0]:[0,1,2]
  return devices.filter(d=>slots[d.zone]).flatMap(d=>{
    const end=model?model.lastReading(d,at):lostSince(hazards,d.seed,at)??at
    const t=Math.floor(end/d.period)*d.period
    return offsets.map(n=>{
      const instant=t-n*d.period
      return frame(d,instant,hazards,model?.zone(d.zone,instant))
    })
  })
}
const average=values=>values.reduce((sum,n)=>sum+n,0)/values.length
export function aggregate(frames,at){
  // Ignore out-of-order duplicates, future timestamps and expired frames.
  const streams=new Map(),cells=new Map()
  for(const f of frames){
    if(!Number.isFinite(f.t)||f.t>at||at-f.t>MAX_AGE||!Number.isFinite(f.count)||f.count<0)continue
    if(!streams.has(f.id))streams.set(f.id,new Map())
    streams.get(f.id).set(f.t,f)
  }
  for(const stream of streams.values()){
    const recent=[...stream.values()].sort((a,b)=>b.t-a.t).slice(0,3)
    const {zone,sector}=recent[0]
    const counts=recent.filter(f=>f.zone===zone&&f.sector===sector).map(f=>f.count).sort((a,b)=>a-b)
    const key=zone+'/'+sector
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(counts.length===3?counts[1]:average(counts))
  }
  // Cameras covering the same sector provide alternative estimates.
  // Only disjoint sectors can be added together.
  return new Map([...cells].map(([key,values])=>[key,Math.round(average(values))]))
}
export function snapshot(at,slots,hazards=[],model){
  const frames=observations(at,slots,hazards,model),cells=aggregate(frames,at)
  const sources=devices.filter(d=>slots[d.zone]).map(d=>{
    const latest=frames.find(f=>f.id===d.id)
    return {...d,...latest,online:at-latest.t<=MAX_AGE,estimate:cells.get(d.zone+'/'+d.sector)}
  })
  const zones=slots.map((name,index)=>{
    if(!name)return null
    const values=Array.from({length:sectors[index]},(_,j)=>cells.get(index+'/'+j))
    const raw=values.includes(undefined)?null:values.reduce((sum,v)=>sum+v,0)
    const resolution=raw>=1000?10:5
    const n=raw===null?null:model?raw:Math.round(raw/resolution)*resolution
    const reading=model?.zone(index,at)
    const cap=reading?.cap??capacities[index]
    return {name:reading?.name??name,index,n,cap,v:n===null?null:reading?.v??Math.round(100*n/cap),img:pictures[index],sources:sources.filter(s=>s.zone===index)}
  }).filter(Boolean)
  const covered=zones.filter(z=>z.n!==null)
  const total=covered.length?covered.reduce((sum,z)=>sum+z.n,0):null
  const capacity=covered.reduce((sum,z)=>sum+z.cap,0)
  // One aerial view of the whole site. It can fly without any fixed cameras
  // and never contributes a second observation of the same audience.
  const drone={id:droneId,zone:null,sector:null,drone:true,online:true,
    t:model?.captureTime(at)??Math.floor(at/frameInterval)*frameInterval,period:frameInterval,
    count:total,occupancy:capacity?Math.round(100*total/capacity):null}
  sources.push(drone)
  return {at,slots,model,hazards,conditions:conditions(hazards,at),sources,zones,covered,drone,total,online:sources.filter(s=>s.online).length}
}
export function historyFor(monitor,minutes,zoneIndex=null){
  // Recalculate the entire window for the same footprint, so a signal loss
  // never resembles an abrupt crowd departure.
  const {at,slots}=monitor
  const covered=monitor.covered.filter(z=>zoneIndex===null||z.index===zoneIndex)
  if(!covered.length)return []
  const footprint=slots.map((s,i)=>covered.some(z=>z.index===i)?s:null)
  // Show every reading for the last five minutes. Longer charts sample
  // the same 5-second timeline at 15 or 60 seconds, up to 61 points.
  const stride=Math.max(1,Math.ceil(minutes/STEP))*STEP
  const intervals=minutes*60/stride
  return Array.from({length:intervals+1},(_,i)=>{
    const t=at-(intervals-i)*stride
    const row=snapshot(t,footprint,monitor.hazards,monitor.model)
    return {t,total:row.covered.length===covered.length?row.total:null}
  })
}
