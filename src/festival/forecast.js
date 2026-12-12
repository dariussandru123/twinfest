import {attendance,isEvent,minutes,placed,planningScore} from './lineup'
import {fromAttraction,HEADLINER,pull} from './popularity'
import {capacities} from './monitoring'
import {passage,closures,crossingTraffic,leavingQueue} from './trains.js'

// Scenario assumptions for the prototype, not calibrated visitor measurements.
const STEP=5, BAR=3, GATE=4, PATH=5
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const bell=(t,center,width)=>Math.exp(-.5*((t-center)/width)**2)
function ramp(x){
 const t=Math.max(0,Math.min(1,x))
 return t*t*(3-2*t)
}
const score=set=>planningScore(set)??fromAttraction(3)

// Integer allocation preserves the daily headcount across all intervals.
function split(n,weights){
 const total=sum(weights)
 let count=0,cumulative=0
 return weights.map(w=>{
  cumulative+=w
  const previous=count
  count=total?Math.round(n*cumulative/total):0
  return count-previous
 })
}

// Move one popular act into a free 15-minute gap, preserving the headliner.
function reschedule(acts,open,close){
 const ordered=acts.filter(a=>!isEvent(a)).sort((a,b)=>score(b)-score(a))
 for(const act of ordered.slice(1)){
  for(const delta of [15,-15]){
   const start=act.start+delta,end=act.end+delta
   if(start<open||end>close)continue
   if(!acts.some(a=>a!==act&&a.s===act.s&&a.start<end&&a.end>start))return {...act,start,end}
  }
 }
 return null
}

function conditions(weather,t,variant){
 const {kind,temp}=weather.find(w=>w.minute<=t)??{kind:'clear',temp:24}
 return variant===2&&t>=1320?{kind:'rain',temp:Math.min(temp,21)}:{kind,temp}
}
function exposure({kind,temp}){
 const heat=Math.max(kind==='heat' ? .7 : 0,ramp((temp-27)/10))
 return {heat,wet:kind==='storm'?1:kind==='rain' ? .6 : 0}
}

// Gates see a broad opening/closing wave plus narrower peaks before and
// after popular sets. Late concerts mostly draw people already on site.
function gateTraffic(times,acts,attendance,rail,weather,variant){
 const open=times[0],close=times.at(-1),span=close-open,last=times.length-1
 // If the program finishes early, most guests head out soon after the
 // final show. A smaller group stays until closing regardless of lineup.
 const lastEnd=acts.length?Math.max(...acts.map(a=>a.end)):close
 const exitPeak=Math.min(.85,(lastEnd+30-open)/span)
 const incoming=[],outgoing=[]
 for(const t of times){
  const progress=(t-open)/span
  let enter=bell(progress,.2,.125)+.32*bell(progress,.05,.05)
  let leave=.9*bell(progress,exitPeak,.076)+.1*bell(progress,.85,.076)
  for(const {start,end,appeal} of acts){
   enter+=1.35*appeal*(1-ramp(((start-open)/span-.44)/.25))*bell(t,start-45,38)
   leave+=1.2*appeal*ramp(((end-open)/span-.42)/.33)*bell(t,end+22,30)
  }
  // Each sample closes an interval. At opening nobody has passed the gate.
  incoming.push(t===open||t===close&&last>1?0:enter)
  outgoing.push(t===open?0:leave)
 }
 const entries=split(attendance,incoming)
 const scheduled=times.map(()=>0)
 entries.forEach((n,i)=>{
  const {heat,wet}=exposure(weather[i])
  const postponed=Math.round(n*(.48*wet+.16*heat))
  const staggered=variant===3?Math.round((n-postponed)/2):0
  scheduled[i]+=n-postponed-staggered
  const finalEntry=Math.max(1,last-1)
  scheduled[Math.min(i+10/STEP,finalEntry)]+=staggered
  scheduled[Math.min(i+30/STEP,finalEntry)]+=postponed
 })
 const {flow,buckets,waiting,inbound}=crossingTraffic(scheduled,times,rail)
 let total=0,flexible=attendance,weight=sum(outgoing)
 const frames=times.map((minute,i)=>{
  const {heat,wet}=exposure(weather[i])
  const entering=flow[i]
  total+=entering
  // Bad weather brings some departures forward. Recalculate the share
  // from the remaining pool so these people do not leave twice.
  const due=Math.round(flexible*outgoing[i]/Math.max(weight,1e-10)+total*(.006*wet+.0005*heat))
  const leaving=i===last?total:Math.min(flexible,total,due)
  total-=leaving
  flexible-=leaving
  weight-=outgoing[i]
  return {minute,total,entering,leaving,weather:weather[i],entryBuckets:buckets[i]}
 })
 return {frames,waiting,inbound}
}

// Demand builds over 45 min before a set, then disperses over 25 min.
// Simultaneous acts compete for the same people. Other visitors can
// remain in the rest of the venue, outside the six instrumented zones.
export function occupancy(n,cap){
 const percent=n*100/cap
 // Avoid reporting a crossing just because 79.6% or 99.6% rounded up.
 return percent<80?Math.min(79,Math.round(percent)):percent<100?Math.min(99,Math.round(percent)):Math.round(percent)
}

// Canvas and controls share the same interval, including a partial final one.
export function intervalAt({open,close,frames},time){
 const t=Math.max(open,Math.min(close,time??open))
 const i=Math.min(frames.length-2,Math.floor((t-open)/STEP))
 const a=frames[i],b=frames[i+1]
 return {a,b,t,f:(t-a.minute)/(b.minute-a.minute)}
}

export function frameAt(result,minute){
 const {a,b,t,f}=intervalAt(result,minute)
 if(!f)return a
 if(f===1)return b
 const mix=(x,y)=>Math.round(x+f*(y-x))
 const total=mix(a.total,b.total)
 let remaining=total
 const zones=a.zones.map((z,i)=>{
  const n=Math.min(remaining,mix(z.n,b.zones[i].n))
  remaining-=n
  const show=z.index<3?result.acts.find(s=>s.s===z.index&&s.end>t&&s.start<t+45):null
  return {...z,n,v:occupancy(n,z.cap),show:show??null}
 })
 return {minute:t,total,zones,weather:a.weather,flows:b.flows,
  entering:mix(a.entering,b.entering),leaving:mix(a.leaving,b.leaving)}
}

function distribute(frame,previous,acts,slots,top,{heat,wet}){
 const {minute:t,total,entering,leaving}=frame
 const demand=[0,0,0],shows=[null,null,null],prior=[]
 const buildup=start=>ramp((t-start+45)/50)
 const dispersal=end=>ramp((end+25-t)/30)
 for(const act of acts){
  const {set,start,end,appeal}=act
  const s=set.s
  demand[s]=Math.max(demand[s],appeal*buildup(start)*dispersal(end))
  // During a short changeover the shared audience stays in place. Only
  // the difference between the two crowds needs to arrive or disperse.
  const last=prior[s]
  if(last&&start-last.end<=15){
   const staying=Math.min(last.appeal,appeal)
   const leaving=(last.appeal-staying)*dispersal(last.end)
   const joining=(appeal-staying)*buildup(start)
   const combined=(staying+leaving+joining)*buildup(last.start)*dispersal(end)
   demand[s]=Math.max(demand[s],combined)
  }
  prior[s]=act
  if(start<=t&&t<end||!shows[s]&&t<start&&start-t<45)shows[s]=set
 }
 const n=capacities.map(()=>0),prev=capacities.map(()=>0)
 for(const z of previous?.zones??[])prev[z.index]=z.n
 const traffic=entering+leaving
 const recent=(previous?.entering??0)+(previous?.leaving??0)
 if(slots[GATE])n[GATE]=Math.min(total,Math.round((traffic+.5*recent)*(1+.3*wet)))
 let available=total-n[GATE]
 const stageShare=HEADLINER*(.55+.45*Math.min(1,top/90))*(1-.38*wet-.12*heat)
 const scale=available*stageShare/Math.max(1,sum(demand))
 for(let i=0;i<3;i++)n[i]=Math.floor(demand[i]*scale)
 available-=sum(n.slice(0,3))
 const transfer=sum(demand.map((_,i)=>Math.abs(n[i]-prev[i])))
 if(slots[BAR])n[BAR]=Math.min(available,Math.round(total*(.006+.007*heat+.004*wet)+.018*transfer))
 available-=n[BAR]
 if(slots[PATH])n[PATH]=Math.min(available,Math.round((total*.017+.2*transfer+.23*traffic)*(1+.32*wet)))
 frame.zones=slots.flatMap((name,index)=>{
  if(!name)return []
  const cap=capacities[index]
  return [{index,name,n:n[index],cap,v:occupancy(n[index],cap),show:shows[index]??null}]
 })
 // The arrows represent net transfers in this interval, not extra people.
 frame.flows=[]
 if(slots[PATH])for(const {index} of frame.zones){
  const change=index===GATE?leaving-entering:n[index]-prev[index]
  if(index===PATH||!change)continue
  frame.flows.push({from:change>0?PATH:index,to:change>0?index:PATH,n:Math.abs(change)})
 }
}

export function forecast({event,shows=[],day,trains=[],weather=[],slots=[],variant=-1}){
 const open=minutes(event.open)??960,end=minutes(event.close)??1740
 const close=end<=open?end+1440:end
 const times=Array.from({length:Math.ceil((close-open)/STEP)+1},(_,i)=>Math.min(close,open+i*STEP))
 const people=Math.round(attendance(event)[day]*(variant===1?1.2:1))
 const selected=shows.filter(a=>placed(a)&&a.day===day&&a.s<3&&slots[a.s]&&a.start<close&&a.end>open)
 const shifted=variant===0?reschedule(selected,open,close):null
 const top=Math.max(0,...selected.map(score))
 const acts=selected.map(a=>{
  const set=shifted&&a.id===shifted.id?shifted:a
  // Keep the lineup's logarithmic pull, with a small walk-up audience.
  return {set,start:set.start,end:set.end,appeal:.075+.925*pull(score(set),top)**.8}
 }).sort((a,b)=>a.start-b.start)
 const rail=trains.filter(t=>t.day===day&&minutes(t.time)!=null)
  .map(passage).sort((a,b)=>a.minute-b.minute)
 const hours=[...weather].sort((a,b)=>b.minute-a.minute)
 const barriers=closures(rail)
 const {frames,waiting,inbound}=gateTraffic(times,acts,people,barriers,times.map(t=>conditions(hours,t,variant)),variant)
 // People take several time steps to react to a change in conditions.
 const effect=exposure(frames[0].weather)
 frames.forEach((frame,i)=>{
  const {heat,wet}=exposure(frame.weather)
  effect.wet+=.4*(wet-effect.wet)
  effect.heat+=.4*(heat-effect.heat)
  distribute(frame,frames[i-1],acts,slots,top,effect)
 })
 return {frames,attendance:people,open,close,trains:rail,barriers,waiting,inbound,...leavingQueue(frames,barriers),shifted,acts:acts.map(a=>a.set)}
}
