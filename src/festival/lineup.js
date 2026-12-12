import {popularity,attraction,audience,fromAttraction} from './popularity'

// A set: {id, name, day, s (stage index), start, end, genre, count, score, pop, source, photo?}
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

export function fromDemo(shows,names){
  return [0,1,2].flatMap(day=>shows.map(r=>{
    const a=r.a>=8?r.a:r.a+[8,0,16][day]
    return {id:'demo-'+day+'-'+r.id,name:names[a],photo:a%8,day,s:r.s,start:r.start,end:r.end,genre:'',
      count:r.count,score:r.count>20000?5:4,pop:null,source:'demo'}
  }))
}
const number=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max?v:null
function clean(item){
  if(!item||typeof item!=='object'||typeof item.name!=='string'||!item.name.trim())return null
  const set={id:typeof item.id==='string'&&item.id?item.id:uid(),name:item.name.trim().slice(0,100),
    day:number(item.day,0,6),s:number(item.s,0,9),start:number(item.start,0,1800),end:number(item.end,0,1800),
    genre:typeof item.genre==='string'?item.genre.slice(0,60):'',count:number(item.count,0,1e6)??0,score:number(item.score,1,5),
    pop:item.pop&&typeof item.pop==='object'?item.pop:null,source:typeof item.source==='string'?item.source:'manual'}
  if(Number.isInteger(item.photo))set.photo=item.photo
  if(set.start==null||set.end==null||set.end<=set.start)set.start=set.end=null
  return set
}
export function loadLineup(fallback){
  try{
    const data=JSON.parse(globalThis.localStorage?.getItem(STORE))
    if(!Array.isArray(data?.sets))return fallback
    return data.sets.map(clean).filter(Boolean)
  }catch{return fallback}
}
export function saveLineup(sets){
  try{globalThis.localStorage?.setItem(STORE,JSON.stringify({version:1,sets}));return true}catch{return false}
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
  genre:['gen','genre','stil','style']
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
    const set={id:uid(),name:name.slice(0,100),day,s,start,end,genre:cell('genre').slice(0,60),count:0,score:null,pop:null,source:'csv'}
    const other=clash(sets,set)
    if(other){note('se suprapune cu '+other.name+'. L-am lăsat neprogramat.');set.start=set.end=null}
    sets.push(set)
  })
  return {sets,problems}
}
const quote=v=>{const t=String(v??'');return /[",;\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}
export function toCSV(sets,{stages}){
  const lines=[['artist','zi','scena','inceput','sfarsit','gen','popularitate']]
  for(const r of [...sets].sort((a,b)=>(a.day??9)-(b.day??9)||(a.s??9)-(b.s??9)||(a.start??0)-(b.start??0)))
    lines.push([r.name,r.day==null?'':r.day+1,r.s==null?'':stages[r.s],r.start==null?'':clockText(r.start),r.end==null?'':clockText(r.end),r.genre,planningScore(r)??''])
  return '﻿'+lines.map(l=>l.map(quote).join(',')).join('\r\n')+'\r\n'
}
// Sample file: two placed sets, one with day only (the AI or the organiser places it), one name only.
export function template(stages){
  const at=i=>stages[i]??stages[0]
  return '﻿'+[['artist','zi','scena','inceput','sfarsit','gen'],['Subcarpați',1,at(0),'22:00','23:30','folk electronic'],
    ['INNA',2,at(0),'23:45','01:15','dance'],['Vama',2,at(2),'21:00','22:15','pop rock'],['Golan',3,'','','','electronic'],['Irina Rimes','','','','','']]
    .map(l=>l.map(quote).join(',')).join('\r\n')+'\r\n'
}

// Stores a looked-up profile on the set and refreshes the planning numbers that depend on it.
export function withProfile(set,profile,total){
  if(!profile)return set
  const p=profile.popularity
  const pop={found:profile.found,approx:!!profile.approx,score:p,name:profile.name,checked:profile.checked||Date.now(),
    deezer:profile.deezer?{id:profile.deezer.deezer,fans:profile.deezer.fans,picture:profile.deezer.picture,link:profile.deezer.link}:null,
    lastfm:profile.lastfm?.found?{listeners:profile.lastfm.listeners,plays:profile.lastfm.plays,tags:profile.lastfm.tags,url:profile.lastfm.url}:null,
    lastfmError:profile.lastfm?.error||'',
    // nokey: no LASTFM_API_KEY on the server · missing: Last.fm does not know the artist · error: bad key or no answer
    lastfmState:profile.lastfm==null?'nokey':profile.lastfm.found?'found':profile.lastfm.error?'error':'missing'}
  const next={...set,pop}
  if(p!=null){next.score=attraction(p);next.count=audience(p,total)}
  if(!next.genre&&pop.lastfm?.tags?.length)next.genre=pop.lastfm.tags[0]
  return next
}
// No data and no manual attraction yet: plan with a mid-range attraction (3) rather than zero.
export const estimate=(set,total)=>{const p=planningScore(set);return p!=null?audience(p,total):set.count||audience(fromAttraction(3),total)}
export {popularity,attraction,audience}

// AI placements (day, stage, position per artist) → times. Each stage starts at `start`; sets follow in order
// with `gap` minutes between them. Existing durations are kept; new sets get `length`, the closer `headliner`.
export function arrange(sets,placements,{start=1080,gap=15,length=60,headliner=90,close=1740}={}){
  const groups=new Map()
  for(const p of placements){
    const k=p.day+':'+p.stage
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(p)
  }
  const result=new Map(),warnings=[]
  for(const list of groups.values()){
    list.sort((a,b)=>a.position-b.position||a.ref-b.ref)
    let t=start
    list.forEach((p,i)=>{
      const set=sets[p.ref],own=placed(set)?set.end-set.start:0
      const span=own>=20&&own<=240?own:i===list.length-1?headliner:length
      const next={...set,day:p.day,s:p.stage,start:t,end:t+span}
      if(next.end>close)warnings.push(set.name+' se termină după închidere ('+clockText(next.end)+').')
      result.set(p.ref,{set:next,reason:p.reason,note:p.note})
      t=next.end+gap
    })
  }
  return {rows:sets.map((set,ref)=>({ref,before:set,...(result.get(ref)||{set,reason:''})})),warnings}
}
