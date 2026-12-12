import {clockText,isEvent,planningScore} from './lineup'
import {frameAt} from './forecast'
import {closedAt,railFocus} from './trains.js'
import {weatherLevel,weatherPresets} from './conditions'

export const pauseSeconds=4

// Forecast zones retain the sum of all gates. Map and controls display
// the component gates instead, never both the sum and the individual rows.
export function displayZones(frame){
 return frame.gates?.length?frame.zones.flatMap(z=>z.index===4?frame.gates:z):frame.zones
}
export function railNotice(result,minute){
 const range=closedAt(result.barriers,minute)
 if(!range)return null
 const train=range.trains.find(t=>t.minute>=Math.floor(minute))??range.trains.at(-1)
 const passing=train.minute===Math.floor(minute)
 return {kind:'rail',zone:railFocus,key:'rail-'+range.start,
  title:passing?'Tren în trecere · '+train.name:'Pericol feroviar · Barieră coborâtă',
  text:(passing?'Traversare blocată':train.name+' la '+train.time)+' · Redeschidere la '+clockText(range.end)}
}

// Pre-index the simulated clock, including minutes between the 5 min samples.
// At high playback speed an entire minute may pass in a single paint.
export function simulationEvents(result,motion){
 const {open,close,acts,barriers}=result
 const timeline=new Map()
 function add(minute,kind,zone,title,text,pause=true,condition){
  if(minute<open||minute>close)return
  if(!timeline.has(minute))timeline.set(minute,[])
  const list=timeline.get(minute)
  list.push({minute,kind,zone,title,text,pause,condition,key:[minute,kind,zone,list.length].join('-')})
 }
 for(const r of barriers){
  if(r.start>=close||r.end<=open)continue
  const start=Math.max(open,r.start)
  add(start,'rail',railFocus,'Pericol feroviar · Barieră coborâtă',
    r.trains.map(t=>t.name+' la '+t.time).join(' · ')+' · Traversare blocată până la '+clockText(r.end))
  for(const t of r.trains)if(t.minute>start&&t.minute<close)
   add(t.minute,'rail',railFocus,'Tren în trecere · '+t.name,'Traversare blocată până la '+clockText(r.end))
  add(r.end,'clear',railFocus,'Barieră ridicată','Circulația pietonală se reia la trecerea la nivel.')
 }
 const name=i=>result.frames[0].zones.find(z=>z.index===i)?.name
 const score=a=>planningScore(a)??50
 const top=Math.max(0,...acts.filter(a=>!isEvent(a)).map(score))
 const counts=[],levels=new Map(),announced=new Map()
 let lastWeather,previousHot=new Map()
 // Suppress repeated crossings of the same threshold. Red can always
 // interrupt an amber notice, even if they are only one minute apart.
 function pressure(t,id,zone,v,title,text){
  const level=v>=100?2:v>=80?1:0
  const previous=levels.get(id)||0
  if(level>previous&&t-(announced.get(id+'-'+level)??-Infinity)>=12){
   add(t,'busy',zone,title,text,level===2)
   announced.set(id+'-'+level,t)
  }
  levels.set(id,previous===2&&v>=90?2:previous&&v>=75?Math.max(1,level):level)
 }
 for(let t=open;t<=close;t++){
  const estimate=frameAt(result,t)
  const frame=motion?motion.countFrame(estimate,true):estimate
  counts.push(frame)
  for(const z of displayZones(frame)){
   const density=z.density!=null
   const detail=density?z.density.toFixed(1).replace('.',',')+' pers./m² la vârf':z.v+'% ocupare'
   const title=z.v<100?'Aglomerație':density?'Densitate ridicată':'Capacitate atinsă'
   pressure(t,z.index,z.index,z.v,title+' · '+z.name,detail+' · '+z.n.toLocaleString('ro-RO')+' persoane')
  }
  // Other corridors need three neighbouring segments over the threshold
  // for two consecutive minutes. Never point those notices at the centre.
  const hot=new Map()
  for(const lane of frame.hot??[]){
   const {id,name,sustained}=lane
   hot.set(id,sustained)
   pressure(t,'lane-'+id,-1,Math.min(sustained,previousHot.get(id)||0),'Alee aglomerată · '+name,
    'Densitate ridicată pe mai multe segmente consecutive.')
  }
  for(const id of previousHot.keys())if(!hot.has(id))levels.delete('lane-'+id)
  previousHot=hot
  const level=weatherLevel(frame.weather)
  if(level!==lastWeather&&['rain','storm','heat','extreme'].includes(level)&&t<close){
    const severe=level==='storm'||level==='extreme'
    const detail=level==='storm'?'Sosirile încetinesc. O parte din public se retrage de la scene și pleacă mai devreme.':
      level==='extreme'?'Mai puțini spectatori rămân la scene. Crește cererea de băuturi.':
      level==='rain'?'Sosirile întârzie puțin.':'Mai multe opriri la baruri.'
    add(t,'weather',-1,weatherPresets[level]+' · '+frame.weather.temp+' °C',detail,severe,level)
  }
  lastWeather=level
 }
 for(const a of acts){
  const major=!isEvent(a)&&(score(a)>=80||score(a)>=60&&score(a)===top)
  const lead=major?30:15
  add(a.start-lead,'soon',a.s,a.name+' în '+lead+' min',name(a.s)+' · Începe la '+clockText(a.start))
  add(a.start,isEvent(a)?'moment':'live',a.s,isEvent(a)?'Moment artistic · '+a.name:a.name+' · Live',
    name(a.s)+' · Până la '+clockText(a.end))
  add(a.end,'end',a.s,a.name+' · Final',name(a.s)+' · Sfârșitul '+(isEvent(a)?'momentului artistic.':'concertului.'))
 }
 add(close,'exit',4,'Porțile s-au închis','Sfârșitul zilei de festival.')
 for(const events of timeline.values())events.sort((a,b)=>Number(b.pause)-Number(a.pause))
 return {timeline,counts}
}
// A fast playback tick may skip past a whole minute. Collect all notices up
// to the first stop. Count display time separately, in wall-clock seconds.
export const toastSeconds=3.5
export function playbackEvents(timeline,from,to){
 const notices=[]
 for(let t=Math.floor(from)+1;t<=to;t++){
  const events=timeline.get(t)
  if(!events)continue
  notices.unshift(...events)
  if(events.some(e=>e.pause!==false))return {stop:events,notices}
 }
 return {stop:null,notices}
}
export function nextStop(timeline,from,to){
 return playbackEvents(timeline,from,to).stop
}
