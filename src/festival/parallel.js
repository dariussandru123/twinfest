import {attendance,clockText,isEvent,minutes,placed} from './lineup'
import {forecast} from './forecast'
import {weatherPreset} from './conditions'

// Each edit stays on a single stage. Preserve set lengths and the gap
// between swapped neighbours. Never move a ceremony or cross one.
function edits(sets,open,close){
 const options=[]
 const moved=(set,delta)=>({...set,start:set.start+delta,end:set.end+delta})
 for(let i=0;i<sets.length;i++){
  const a=sets[i],b=sets[i+1]
  if(isEvent(a))continue
  if(b&&!isEvent(b))options.push([moved(a,b.end-a.end),moved(b,a.start-b.start)])
  // Slide a run of concerts into free time, retaining up to 15 minutes
  // of existing changeover time on either side.
  const before=sets[i-1]
  const left=before?before.end+Math.min(15,a.start-before.end):open
  for(let j=i;j<sets.length&&!isEvent(sets[j]);j++){
   const last=sets[j],after=sets[j+1]
   const right=after?after.start-Math.min(15,after.start-last.end):close
   for(const delta of [-15,15,-30,30,-45,45,-60,60]){
    if(a.start+delta>=left&&last.end+delta<=right)
     options.push(sets.slice(i,j+1).map(s=>moved(s,delta)))
   }
  }
 }
 return options
}

function schedules(sets,open,close,limit,seed){
 const original={id:0,shows:sets,changes:[]}
 const programs=[original],groups=[]
 for(let stage=0;stage<3;stage++){
  const list=sets.filter(s=>s.s===stage).sort((a,b)=>a.start-b.start)
  if(list.some((s,i)=>s.start<open||s.end>close||s.end<=s.start||i&&s.start<list[i-1].end))
   return {error:'Verifică intervalele concertelor. Există suprapuneri sau ore în afara programului.'}
  const choices=edits(list,open,close)
  if(choices.length)groups.push(choices)
 }
 // Sample without replacement from the Cartesian product. Zero is
 // always the original. The same seed reproduces the same comparison.
 const size=groups.reduce((n,list)=>n*(list.length+1),1)
 const swaps=new Map()
 for(let i=1;i<Math.min(limit,size);i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const j=i+Math.floor(seed/4294967296*(size-i))
  let code=swaps.get(j)??j
  swaps.set(j,swaps.get(i)??i)
  const replacements=new Map()
  for(const list of groups){
   const k=code%(list.length+1)
   code=Math.floor(code/(list.length+1))
   if(k)for(const set of list[k-1])replacements.set(set.id,set)
  }
  const changes=sets.filter(s=>replacements.has(s.id)).map(s=>({before:s,after:replacements.get(s.id)}))
  programs.push({id:i,shows:sets.map(s=>replacements.get(s.id)??s),changes})
 }
 return {programs}
}

export function experiment({event,day,shows,slots,weather,trains,limit,spread,varyWeather,seed}){
 const open=minutes(event.open)??960,end=minutes(event.close)??1740
 const close=end<=open?end+1440:end
 const sets=shows.filter(s=>s.day===day&&placed(s)&&s.s<3&&slots[s.s])
 if(!sets.some(s=>!isEvent(s)))return {error:'Nu am găsit concerte pentru această zi pe primele trei scene. Alege altă zi sau adaugă artiști în program.'}
 const {programs,error}=schedules(sets,open,close,limit,seed)
 if(error)return {error}
 const span=close-open
 const stormStart=open+Math.floor(span*.45/5)*5
 const stormEnd=Math.min(close,stormStart+90)
 const hotEnd=Math.min(close,open+180)
 const front=(kind,start,until)=>{
  const base=[...weather].sort((a,b)=>a.minute-b.minute)
  const prev=base.filter(w=>w.minute<=until).at(-1)??{kind:'clear',temp:24}
  return [...base.filter(w=>w.minute<start||w.minute>until),
   {minute:start,...weatherPreset(kind,start)},{...prev,minute:until}]
 }
 const climates=[{name:'Prognoza zilei',weather}]
 if(varyWeather)climates.push(
  {name:'Caniculă',period:clockText(open)+'–'+clockText(hotEnd),weather:front('extreme',open,hotEnd)},
  {name:'Furtună',period:clockText(stormStart)+'–'+clockText(stormEnd),weather:front('storm',stormStart,stormEnd)})
 const people=attendance(event)[day]
 const deltas=spread?[-spread,0,spread]:[0]
 const cases=climates.flatMap(({name,period,weather},climate)=>deltas.map(delta=>({
  name,period,climate,weather,delta,planned:Math.max(1,Math.round(people*(1+delta/100)))
 })))
 return {open,close,programs,deltas,climates,people,context:{event,day,slots,trains,cases}}
}

// Keep only the synchronized traces and the measurements used in the UI.
// Simultaneous full stages count once. The closing sample has no duration.
export function measure({frames,attendance}){
 let full=0,peak=null,publicPeak=0
 const busiest=[]
 const trace=frames.map(({minute,total,zones},i)=>{
  publicPeak=Math.max(publicPeak,total)
  const stages=zones.filter(z=>z.index<3)
  const highest=stages.reduce((a,b)=>a.n/a.cap>=b.n/b.cap?a:b)
  busiest.push(highest.n?highest.index:null)
  if(!peak||highest.n/highest.cap>peak.n/peak.cap){
   const {name,v,n,cap,index}=highest
   peak={minute,name,v,n,cap,index}
  }
  if(highest.n>=highest.cap)full+=(frames[i+1]?.minute??minute)-minute
  return highest.v
 })
 return {trace,busiest,peak,full,publicPeak,attendance}
}

export function simulateProgram({event,day,slots,trains,cases},shows){
 return cases.map(({planned,weather})=>measure(forecast({
  event:{...event,['day'+(day+1)]:String(planned)},day,slots,trains,shows,weather
 })))
}

export function rankPrograms(rows,byPeak=false){
 const duration=(a,b)=>a.avg-b.avg||a.worst.full-b.worst.full
 const peak=(a,b)=>a.max-b.max
 const order=[...rows].sort((a,b)=>(byPeak?peak(a,b)||duration(a,b):duration(a,b)||peak(a,b))||
  a.changes.length-b.changes.length||a.id-b.id)
 return {order,best:order[0]}
}

export function summarize(programs,results){
 const rows=programs.map((program,i)=>{
  const trials=results[i]
  const worst=trials.reduce((a,b)=>b.full>a.full||b.full===a.full&&b.peak.v>a.peak.v?b:a)
  const avg=trials.reduce((sum,t)=>sum+t.full,0)/trials.length
  const extreme=trials.reduce((a,b)=>b.peak.v>a.peak.v||b.peak.v===a.peak.v&&b.full>a.full?b:a)
  return {...program,trials,avg,worst,extreme,max:extreme.peak.v}
 })
 return {rows,...rankPrograms(rows),base:rows[0],ceiling:Math.max(120,Math.ceil(Math.max(...rows.map(r=>r.max))/20)*20)}
}
