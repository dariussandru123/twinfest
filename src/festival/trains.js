import {minutes} from './lineup'

const key='festival-twin:trains:v2'
export const railFocus=7
export const walkMinutes=3
const services=[
 ['T101 · București Nord',['16:35','16:10','16:45']],
 ['T103 · Constanța',['18:20','18:35','18:05']],
 ['T105 · București Nord',['20:10','20:30','20:20']],
 ['T106 · Constanța',['01:45','01:50','02:05']],
 ['T108 · București Nord',['03:45','03:50','04:05']]
]
const delay=n=>Number.isInteger(n)&&n>=1&&n<=15
export function passage(t){
 const minute=minutes(t.time)
 const before=delay(t.before)?t.before:2,after=delay(t.after)?t.after:1
 return {id:t.id,name:t.name,day:t.day,time:t.time,minute,start:minute-before,end:minute+after}
}
export const overlaps=(t,open,close)=>t.start<close&&t.end>open

// The crossing remains closed through overlapping or adjoining passages.
export function closures(trains){
 const ranges=[]
 for(const t of [...trains].sort((a,b)=>a.start-b.start)){
  const prev=ranges.at(-1)
  if(prev&&prev.end>=t.start){
   prev.end=Math.max(prev.end,t.end)
   prev.trains.push(t)
  }else ranges.push({start:t.start,end:t.end,trains:[t]})
 }
 return ranges
}
export const closedAt=(ranges,t)=>ranges.find(r=>r.start<=t&&t<r.end)

// The original v1 station times are retained as passage times on import.
// No train riders, station directions or boarding counts enter this model.
export function loadTrains(){
 try{
  const rows=JSON.parse(globalThis.localStorage?.getItem(key)??globalThis.localStorage?.getItem('festival-twin:trains:v1')??'null')
  if(Array.isArray(rows)&&rows.every(t=>typeof t?.id==='string'&&t.id&&[0,1,2].includes(t.day)
   &&typeof t.name==='string'&&t.name.trim()&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))
   &&new Set(rows.map(r=>r.id)).size===rows.length){
   return rows.map(({id,name,day,time,before,after})=>({id,name,day,time,before:delay(before)?before:2,after:delay(after)?after:1}))
  }
 }catch{}
 return [0,1,2].flatMap(day=>services.map(([name,times],i)=>({
  id:'train-'+day+'-'+i,day,name,time:times[day],before:2,after:1
 })))
}
export function saveTrains(trains){
 try{globalThis.localStorage.setItem(key,JSON.stringify(trains));return true}
 catch{return false}
}

// Minute buckets represent pedestrians who would reach the gate in that
// minute. Only the share using the crossing waits. Release the backlog
// gradually, then allow for the remaining walk from the track to the gate.
export function crossingTraffic(scheduled,times,ranges){
 const open=times[0],last=Math.max(1,times.length-2),cutoff=times[last]
 const arrivals=new Array(cutoff-open).fill(0)
 for(let i=1;i<=last;i++){
  const span=times[i]-times[i-1]
  for(let j=0;j<span;j++)arrivals[times[i-1]-open+j]=Math.round((j+1)*scheduled[i]/span)-Math.round(j*scheduled[i]/span)
 }
 const waiting=[],inbound=[],buckets=times.map(()=>[]),flow=times.map(()=>0)
 let backlog=0
 for(let i=0,k=1;i<arrivals.length;i++){
  const t=open+i,at=t-walkMinutes
  if(t>=times[k])k++
  const demand=arrivals[i],via=Math.round(.65*demand)
  // Late arrivals take the alternative approach if they would miss last entry.
  const block=closedAt(ranges,at)
  const held=block&&block.end+walkMinutes<cutoff?via:0
  const released=block?0:Math.min(backlog,Math.max(30,Math.ceil(via*.6)))
  backlog+=held-released
  const n=demand-held+released
  waiting.push(backlog)
  inbound.push(block&&!held?0:via)
  flow[k]+=n
  buckets[k].push(n)
 }
 // Any excess queue is diverted to the alternative approach near close.
 flow[last]+=backlog
 buckets[last][buckets[last].length-1]+=backlog
 return {flow,buckets,waiting,inbound}
}

export function interpolateQueue(q,x){
 const value=i=>q?.[i-1]??0
 const i=Math.floor(x)
 return value(i)+(value(i+1)-value(i))*(x-i)
}
export function queueSize(result,minute){
 const t=minute-result.open
 return Math.round(interpolateQueue(result.waiting,t+walkMinutes)+interpolateQueue(result.outside,t-walkMinutes))
}
export function leavingQueue(frames,ranges){
 let n=0
 const queue=[],outbound=[]
 for(let i=1;i<frames.length;i++){
  const start=frames[i-1].minute,span=frames[i].minute-start
  const flow=frames[i].leaving*.65/span
  for(let k=0;k<span;k++){
   n=closedAt(ranges,start+k+walkMinutes)?n+flow:Math.max(0,n-Math.max(30,flow*.6))
   queue.push(n)
   outbound.push(flow)
  }
 }
 return {outside:queue,outbound}
}
