import React,{useEffect,useMemo,useRef,useState} from 'react'
import {AlertTriangle,ArrowUpRight,Check,CheckCircle2,ChevronDown,ChevronRight,Clock,LocateFixed,MapPin,Map as MapIcon,Radio,Settings,Users,Video,X} from 'lucide-react'
import {TEAMS} from './actions'
import {useUI,alertTime,colors,recoveryNote} from './ui'
import {projectPlan} from './plan'
import {alertPosition,mapReadings} from './live-map'
import {IncidentMap} from './alert-map'
import {AlertFrame,displayDate,useIncidentStatus} from './alert-frame'
import {isPersonAlert} from './alert-capture'

const states=['Active','În lucru','Rezolvate','Toate']
const owner=(a,status)=>status[a.id]?.team||a.team
const resolved=s=>s?.state==='Rezolvată'
const headline=a=>a.recovery?.title??a.title
const tone=(a,state)=>resolved(state)||a.recovery?colors[3]:a.color

function TeamNotice({received}){
 const {teamLocations,go}=useUI()
 const {team,id}=received
 return <div className="team-notice" role="status">
  <Radio size={20}/><span><b>Localizare primită · {team} · {received.when}{received.exercise&&' · Exercițiu'}</b>{received.label} · {received.place}</span>
  <button onClick={()=>go('live',received.zone,false,received)}><LocateFixed size={17}/>Localizează</button>
  <button aria-label="Închide localizarea" onClick={()=>teamLocations.dismiss(id)}><X size={16}/></button>
 </div>
}

function useAlertMap(){
 const {plan,liveGeometry,liveLayout,monitor,go,teamLocations,can,status}=useUI()
 const projection=useMemo(()=>projectPlan(plan),[plan])
 const {zones,rail}=useMemo(()=>mapReadings(monitor,liveLayout,liveGeometry,projection),[monitor,liveLayout,liveGeometry,projection])
 function location(a,team=owner(a,status)){
  const pos=alertPosition(a,zones,rail,projection)
  const zone=pos&&zones.some(z=>z.index===a.zone)?a.zone:-1
  return {id:a.id,pos,zone,exercise:!!a.exercise,when:a.when,label:headline(a),place:a.site,level:a.level,team,clear:resolved(status[a.id]),recovery:!!a.recovery}
 }
 function locate(a){
  const pin=location(a)
  if(can('editAlerts')&&status[a.id]?.state==='În lucru')teamLocations.share(pin)
  go('live',pin.zone,false,pin)
 }
 return {projection,location,locate}
}

function TeamSelect({value,change,filter=false}){
 return <label className="dispatch-team">
  <Users size={17}/>
  <select value={value} onChange={e=>change(e.target.value)} aria-label={filter?'Filtrează după echipă':'Echipă responsabilă'}>
   {filter&&<option value="">Toate echipele</option>}
   {TEAMS.map(t=><option key={t}>{t}</option>)}
  </select><ChevronDown size={16}/>
 </label>
}

function Dispatch({item,map}){
 const {can,status,setStatus,notify,teamLocations}=useUI()
 const {id}=item,current=status[id],assigned=current?.state==='În lucru',closed=resolved(current)
 const responsible=owner(item,status)
 const [team,pick]=useState(responsible)
 const changed=responsible!==team
 function update(state){
  if(closed||!can('editAlerts'))return
  const next=state==='Rezolvată'?responsible:team
  setStatus(prev=>resolved(prev[id])?prev:{...prev,[id]:{state,team:next}})
  if(state==='În lucru')teamLocations.share(map.location(item,next))
  notify(state==='Rezolvată'?'Alertă rezolvată · '+item.site:'Alertă atribuită · '+next)
 }
 return <div className="dispatch">
  <div className="dispatch-owner">
   <small>{closed||assigned?'Echipă responsabilă':'Echipă recomandată'}</small>
   {!closed&&can('editAlerts')?<TeamSelect value={team} change={pick}/>:<strong><Users size={17}/>{responsible}</strong>}
  </div>
  {!closed&&can('editAlerts')&&<>
   {(!assigned||changed)&&<button className="dispatch-assign" onClick={()=>update('În lucru')}>
    <Users size={16}/>{assigned?'Reatribuie':'Atribuie echipei'}
   </button>}
   {assigned&&!changed&&<span className="dispatch-progress"><Check size={16}/>În lucru</span>}
   <button className="dispatch-resolve" disabled={changed} onClick={()=>update('Rezolvată')}>
    <CheckCircle2 size={17}/>Marchează ca rezolvată
   </button>
  </>}
  {closed&&<strong className="dispatch-done"><CheckCircle2 size={18}/>{current.automaticAt!=null?'Rezolvată automat':'Rezolvată'}</strong>}
 </div>
}

function Incident({item:a,map}){
 const {status}=useUI()
 const [camera,viewCamera]=useState(false)
 const state=status[a.id],closed=resolved(state),pin=map.location(a)
 const gis=<IncidentMap pos={pin.pos} level={a.level} site={a.site} projection={map.projection} clear={closed||!!a.recovery} onLocate={()=>map.locate(a)}/>
 const person=isPersonAlert(a)
 const picture=useIncidentStatus(person?null:a.id)
 const Icon=closed||a.recovery?CheckCircle2:a.icon??AlertTriangle
 return <article className="incident" style={{'--tone':tone(a,state)}} aria-label={'Alertă · '+a.title}>
  <div className="incident-main">
   <div className="incident-copy">
    <div className="incident-meta">
     <span className="incident-level"><Icon size={16}/>{closed?'Rezolvată':a.recovery?'În revenire':a.level}</span>
     {!closed&&!a.recovery&&<span>{state?.state||'Nouă'}</span>}
     <time><Clock size={14}/>{a.capture&&displayDate(a.capture.incident.date)+' · '}{a.when}{a.exercise&&' · Exercițiu'}</time>
    </div>
    <h3>{headline(a)}</h3>
    <strong className="incident-site"><MapPin size={17}/>{a.site}</strong>
    {a.recovery?<p className="incident-note">{recoveryNote(a,state)}</p>:<>
     <p>{a.desc}</p>
     {a.quietSince!=null&&<p className="incident-note">{!closed&&a.review&&'De verificat · '}Ultima detecție la {a.lastWhen}</p>}
    </>}
    {(a.capture||person)&&<button className="incident-media" aria-pressed={camera} onClick={()=>viewCamera(!camera)}>
     {camera?<><MapIcon size={16}/>Înapoi la hartă</>:<><Video size={16}/>{person||a.capture.mode==='thermal'?'Vezi termoviziunea':'Vezi cadrul alertei'}{picture?.loading?' · În pregătire':picture?.image?' · Simulare AI':''}</>}<ChevronRight size={15}/>
    </button>}
   </div>
   {camera?<AlertFrame item={a} onLocate={()=>map.locate(a)} fallback={gis}/>:gis}
  </div>
  <Dispatch key={owner(a,status)} item={a} map={map}/>
 </article>
}

// Notifications, map markers and camera detections use the same centered
// incident view and actions as the alerts page.
export function AlertDetail({id}){
 const {issues}=useUI(),map=useAlertMap()
 const a=issues.find(i=>i.id===id)
 return a?<Incident key={id} item={a} map={map}/>:<p>Alerta nu mai este disponibilă.</p>
}

function EmptyAlerts({projection,filtered,reset}){
 const {monitor,go,hazard}=useUI()
 const {online,sources,covered,zones}=monitor
 return <div className="incident incident-empty">
  <div className="incident-main">
   <div className="incident-copy">
    <span className="incident-level"><CheckCircle2 size={17}/>{filtered?'Filtru activ':hazard.on?'Exercițiu în curs':'Monitorizare'}</span>
    <h3>{filtered?'Nicio alertă pentru selecția ta':'Nicio alertă activă'}</h3>
    <p>{online} din {sources.length} surse online · {covered.length} din {zones.length} zone acoperite</p>
    {filtered?<button className="incident-media" onClick={reset}>Vezi toate alertele<ChevronRight size={16}/></button>:
     <button className="incident-media" onClick={()=>go('live')}>Monitorizare live<ArrowUpRight size={16}/></button>}
   </div>
   <IncidentMap projection={projection} site="Tot festivalul"/>
  </div>
 </div>
}

export function AlertPage(){
 const {status,open,monitor,issues,can,teamLocations}=useUI()
 const {view:{filter,team,selection},setView,received}=teamLocations
 const change=patch=>setView(prev=>({...prev,selection:null,...patch}))
 const notices=filter===2?[]:received.filter(p=>!team||p.team===team)
 const map=useAlertMap(),focus=useRef(null)
 const relevant=team?issues.filter(a=>owner(a,status)===team):issues
 const groups=[relevant.filter(a=>!resolved(status[a.id])),relevant.filter(a=>status[a.id]?.state==='În lucru'),relevant.filter(a=>resolved(status[a.id])),relevant]
 const list=groups[filter]
 const current=list.find(a=>a.id===selection)??list.find(a=>a.level==='Critică'&&!a.recovery&&!resolved(status[a.id]))??list[0]
 // A new signal should not replace a card the operator is working on.
 useEffect(()=>{
  if(selection!==(current?.id??null)){
   setView(prev=>prev.selection===selection?{...prev,selection:current?.id??null}:prev)
  }
 },[current?.id,selection,setView])
 const {minute,demo,paused,ended}=monitor.live
 function pick(id){
  change({selection:id})
  focus.current?.focus({preventScroll:true})
  focus.current?.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 return <div className="alert-center">
  <div className="incident-heading">
   <h2>Centrul de alerte</h2>
   <span><i/>{alertTime(minute)} · {demo?'Exercițiu':ended?'Încheiat':paused?'În pauză':'Simulat'}</span>
   {can('editCameras')&&globalThis.location?.protocol!=='file:'&&<span>Unele alerte generează imagini AI și consumă credit</span>}
   {can('configurare')&&<button aria-label="Preferințe alerte" title="Preferințe alerte" onClick={()=>open('editSetup',{title:'Limite și alerte',step:6})}><Settings size={19}/></button>}
  </div>
  <div className="incident-toolbar">
   <div role="group" aria-label="Stare alertă" className="incident-tabs">{states.map((label,i)=>
    <button key={i} aria-pressed={filter===i} onClick={()=>change({filter:i})}>{label} <b>{groups[i].length}</b></button>
   )}</div>
   <TeamSelect value={team} change={team=>change({team})} filter/>
  </div>
  {notices.map(received=><TeamNotice key={received.id} received={received}/>)}
  <section className="incident-focus" tabIndex={-1} ref={focus} aria-label="Alerta selectată">
   {current?<Incident key={current.id} item={current} map={map}/>:!notices.length&&<EmptyAlerts projection={map.projection} filtered={!!team||filter!==0} reset={()=>change({team:'',filter:3})}/>}
  </section>
  {list.length>0&&<section className="incident-journal">
   <h3>Jurnal de alerte <span>{list.length}</span></h3>
   {list.map(a=>{
    const state=status[a.id],done=resolved(state),Icon=done||a.recovery?CheckCircle2:a.icon??AlertTriangle
    return <div className="incident-entry" key={a.id} data-current={current.id===a.id} style={{'--tone':tone(a,state)}}>
     <button className="incident-pick" aria-pressed={current.id===a.id} onClick={()=>pick(a.id)}>
      <span className="incident-icon"><Icon size={19}/></span>
      <span className="entry-name"><strong>{headline(a)}</strong><small>{a.site}{a.exercise&&' · Exercițiu'}</small></span>
      <span className="entry-owner"><Users size={15}/>{owner(a,status)}</span>
      <span className="entry-state">{done?'Rezolvată':a.recovery?'În revenire':a.review?'De verificat':state?.state||a.level}</span>
      <time>{a.when}</time>
     </button>
     <button className="entry-locate" aria-label={'Localizează · '+headline(a)+' · '+a.site} title="Localizează pe hartă" onClick={()=>map.locate(a)}><LocateFixed size={18}/></button>
    </div>
   })}
  </section>}
 </div>
}
