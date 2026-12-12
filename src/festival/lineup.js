import {popularity,attraction,fromAttraction,HEADLINER,pull} from './popularity'

// A set: {id, name, day, s (stage index), start, end, genre, score, pop, source, kind?, photo?}
// kind 'event' marks a special moment (ceremony, fireworks…): no Deezer lookup, its pull is the manual attraction.
// start/end are minutes after midnight of the festival day; times after midnight continue past 1440
// (01:30 → 1530), so a night never wraps. day, s, start and end are null for an artist not yet placed.
export const STORE='festival-twin:lineup:v1'
export const fold=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export const uid=()=>globalThis.crypto?.randomUUID?.()??'set-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)
// "HH:MM" → minutes. Hours before 06:00 belong to the same night (+24 h).
export function minutes(text){
  const m=/^\s*(\d{1,2})[:.h](\d{2})\s*$/.exec(String(text??''))
  if(!m)return null
  const h=+m[1],min=+m[2]
  if(h>23||min>59)return null
  return (h<6?h+24:h)*60+min
}
export const clockText=n=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const placed=set=>set.day!=null&&set.s!=null&&set.start!=null&&set.end!=null
export const clash=(sets,set)=>placed(set)?sets.find(o=>o.id!==set.id&&placed(o)&&o.day===set.day&&o.s===set.s&&o.start<set.end&&o.end>set.start):undefined
// Popularity used for planning: measured when found, otherwise derived from the manual 1–5 attraction.
export const planningScore=set=>set.pop?.score??(set.score?fromAttraction(set.score):null)

export const isEvent=set=>set?.kind==='event'
// Break ties by stage order, then by start time. Special moments never fill a poster.
export function dailyHeadliners(shows,days=3){
  const winners=Array(days).fill(null)
  const score=s=>planningScore(s)??fromAttraction(3)
  for(const s of shows){
    if(isEvent(s)||!placed(s)||!Number.isInteger(s.day)||s.day<0||s.day>=days)continue
    const best=winners[s.day]
    if(!best||score(s)>score(best)||score(s)===score(best)&&(s.s<best.s||s.s===best.s&&s.start<best.start))
      winners[s.day]=s
  }
  return winners.filter(Boolean)
}
// Demo rows: [day, stage, start, end, name, genre, attraction 1–5, kind?]. For artists the attraction is only used
// until the lookup brings the real popularity from Deezer and Last.fm.
export const fromDemo=rows=>rows.map(([day,s,start,end,name,genre,score,kind],i)=>
  ({id:'demo27-'+i,name,day,s,start,end,genre,score,pop:null,source:'demo',...(kind==='event'?{kind}:{})}))
// Popularity bands for the grid, strongest first.
export const tiers=[{min:80,label:'80+'},{min:60,label:'60–79'},{min:40,label:'40–59'},{min:0,label:'sub 40'}]
export const tier=set=>{const p=planningScore(set)??fromAttraction(3);return tiers.findIndex(t=>p>=t.min)}
// The first demo used invented artists (ids demo-<day>-<n>).
const oldDemo=set=>/^demo-\d/.test(set?.id)
const number=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max?v:null
function clean(item){
  if(!item||typeof item!=='object'||typeof item.name!=='string'||!item.name.trim())return null
  const set={id:typeof item.id==='string'&&item.id?item.id:uid(),name:item.name.trim().slice(0,100),
    day:number(item.day,0,6),s:number(item.s,0,9),start:number(item.start,0,1800),end:number(item.end,0,1800),
    genre:typeof item.genre==='string'?item.genre.slice(0,60):'',score:number(item.score,1,5),
    pop:item.pop&&typeof item.pop==='object'?item.pop:null,source:typeof item.source==='string'?item.source:'manual'}
  if(Number.isInteger(item.photo))set.photo=item.photo
  if(item.kind==='event'){set.kind='event';set.pop=null}
  if(set.start==null||set.end==null||set.end<=set.start)set.start=set.end=null
  return set
}
export function loadLineup(fallback){
  try{
    const data=JSON.parse(globalThis.localStorage?.getItem(STORE))
    if(!Array.isArray(data?.sets))return fallback
    // A saved lineup with the invented demo artists gets the current demo instead; anything added by hand stays.
    const own=data.sets.filter(set=>!oldDemo(set)).map(clean).filter(Boolean),demo=Array.isArray(fallback)?fallback:[]
    if(data.sets.some(oldDemo))return own.length?[...demo,...own]:fallback
    // Lineups saved before version 2 had no special moments: a saved demo gets the demo moments once, where they fit.
    if((data.version??1)<2&&own.some(set=>set.id.startsWith('demo27-'))){
      for(const set of demo)if(isEvent(set)&&!own.some(o=>o.id===set.id)&&!clash(own,set))own.push(set)
    }
    return own
  }catch{return fallback}
}
export function saveLineup(sets){
  try{globalThis.localStorage?.setItem(STORE,JSON.stringify({version:2,sets}));return true}catch{return false}
}

// CSV with comma or semicolon, quoted fields, optional BOM.
export function parseCSV(text){
  text=String(text).replace(/^﻿/,'')
  const top=text.split(/\r?\n/,1)[0],sep=(top.match(/;/g)||[]).length>(top.match(/,/g)||[]).length?';':','
  const rows=[]
  let cell='',quoted=false,row=[]
  for(let i=0;i<=text.length;i++){
    const ch=text[i]??'\n'
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted
    }else if(!quoted&&(ch===sep||ch==='\n')){
      row.push(cell.replace(/\r$/,'').trim());cell=''
      if(ch==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
    }else cell+=ch
  }
  if(quoted)throw Error('Ghilimele neînchise în fișier. Verifică rândurile cu text între ghilimele.')
  if(!rows.length)throw Error('Fișierul este gol.')
  return rows
}
const aliases={
  name:['artist','artistul','artisti','nume','name','trupa','band','act'],
  day:['zi','ziua','day','data','date'],
  stage:['scena','scene','stage'],
  start:['inceput','start','ora','ora inceput','ora de inceput','de la','from'],
  end:['sfarsit','final','end','ora sfarsit','ora de sfarsit','pana la','to'],
  duration:['durata','duration','minute'],
  genre:['gen','genre','stil','style'],
  kind:['tip','type','kind']
}
const column=header=>Object.keys(aliases).find(k=>aliases[k].includes(fold(header)))
// Day: 1–3, a weekday ("sâmbătă"), a day of month ("17", "17 iulie") or an ISO date.
export function dayIndex(value,days){
  const v=fold(value)
  if(!v)return null
  const iso=/^\d{4} \d{2} (\d{2})$/.exec(v),n=Number.parseInt(iso?iso[1]:v,10)
  if(!iso&&/^\d+$/.test(v)&&n>=1&&n<=days.length)return n-1
  const zi=/^ziua (\d+)$/.exec(v)
  if(zi&&+zi[1]>=1&&+zi[1]<=days.length)return +zi[1]-1
  const byDate=Number.isFinite(n)?days.findIndex(d=>fold(d).split(' ').includes(String(n))):-1
  if(byDate>=0)return byDate
  const word=v.split(' ')[0]
  const byName=word.length>=3?days.findIndex(d=>fold(d).split(' ')[0].startsWith(word.slice(0,3))):-1
  return byName>=0?byName:null
}
export function stageIndex(value,stages){
  const v=fold(value)
  if(!v)return null
  if(/^\d+$/.test(v)&&+v>=1&&+v<=stages.length)return +v-1
  const exact=stages.findIndex(s=>fold(s)===v)
  if(exact>=0)return exact
  const partial=stages.findIndex(s=>fold(s).includes(v)||v.includes(fold(s)))
  return partial>=0?partial:null
}
// Rows → sets. Anything that cannot be placed safely stays in the lineup as "not placed" with a note.
export function readLineup(text,{days,stages,open=960,close=1740}){
  const rows=parseCSV(text),header=rows.shift().map(column)
  if(!header.includes('name'))throw Error('Lipsește coloana artist. Folosește modelul CSV.')
  if(rows.length>500)throw Error('Fișierul are '+rows.length+' rânduri. Limita este 500.')
  const sets=[],problems=[]
  rows.forEach((row,i)=>{
    const line=i+2,cell=k=>{const j=header.indexOf(k);return j<0?'':row[j]??''}
    const name=cell('name').trim()
    if(!name)return problems.push({line,text:'Lipsește numele artistului. Rândul a fost ignorat.'})
    const note=t=>problems.push({line,text:name+': '+t})
    let day=dayIndex(cell('day'),days),s=stageIndex(cell('stage'),stages)
    if(cell('day')&&day==null)note('ziua „'+cell('day')+'” nu există în festival.')
    if(cell('stage')&&s==null)note('scena „'+cell('stage')+'” nu există pe teren.')
    let start=minutes(cell('start')),end=minutes(cell('end'))
    const duration=Number.parseInt(cell('duration'),10)
    if(start!=null&&end==null&&duration>0)end=start+duration
    // A morning end after 06:00 (02:00 → 07:00) still belongs to the same night.
    if(start!=null&&end!=null&&end<=start&&end<720)end+=1440
    if(cell('start')&&start==null||cell('end')&&end==null&&!(duration>0))note('ora nu este în formatul HH:MM.')
    if(start!=null&&end!=null&&end<=start){note('ora de sfârșit este înaintea începutului.');start=end=null}
    if(start!=null&&end!=null&&(start<open||end>close)){note('setul iese din programul festivalului ('+clockText(open)+' – '+clockText(close)+').');start=end=null}
    if(start==null||end==null)start=end=null
    const set={id:uid(),name:name.slice(0,100),day,s,start,end,genre:cell('genre').slice(0,60),score:null,pop:null,source:'csv'}
    if(/^(moment|event|eveniment)/.test(fold(cell('kind')))){set.kind='event';set.score=3}
    const other=clash(sets,set)
    if(other){note('se suprapune cu '+other.name+'. L-am lăsat neprogramat.');set.start=set.end=null}
    sets.push(set)
  })
  return {sets,problems}
}
const quote=v=>{const t=String(v??'');return /[",;\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}
export function toCSV(sets,{stages}){
  const lines=[['artist','zi','scena','inceput','sfarsit','gen','popularitate','tip']]
  for(const r of [...sets].sort((a,b)=>(a.day??9)-(b.day??9)||(a.s??9)-(b.s??9)||(a.start??0)-(b.start??0)))
    lines.push([r.name,r.day==null?'':r.day+1,r.s==null?'':stages[r.s],r.start==null?'':clockText(r.start),r.end==null?'':clockText(r.end),r.genre,planningScore(r)??'',isEvent(r)?'moment':'artist'])
  return '﻿'+lines.map(l=>l.map(quote).join(',')).join('\r\n')+'\r\n'
}
// Sample file: two placed sets, a special moment, one with day only (dragged onto the grid later), one name only.
export function template(stages){
  const at=i=>stages[i]??stages[0]
  return '﻿'+[['artist','zi','scena','inceput','sfarsit','gen','tip'],['Subcarpați',1,at(0),'22:00','23:30','folk electronic','artist'],
    ['INNA',2,at(0),'23:45','01:15','dance','artist'],['Foc de artificii',2,at(0),'23:30','23:45','','moment'],['Vama',2,at(2),'21:00','22:15','pop rock','artist'],
    ['Golan',3,'','','','electronic','artist'],['Irina Rimes','','','','','','artist']]
    .map(l=>l.map(quote).join(',')).join('\r\n')+'\r\n'
}

// Stores a looked-up profile on the set and refreshes the planning numbers that depend on it.
export function withProfile(set,profile){
  if(!profile)return set
  const p=profile.popularity
  const pop={found:profile.found,approx:!!profile.approx,score:p,name:profile.name,checked:profile.checked||Date.now(),
    deezer:profile.deezer?{id:profile.deezer.deezer,fans:profile.deezer.fans,picture:profile.deezer.picture,link:profile.deezer.link}:null,
    lastfm:profile.lastfm?.found?{listeners:profile.lastfm.listeners,plays:profile.lastfm.plays,tags:profile.lastfm.tags,url:profile.lastfm.url}:null,
    lastfmError:profile.lastfm?.error||'',
    // nokey: no LASTFM_API_KEY on the server · missing: Last.fm does not know the artist · error: bad key or no answer
    lastfmState:profile.lastfm==null?'nokey':profile.lastfm.found?'found':profile.lastfm.error?'error':'missing'}
  const next={...set,pop}
  if(p!=null){
    pop.manualScore=set.pop&&'manualScore' in set.pop?set.pop.manualScore:set.score
    next.score=attraction(p)
  }
  if(!next.genre&&pop.lastfm?.tags?.length)next.genre=pop.lastfm.tags[0]
  return next
}
const digits=v=>Number.parseInt(String(v??'').replace(/\D/g,''),10)||0
// Participants per festival day (Configurare → Participanți), or the festival total when a day is not set.
export const attendance=(event,days=3)=>Array.from({length:days},(_,i)=>digits(event?.['day'+(i+1)])||digits(event?.total)||150000)
// The crowd model for one day. The day's most popular act draws HEADLINER of the day's participants. Every other
// act draws in proportion to its pull relative to that act. While sets overlap, the more popular act keeps its
// crowd and the others share whoever is left; acts with the same pull share equally. Unknown popularity counts
// as attraction 3. Returns the share of the day's participants in front of each set, segment by segment.
function dayModel(list){
  const score=set=>planningScore(set)??fromAttraction(3)
  const top=Math.max(...list.map(score)),clear=list.length===1||list.some(set=>score(set)<top)
  const want=new Map(list.map(set=>[set.id,HEADLINER*pull(score(set),top)])),segments=[]
  const times=[...new Set(list.flatMap(set=>[set.start,set.end]))].sort((a,b)=>a-b)
  for(let i=0;i+1<times.length;i++){
    const start=times[i],end=times[i+1],share=new Map()
    const on=list.filter(set=>set.start<end&&set.end>start).sort((a,b)=>want.get(b.id)-want.get(a.id))
    let left=1
    for(let j=0;j<on.length;){
      let k=j
      while(k<on.length&&want.get(on[k].id)===want.get(on[j].id))k++
      const group=on.slice(j,k),need=group.reduce((sum,set)=>sum+want.get(set.id),0),fit=need<=left?1:left/need
      for(const set of group)share.set(set.id,want.get(set.id)*fit)
      left=Math.max(0,left-need*fit);j=k
    }
    segments.push({start,end,share})
  }
  return {score,top,clear,segments}
}
const placedByDay=sets=>{
  const days=new Map()
  for(const set of sets)if(placed(set))days.has(set.day)?days.get(set.day).push(set):days.set(set.day,[set])
  return days
}
// People in front of the stage for every placed set, by id: {count, share, headliner}. A set's estimate is its
// peak, so an act that starts as the headliner ends gets its full crowd from then on. Moments are never the headliner.
export function crowds(sets,people){
  const result=new Map()
  for(const [day,list] of placedByDay(sets)){
    const total=people[day]??people[0]??0,{score,top,clear,segments}=dayModel(list)
    for(const set of list){
      const peak=segments.reduce((max,g)=>Math.max(max,g.share.get(set.id)??0),0)
      result.set(set.id,{count:Math.round(total*peak/50)*50,share:peak,headliner:clear&&!isEvent(set)&&score(set)===top})
    }
  }
  return result
}
export {popularity,attraction}
