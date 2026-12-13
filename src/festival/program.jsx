import React,{useEffect,useRef,useState} from 'react'
import {Search,Check,Trash2,RefreshCw,AlertTriangle,Loader2,ExternalLink,FileSpreadsheet} from 'lucide-react'
import {ImportFile as Upload} from '../signs'
import {useUI,Button,Tag,Bar,Avatar,colors,fmt,dayNames} from './ui'
import {capacities} from './monitoring'
import {uid,fold,minutes,clockText,placed,clash,readLineup,template,withProfile,planningScore,crowds,attendance,isEvent} from './lineup'

const compact=n=>n==null?'—':new Intl.NumberFormat('ro-RO',{notation:'compact',maximumFractionDigits:1}).format(n)
const serverHint='Pornește aplicația cu npm run dev sau Porneste-Festival-Twin.cmd.'
// The browser only talks to the local server. Keys stay there (.env).
async function request(path,options={}){
  if(globalThis.location?.protocol==='file:')throw Error('Datele artiștilor necesită serverul local. '+serverHint)
  let res
  try{res=await fetch(path,{cache:'no-store',...options})}
  catch(e){if(options.signal?.aborted)throw e;throw Error('Serverul local nu răspunde. '+serverHint)}
  const body=await res.json().catch(()=>null)
  if(!res.ok)throw Error(typeof body?.error==='string'?body.error:res.status===404?'Ruta lipsește pe server. Repornește serverul.':'Eroare '+res.status+' la server.')
  return body
}
const profileURL=(name,deezer)=>'/api/artists/profile?name='+encodeURIComponent(name)+(deezer?'&deezer='+deezer:'')
// Looks up many artists, three at a time, and reports progress as it goes.
export async function lookupMany(targets,{update,progress}){
  const queue=[...targets],state={running:true,done:0,total:targets.length,found:0,missing:0,failed:0,error:''}
  progress({...state})
  const retry=[]
  async function worker(again){
    while(queue.length){
      const t=queue.shift()
      try{
        const profile=await request(profileURL(t.name,t.deezer))
        update(t.id,profile)
        profile.found?state.found++:state.missing++
        if(again)state.failed--
      }catch(e){
        if(!again){state.failed++;retry.push(t)}
        state.error=e.message
      }
      if(!again)state.done++
      progress({...state})
    }
  }
  await Promise.all([worker(),worker(),worker()])
  // One more try for lookups that failed (a slow first connection to Deezer, a timeout).
  if(retry.length){queue.push(...retry);await Promise.all([worker(true),worker(true)])}
  progress({...state,running:false})
}
export function download(name,text,type='text/csv;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function Popularity({value}){
  return <div className="popscore" title="Popularitate 0–100 din fanii Deezer și ascultătorii Last.fm"><b>{value??'—'}</b><small>popularitate</small></div>
}
// What we found about an artist, with the sources and their limits stated plainly.
export function ArtistFacts({set,onRefresh,busy,embedded=false}){
  const pop=set.pop
  if(!pop)return null
  const lastfm={found:pop.lastfm&&'Last.fm · '+compact(pop.lastfm.listeners)+' ascultători',nokey:null,
    missing:'Last.fm · artist negăsit',error:'Last.fm · '+(pop.lastfmError||'eroare')}[pop.lastfmState||(pop.lastfm?'found':'nokey')]
  return <div className="artist-card">
    {!embedded&&<Avatar set={set} size={56}/>}
    <div className="grow stack sm">
      {!embedded&&<strong>{pop.name||set.name}</strong>}
      {!pop.found&&<p className="red">Nu am găsit date pentru „{set.name}”. Atracția se setează manual.</p>}
      {pop.approx&&<p className="warn"><AlertTriangle size={14}/> Potrivire aproximativă pentru „{set.name}”. Verifică dacă este artistul corect.</p>}
      <div className="facts">
        {pop.deezer&&<span>Deezer · {compact(pop.deezer.fans)} fani</span>}
        {pop.found&&lastfm&&(!embedded||pop.lastfm)&&<span className={pop.lastfmState==='found'?'':'muted'}>{lastfm}</span>}
      </div>
      {pop.lastfm?.tags?.length>0&&<div className="row wrap">{pop.lastfm.tags.slice(0,4).map(t=><Tag key={t}>{t}</Tag>)}</div>}
      <div className="row wrap links">
        {pop.deezer?.link&&<a href={pop.deezer.link} target="_blank" rel="noreferrer">Deezer <ExternalLink size={12}/></a>}
        {pop.lastfm?.url&&<a href={pop.lastfm.url} target="_blank" rel="noreferrer">Last.fm <ExternalLink size={12}/></a>}
        {onRefresh&&<button type="button" className="link" disabled={!!busy} onClick={onRefresh}><RefreshCw size={12}/> Actualizează datele</button>}
      </div>
    </div>
    <Popularity value={pop.score}/>
  </div>
}

export function ArtistProfile({item}){
 const {monitor,shows,slots,event,open,liveImages}=useUI()
 const artist=shows.find(a=>a.id===item.id)??item
 const zone=monitor.zones.find(z=>z.index===artist.s)
 const audience=React.useMemo(()=>crowds(shows,attendance(event)).get(artist.id)?.count,[shows,event,artist.id])
 const playing=monitor.live?.shows.some(a=>a.id===artist.id)
 return <div className="performer-profile stack">
  <div className="row"><Avatar set={artist} size={86} portrait/>
   <div><h2>{artist.name}</h2><p>{artist.genre}</p></div>
  </div>
  <div className="performance-times">
   <div><span>Scenă</span><strong>{zone?.name??slots[artist.s]}</strong></div>
   <div><span>Concert</span><strong>{clockText(artist.start)} – {clockText(artist.end)}</strong></div>
   {audience!=null&&<div><span>Public estimat</span><strong>{fmt(audience)} persoane</strong></div>}
   {playing&&zone?.n!=null&&<div><span>Acum în zonă</span><strong>{fmt(zone.n)} persoane</strong></div>}
  </div>
  {artist.pop?.found&&<ArtistFacts set={artist} embedded/>}
  {zone&&<Button onClick={()=>open('camera',{zone:zone.index,mode:liveImages?.mode})}>Vezi camera scenei</Button>}
 </div>
}

export function ArtistForm({item}){
  const {setSets,shows:all,notify,close,stages,event,can,simulate,simDay}=useUI()
  const people=attendance(event),open=minutes(event.open)??960,end=minutes(event.close)??1740
  const [draft,setDraft]=useState(()=>item?{...item}:{id:uid(),name:'',day:null,s:null,start:null,end:null,genre:'',score:3,pop:null,source:'manual'})
  const [query,setQuery]=useState(item?.name||''),[typing,setTyping]=useState(false)
  const [results,setResults]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState('')
  const [schedule,setSchedule]=useState(item?placed(item):true)
  const [day,setDay]=useState(String(item?.day??(item?'':simDay))),[s,setS]=useState(String(item?.s??0))
  const [from,setFrom]=useState(item?.start!=null?clockText(item.start):'22:00'),[to,setTo]=useState(item?.end!=null?clockText(item.end):'23:00')
  const [warning,setWarning]=useState(''),[sure,setSure]=useState(false)
  useEffect(()=>{
    const q=query.trim()
    if(!typing||fold(q).length<2){setResults(null);return}
    const controller=new AbortController()
    const timer=setTimeout(async()=>{
      setBusy('search');setError('')
      try{setResults((await request('/api/artists/search?q='+encodeURIComponent(q),{signal:controller.signal})).results)}
      catch(e){if(!controller.signal.aborted){setResults(null);setError(e.message)}}
      finally{if(!controller.signal.aborted)setBusy('')}
    },350)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,typing])
  async function profile(name,deezer){
    setBusy('profile');setError('');setResults(null);setTyping(false)
    try{
      const p=await request(profileURL(name,deezer))
      setDraft(d=>withProfile({...d,name:p.found?p.name:d.name||name},p))
      if(p.found)setQuery(p.name)
    }catch(e){setError(e.message)}
    finally{setBusy('')}
  }
  function type(value){
    setQuery(value);setTyping(true);setWarning('')
    setDraft(d=>d.pop&&fold(value)!==fold(d.pop.name)?{...d,name:value,pop:null,score:d.score||3}:{...d,name:value})
  }
  function save(e){
    e.preventDefault()
    const name=query.trim()
    if(!name)return setWarning('Scrie numele artistului.')
    let next={...draft,name}
    if(schedule){
      const a=minutes(from)
      let b=minutes(to)
      if(a!=null&&b!=null&&b<=a&&b<720)b+=1440
      if(a==null||b==null)return setWarning('Completează orele în formatul HH:MM.')
      if(b<=a)return setWarning('Ora de sfârșit trebuie să fie după început.')
      if(a<open||b>end)return setWarning('Alege un interval între '+clockText(open)+' și '+clockText(end)+'.')
      if(day==='')return setWarning('Alege ziua.')
      next={...next,day:+day,s:+s,start:a,end:b}
      const other=clash(all,next)
      if(other)return setWarning('Se suprapune cu '+other.name+' ('+clockText(other.start)+' – '+clockText(other.end)+') pe aceeași scenă.')
    }else next={...next,day:day===''?null:+day,s:null,start:null,end:null}
    if(next.pop?.score==null)next.score=next.score||3
    setSets([...all.filter(r=>r.id!==next.id),next]);close()
    notify(item?'Program actualizat':'Artist adăugat în program')
  }
  // The estimate depends on the rest of the day (the headliner, overlapping sets), so place the draft among them.
  const at=minutes(from),until=minutes(to),finish=at!=null&&until!=null&&until<=at&&until<720?until+1440:until
  const candidate=schedule&&day!==''&&at!=null&&finish>at?{...draft,day:+day,s:+s,start:at,end:finish}:null
  const crowd=candidate&&crowds([...all.filter(r=>r.id!==draft.id),candidate],people).get(candidate.id)
  const score=planningScore(draft),count=crowd?.count??0,capacity=capacities[+s]||0
  // Roles without program rights see the artist, the data found and the audience estimate, without editing.
  if(!can?.('editProgram'))return item?<div className="stack">
    <div className="row"><Avatar set={item} size={62}/><div><h2>{item.name}</h2><p>{placed(item)?dayNames[item.day]+' · '+stages[item.s]+' · '+clockText(item.start)+' – '+clockText(item.end):'Neprogramat'}</p></div></div>
    <ArtistFacts set={item}/>
    {placed(item)&&<p>Public estimat · {fmt(crowds(all,people).get(item.id)?.count??0)} din {fmt(capacities[item.s]||0)} locuri</p>}
    {can('simulare')&&placed(item)&&<Button onClick={()=>simulate(item.day,item.start,item.s)}>Vezi simularea</Button>}
  </div>:null
  return <form className="stack" onSubmit={save}>
    <div className="stack sm search-field">
      <label htmlFor="artist-name">Artist</label>
      <div className="search-box"><Search size={16}/><input id="artist-name" autoComplete="off" value={query} onChange={e=>type(e.target.value)} placeholder="Caută pe Deezer…" required maxLength={100} autoFocus={!item}/>{busy&&<Loader2 size={16} className="spin"/>}</div>
      {results&&<div className="search-results" role="listbox" aria-label="Artiști găsiți">
        {results.map(r=><button type="button" role="option" aria-selected="false" key={r.deezer} onClick={()=>profile(r.name,r.deezer)}>
          {r.picture?<img src={r.picture} alt="" width="34" height="34" loading="lazy" referrerPolicy="no-referrer"/>:<span className="initials">{r.name.slice(0,2)}</span>}
          <span className="grow"><strong>{r.name}</strong><small>{compact(r.fans)} fani Deezer{r.albums?' · '+r.albums+' albume':''}</small></span></button>)}
        {!results.length&&<p className="muted">Niciun artist găsit pe Deezer pentru „{query.trim()}”. Îl poți adăuga fără date, cu atracția setată manual.</p>}
        {results.length>0&&<button type="button" className="link" onClick={()=>{setResults(null);setTyping(false)}}>Folosește „{query.trim()}” fără date</button>}
      </div>}
      {error&&<p className="red">{error}</p>}
    </div>
    <ArtistFacts set={draft} busy={busy} onRefresh={draft.pop?()=>profile(draft.pop.name||draft.name,draft.pop.deezer?.id):null}/>
    {!draft.pop&&query.trim().length>1&&!results&&!busy&&<button type="button" className="link" onClick={()=>profile(query.trim())}><Search size={13}/> Caută datele pentru „{query.trim()}”</button>}
    {score==null||!draft.pop?.found?<div className="between"><label>Atracția artistului</label><div className="scale">{[1,2,3,4,5].map(i=><button type="button" aria-label={'Atracție '+i} className={(draft.score||3)>=i?'chosen':''} key={i} onClick={()=>setDraft(d=>({...d,score:i}))}>{i}</button>)}</div></div>:null}
    <label className="check"><input type="checkbox" checked={schedule} onChange={e=>setSchedule(e.target.checked)}/>Programează acum (zi, scenă și oră)</label>
    <div className="pair">
      <label className="field">Zi<select value={day} onChange={e=>setDay(e.target.value)}>{!schedule&&<option value="">Oricare zi</option>}{dayNames.map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label>
      {schedule&&<label className="field">Scenă<select value={s} onChange={e=>setS(e.target.value)}>{stages.map((name,i)=><option key={name+i} value={i}>{name}</option>)}</select></label>}
    </div>
    {schedule&&<div className="pair"><label className="field">Început<input type="time" value={from} onChange={e=>setFrom(e.target.value)} required/></label><label className="field">Sfârșit<input type="time" value={to} onChange={e=>setTo(e.target.value)} required/></label></div>}
    {!schedule&&<p className="muted">Artistul rămâne în lista „Neprogramați”. Îl poți trage pe grilă mai târziu.</p>}
    {crowd&&capacity>0&&<div className="summary"><p>Public estimat <b>{fmt(count)} / {fmt(capacity)}</b> · {crowd.headliner?'headlinerul zilei':'popularitate '+(score??'—')}</p><Bar val={count/capacity*100} c={count>capacity?colors[4]:colors[1]}/><p>{count>capacity?'Peste capacitatea zonei':'În limita configurată'} <b>{Math.round(count/capacity*100)}%</b></p></div>}
    {warning&&<p className="red">{warning}</p>}
    <div className="between wrap">
      {item?(sure?<div className="row"><span className="red">Ștergi definitiv?</span><Button type="button" variant="danger" onClick={()=>{setSets(all.filter(r=>r.id!==item.id));close();notify(item.name+' a fost scos din program')}}>Da, șterge</Button><Button type="button" onClick={()=>setSure(false)}>Nu</Button></div>
        :<Button type="button" icon={Trash2} onClick={()=>setSure(true)}>Șterge</Button>):<span/>}
      {can('simulare')&&item&&placed(item)&&!sure&&candidate?.start===item.start&&candidate.end===item.end&&candidate.day===item.day&&candidate.s===item.s&&score===planningScore(item)&&draft.name===item.name&&
       <Button type="button" onClick={()=>simulate(item.day,item.start,item.s)}>Vezi simularea</Button>}
      <Button variant="primary" icon={Check} disabled={busy==='profile'}>{item?'Salvează':'Adaugă în program'}</Button>
    </div>
  </form>
}

// Times typed in a form → [start, end] in festival minutes, with an end after midnight carried to the same night.
function span(from,to){
  const a=minutes(from),b=minutes(to)
  return [a,a!=null&&b!=null&&b<=a&&b<720?b+1440:b]
}
const presets=['Ceremonia de deschidere','Foc de artificii','Show de drone','Moment special','Concurs','Ceremonia de închidere']
// A special moment on a stage: a ceremony, fireworks, a drone show. No lookup: its pull is the manual attraction.
export function MomentForm({item}){
  const {setSets,shows:all,notify,close,stages,event,can,simDay}=useUI()
  const people=attendance(event),open=minutes(event.open)??960,end=minutes(event.close)??1740
  const [name,setName]=useState(item?.name||''),[note,setNote]=useState(item?.genre||''),[score,setScore]=useState(item?.score||3)
  const [day,setDay]=useState(String(item?.day??simDay)),[s,setS]=useState(String(item?.s??0))
  const [from,setFrom]=useState(item?.start!=null?clockText(item.start):'23:15'),[to,setTo]=useState(item?.end!=null?clockText(item.end):'23:30')
  const [warning,setWarning]=useState(''),[sure,setSure]=useState(false)
  const [a,b]=span(from,to)
  const draft={id:item?.id||uid(),kind:'event',name:name.trim(),genre:note.trim().slice(0,60),score,pop:null,source:item?.source||'manual',day:+day,s:+s,start:a,end:b}
  const valid=a!=null&&b!=null&&b>a
  const crowd=valid&&crowds([...all.filter(r=>r.id!==draft.id),draft],people).get(draft.id),capacity=capacities[+s]||0
  if(!can?.('editProgram'))return item?<div className="stack">
    <div className="row"><Avatar set={item} size={62}/><div><h2>{item.name}</h2><p>{placed(item)?dayNames[item.day]+' · '+stages[item.s]+' · '+clockText(item.start)+' – '+clockText(item.end):'Neprogramat'}</p></div></div>
    {item.genre&&<p>{item.genre}</p>}
    {placed(item)&&<p>Public estimat · {fmt(crowds(all,people).get(item.id)?.count??0)} din {fmt(capacities[item.s]||0)} locuri</p>}
  </div>:null
  function save(e){
    e.preventDefault()
    if(!draft.name)return setWarning('Scrie numele momentului.')
    if(!valid)return setWarning('Completează orele în formatul HH:MM, cu sfârșitul după început.')
    if(a<open||b>end)return setWarning('Alege un interval între '+clockText(open)+' și '+clockText(end)+'.')
    const other=clash(all,draft)
    if(other)return setWarning('Se suprapune cu '+other.name+' ('+clockText(other.start)+' – '+clockText(other.end)+') pe aceeași scenă.')
    setSets([...all.filter(r=>r.id!==draft.id),draft]);close()
    notify(item?'Moment actualizat':'Moment adăugat în program')
  }
  return <form className="stack" onSubmit={save}>
    <label className="field">Moment<input value={name} onChange={e=>{setName(e.target.value);setWarning('')}} list="moment-presets" placeholder="Foc de artificii" required maxLength={100} autoFocus={!item}/></label>
    <datalist id="moment-presets">{presets.map(p=><option key={p} value={p}/>)}</datalist>
    <label className="field">Detalii (opțional)<input value={note} onChange={e=>setNote(e.target.value)} maxLength={60} placeholder="600 de drone, pirotehnie, invitați"/></label>
    <div className="between"><label>Atracția momentului</label><div className="scale">{[1,2,3,4,5].map(i=><button type="button" aria-label={'Atracție '+i} className={score>=i?'chosen':''} key={i} onClick={()=>setScore(i)}>{i}</button>)}</div></div>
    <div className="pair">
      <label className="field">Zi<select value={day} onChange={e=>setDay(e.target.value)}>{dayNames.map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label>
      <label className="field">Scenă<select value={s} onChange={e=>setS(e.target.value)}>{stages.map((n,i)=><option key={n+i} value={i}>{n}</option>)}</select></label>
    </div>
    <div className="pair"><label className="field">Început<input type="time" value={from} onChange={e=>setFrom(e.target.value)} required/></label><label className="field">Sfârșit<input type="time" value={to} onChange={e=>setTo(e.target.value)} required/></label></div>
    {crowd&&capacity>0&&<div className="summary"><p>Public estimat <b>{fmt(crowd.count)} / {fmt(capacity)}</b> · atracție {score}</p><Bar val={crowd.count/capacity*100} c={crowd.count>capacity?colors[4]:colors[1]}/><p>{crowd.count>capacity?'Peste capacitatea zonei':'În limita configurată'} <b>{Math.round(crowd.count/capacity*100)}%</b></p></div>}
    {warning&&<p className="red">{warning}</p>}
    <div className="between wrap">
      {item?(sure?<div className="row"><span className="red">Ștergi momentul?</span><Button type="button" variant="danger" onClick={()=>{setSets(all.filter(r=>r.id!==item.id));close();notify(item.name+' a fost scos din program')}}>Da, șterge</Button><Button type="button" onClick={()=>setSure(false)}>Nu</Button></div>
        :<Button type="button" icon={Trash2} onClick={()=>setSure(true)}>Șterge</Button>):<span/>}
      <Button variant="primary" icon={Check}>{item?'Salvează':'Adaugă în program'}</Button>
    </div>
  </form>
}

export function ImportProgram(){
  const {setSets,shows:all,stages,notify,close,event,enrich}=useUI()
  const [result,setResult]=useState(null),[error,setError]=useState(''),[mode,setMode]=useState('replace'),[lookup,setLookup]=useState(true),[over,setOver]=useState(false)
  const input=useRef()
  async function read(file){
    if(!file)return
    setError('');setResult(null)
    if(file.size>1000000)return setError('Fișierul depășește 1 MB.')
    try{setResult({file:file.name,...readLineup(await file.text(),{days:dayNames,stages,open:minutes(event.open)??960,close:minutes(event.close)??1740})})}
    catch(e){setError(e.message)}
  }
  function apply(){
    let incoming=result.sets,moved=0
    if(mode==='add')incoming=incoming.map(set=>{const other=clash(all,set);if(other){moved++;return {...set,start:null,end:null}}return set})
    setSets(mode==='replace'?incoming:[...all,...incoming])
    close()
    notify(incoming.length+' artiști importați'+(moved?' · '+moved+' lăsați neprogramați din cauza suprapunerilor':''))
    if(lookup)enrich(incoming.filter(s=>!isEvent(s)).map(s=>({id:s.id,name:s.name})))
  }
  const ready=result?.sets.filter(placed).length??0
  return <>
    <input ref={input} hidden type="file" accept=".csv,text/csv,.txt" onChange={e=>{read(e.target.files[0]);e.target.value=''}}/>
    <button className={'filedrop'+(over?' over':'')} onClick={()=>input.current.click()} onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();setOver(false);read(e.dataTransfer.files[0])}}>
      <FileSpreadsheet size={35} color={colors[0]}/><strong>{result?result.file:'Alege sau trage fișierul CSV'}</strong><p>Coloane: artist (obligatoriu) · zi · scena · inceput · sfarsit · gen · tip (artist sau moment)</p>
    </button>
    <p className="muted">Ziua poate fi 1–3, numele zilei sau data. Orele sunt HH:MM; după miezul nopții scrie 01:30. Rândurile fără oră rămân neprogramate. <button className="link" onClick={()=>download('model-program.csv',template(stages))}>Descarcă modelul</button></p>
    {error&&<p className="red">{error}</p>}
    {result&&<>
      <div className="row wrap"><Tag c={colors[1]}>{result.sets.length} artiști</Tag><Tag>{ready} programați</Tag>{result.sets.length-ready>0&&<Tag c={colors[2]}>{result.sets.length-ready} neprogramați</Tag>}{result.problems.length>0&&<Tag c={colors[4]}>{result.problems.length} observații</Tag>}</div>
      {result.problems.length>0&&<ul className="problems">{result.problems.slice(0,8).map((p,i)=><li key={i}><b>Rândul {p.line}</b> · {p.text}</li>)}{result.problems.length>8&&<li>și încă {result.problems.length-8}</li>}</ul>}
      <div className="import-preview">{result.sets.slice(0,6).map(r=><div key={r.id} className="between"><strong>{r.name}</strong><span className="muted">{placed(r)?dayNames[r.day].split(',')[0]+' · '+stages[r.s]+' · '+clockText(r.start)+' – '+clockText(r.end):r.day!=null?dayNames[r.day].split(',')[0]+' · neprogramat':'neprogramat'}</span></div>)}{result.sets.length>6&&<p className="muted">… încă {result.sets.length-6}</p>}</div>
      <div className="stack sm">
        <label className="check"><input type="radio" name="mode" checked={mode==='replace'} onChange={()=>setMode('replace')}/>Înlocuiește programul actual ({all.length} artiști)</label>
        <label className="check"><input type="radio" name="mode" checked={mode==='add'} onChange={()=>setMode('add')}/>Adaugă la programul actual</label>
        <label className="check"><input type="checkbox" checked={lookup} onChange={e=>setLookup(e.target.checked)}/>Caută datele artiștilor pe Deezer și Last.fm</label>
      </div>
    </>}
    <div className="between"><Button onClick={close}>Renunță</Button><Button variant="primary" icon={Upload} disabled={!result?.sets.length} onClick={apply}>Importă {result?.sets.length||''}</Button></div>
  </>
}
