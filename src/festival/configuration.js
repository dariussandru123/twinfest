import {defaultEvent} from './event-defaults'
import {minutes} from './lineup'

const sessionKey='festival-twin:configuration:v1'
const defaults={
  parking:'6200',buses:'4',arrival:'15 min',gate:'Poarta Acces 1',
  stageLimit:'100%',queueLimit:'80%',channel:'În aplicație',owner:'Dispecerat'
}

export function readConfiguration(planName){
  const event={...defaultEvent,name:planName}
  const fallback={event,details:defaults,confirmed:null}
  try{
    const saved=JSON.parse(sessionStorage.getItem(sessionKey))
    if(saved?.planName!==planName)return fallback
    const valid=(data,keys)=>Object.keys(keys).every(k=>typeof data?.[k]==='string'&&data[k].trim())
    if(!valid(saved.event,event)||!valid(saved.details,defaults))return fallback
    const {open,close,total,day1,day2,day3}=saved.event
    if(minutes(open)==null||minutes(close)<=minutes(open)||
      ![total,day1,day2,day3].every(n=>Number.isSafeInteger(+n)&&+n>0))return fallback
    return {event:saved.event,details:saved.details,confirmed:saved.confirmed}
  }catch{return fallback}
}

export function saveConfiguration(planName,event,details,confirmed){
  try{sessionStorage.setItem(sessionKey,JSON.stringify({planName,event,details,confirmed}))}catch{/* Keep the in-memory draft. */}
}

// Keep a small fingerprint per section so the panel can identify subsequent edits.
export function fingerprint(value){
  const data=JSON.stringify(value)
  let hash=2166136261
  for(let i=0;i<data.length;i++)hash=Math.imul(hash^data.charCodeAt(i),16777619)
  return (hash>>>0).toString(36)
}

export function reviewSnapshot({event,details,terrain,lanes,shows,trains,forecasts,members}){
  const {name,place,dates,open,close,total,day1,day2,day3}=event
  const {parking,buses,arrival,gate,stageLimit,queueLimit,channel,owner}=details
  // Artist lookups may replace the manual score without changing the schedule.
  const program=shows.map(s=>[s.id,s.kind,s.name,s.day,s.s,s.start,s.end,
    s.pop?.score!=null&&'manualScore' in s.pop?s.pop.manualScore:s.score])
  return {
    event:fingerprint([name,place,dates,open,close]),
    attendance:fingerprint([total,day1,day2,day3]),
    terrain,program:fingerprint(program),weather:fingerprint(forecasts),
    access:fingerprint([lanes,trains,parking,buses,arrival,gate]),
    limits:fingerprint([stageLimit,queueLimit,channel,owner]),
    team:fingerprint(members)
  }
}
