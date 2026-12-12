import {Stage,Wristband,Atlas as Map,Lineup as LineupSign,Wave,Scenarios as ScenariosSign,Broadcast as Radio,Camera as Video,Alert as Bell,Report,Pass,Message as MessageSquare,Crew as Users} from '../signs'
import React,{useEffect,useState,useRef} from 'react'
import {X,MapPin,Plus,Check,Send,CheckCircle2,Settings} from 'lucide-react'
import {UI,useUI,demoIssues,colors,demoLineup,fmt,time,now,liveDay,Button,IconButton,Tag,Wordmark,Photo,Bar,Select,Alerts} from './ui'
import {roles,allows,initials,readMembers,readId,saveId,Login,MemberForm} from './access'
import {Setup,Lineup,Scenarios,Reports,AlertPage,Cameras,Team,Field} from './pages'
import {Simulation,Live} from './terrain'
import {SourceWizard} from './preview'
import {ArtistForm,MomentForm,ImportProgram,lookupMany} from './program'
import {fromDemo,loadLineup,saveLineup,withProfile,isEvent} from './lineup'
import MapEditor from '../app'
import {restore} from '../geo'
import {stageNames,zoneNames,anchors} from './plan'
import {Dashboard,CameraDetail,Method} from './monitor'
import {STEP,snapshot,clock,capacities} from './monitoring'

const navigation=[
 ['Festival',['acasa','Panou general',Stage,Dashboard],['configurare','Configurare',Wristband,Setup],['teren','Teren GIS',Map,MapEditor],['program','Program artiști',LineupSign,Lineup]],
 ['Producție',['simulare','Simulare',Wave,Simulation],['scenarii','Scenarii',ScenariosSign,Scenarios],['live','Monitorizare live',Radio,Live],['camere','Camere',Video,Cameras],['alerte','Alerte',Bell,AlertPage]],
 ['Organizare',['raport','Rapoarte',Report,Reports],['echipa','Echipă',Pass,Team]]]
const pages=navigation.flatMap(g=>g.slice(1))
const current=()=>pages.find(p=>p[0]===globalThis.location?.hash?.slice(1))||pages[0]
// total: unique participants over the festival · day1–day3: participants on each day, used for the crowd estimates.
const defaultEvent={name:'NIBIRU',dates:'16 – 18 iulie 2027',place:'Costinești, România',total:'150000',day1:'69000',day2:'82000',day3:'74000',open:'16:00',close:'05:00'}
const narrow='(max-width: 960px)'
const sideKey='festival-twin:sidebar-closed'
const themeKey='festival-twin:theme'
function ThemeSwitch({dark,onToggle}){
 return <button className="theme-switch" role="switch" aria-checked={dark} onClick={onToggle}>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
   <circle cx="12" cy="12" r="9" stroke="currentColor" fill="none"/>
   <path d="M12 3a9 9 0 0 0 0 18Z"/>
  </svg>
  Mod întunecat<i aria-hidden="true"/>
 </button>
}
function EventTools(){
 const {open,active}=useUI()
 return <div className="event-tools">
  <button className="ask-twin" onClick={()=>open('chat')} aria-label="Asistent AI" title="Asistent AI">
   <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M1 10h3v6H1zM6 5h3v14H6zM11 2h3v20h-3zM16 8h3v9h-3zM21 6h2v7h-2z"/>
   </svg>
   <span>Asistent AI</span>
  </button>
  <button className="notice-button" aria-label="Ajutor" title="Ajutor" onClick={()=>open('help')}>
   <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.7 2.5c-1.6 1-1.7 1.4-1.7 2.8"/><circle cx="12" cy="17" r=".45" fill="currentColor"/>
   </svg>
  </button>
  <button className="notice-button" aria-label="Notificări" title="Notificări" onClick={()=>open('notifications')}><Bell size={20}/>{active.length>0&&<i/>}</button>
 </div>
}
function SideButton({expanded,toggle}){
 const label=expanded?'Închide meniul':'Deschide meniul'
 return <button className="side-trigger" aria-controls="festival-nav" title={label} aria-label={label} aria-expanded={expanded} onClick={toggle}>
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
   <path d={expanded?'M4 4V20 M14 6L8 12L14 18 M8 12H21':'M2 5H22 M2 12H17 M2 19H22'}/>
  </svg>
 </button>
}
function FestivalNav({page,expanded,toggle,compact,dark,toggleTheme}){
 const {event,active,open,go,user,can}=useUI()
 const node=useRef()
 useEffect(()=>{
   if(expanded&&compact)node.current.querySelector('button').focus()
 },[expanded,compact])
 return <>
  {expanded&&compact&&<button className="nav-scrim" tabIndex={-1} aria-label="Închide navigarea" onClick={toggle}/>}
  <aside className="festival-nav" id="festival-nav" ref={node} hidden={!expanded}>
   <div className="rail-brand">
    <button onClick={()=>open('event')} title="Schimbă evenimentul" aria-label={'Festival Twin · '+event.name}>
     <svg viewBox="0 0 32 32" width="25" height="25" aria-hidden="true" fill="currentColor">
      {[0,120,240].map(a=><path key={a} transform={'rotate('+a+' 16 16)'} d="M1 16A15 15 0 0 1 22 2.25C28 6 22 14 14 13Q4 12 1 20Q.6 18 1 16M5 10Q12 6 18 8Q22 9 22 6Q16 1 5 10" fillRule="evenodd"/>)}
     </svg>
     {event.name==='NIBIRU'?<Wordmark/>:<strong>Festival Twin</strong>}
    </button>
    <SideButton {...{expanded,toggle}}/>
   </div>
   <nav aria-label="Navigare principală">{navigation.filter(g=>g.slice(1).some(([id])=>can(id))).map(([heading,...items])=><section key={heading}>
    <h2>{heading}</h2>
    {items.filter(([id])=>can(id)).map(([id,text,Icon])=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined} onClick={e=>{
     if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
     e.preventDefault();go(id)
    }}><Icon size={20}/>{text}{id==='alerte'&&!!active.length&&<b>{active.length}</b>}</a>)}
   </section>)}</nav>
   <ThemeSwitch dark={dark} onToggle={toggleTheme}/>
   <button className="rail-profile" onClick={()=>open('profile')}><span>{initials(user.name)}</span><strong>{user.name}<small>{roles[user.role].name}</small></strong></button>
  </aside>
 </>
}
export function App({initialPage}={}){
 const [dark,setDark]=useState(()=>{try{return localStorage.getItem(themeKey)==='dark'}catch{return false}})
 function toggleTheme(){
   setDark(!dark)
   try{localStorage.setItem(themeKey,dark?'light':'dark')}catch{}
 }
 const [members,setMembers]=useState(readMembers),[userId,setUserId]=useState(readId)
 const user=members.find(m=>m.id===userId)
 const can=grant=>allows(user,grant)
 const [requested,setPage]=useState(()=>pages.find(p=>p[0]===initialPage)||current()),[mobile,setMobile]=useState(false)
 const [page,title,,Page]=can(requested[0])?requested:pages[0]
 const [plan,setPlan]=useState(restore)
 const [event,setEvent]=useState(()=>({...defaultEvent,name:plan.name})),[sets,setSets]=useState(()=>loadLineup(fromDemo(demoLineup))),[lookup,setLookup]=useState(null),[status,setStatus]=useState({}),[modal,setModal]=useState(null),[notice,setNotice]=useState(''),timer=useRef()
 const [config,setConfig]=useState({step:0,details:{}})
 const [compact,setCompact]=useState(()=>globalThis.matchMedia?.(narrow).matches??false)
 const [closed,setClosed]=useState(()=>{try{return localStorage.getItem(sideKey)==='true'}catch{return false}})
 const expanded=compact?mobile:!closed
 useEffect(()=>{
   const media=window.matchMedia(narrow)
   const resize=()=>{setCompact(media.matches);setMobile(false)}
   media.addEventListener('change',resize)
   return ()=>media.removeEventListener('change',resize)
 },[])
 const toggle=React.useCallback(()=>{
   if(compact){setMobile(v=>!v);return}
   setClosed(!closed)
   try{localStorage.setItem(sideKey,String(!closed))}catch{}
 },[compact,closed])
 const trigger=React.useMemo(()=>expanded?null:<SideButton expanded={false} toggle={toggle}/>,[expanded,toggle])
 const inMap=page==='teren'
 const [visitedMap,setVisitedMap]=useState(inMap)
 const stages=React.useMemo(()=>stageNames(plan),[plan])
 const savePlan=React.useCallback(next=>{
   if(next.name!==plan.name)setEvent(e=>({...e,name:next.name}))
   setPlan(next)
 },[plan.name])
 useEffect(()=>{if(inMap)setVisitedMap(true)},[inMap])
 // The lineup is saved in this browser, like the plan.
 useEffect(()=>{saveLineup(sets)},[sets])
 const enrich=React.useCallback(targets=>{
   if(!targets.length)return
   lookupMany(targets,{progress:setLookup,update:(id,profile)=>setSets(list=>list.map(s=>s.id===id?withProfile(s,profile):s))})
 },[])
 // Artists without data get their photo and popularity once per session, as soon as someone is signed in.
 // The lookup needs the local server; the offline page keeps initials and the manual attraction.
 const looked=useRef(false)
 useEffect(()=>{
   if(!userId||looked.current||location.protocol==='file:')return
   looked.current=true
   enrich(sets.filter(s=>!s.pop&&!isEvent(s)).map(s=>({id:s.id,name:s.name})))
 },[userId])
 const [scenario,setScenario]=useState(0),[zone,setZone]=useState(-1),[chat,setChat]=useState([])
 const slots=React.useMemo(()=>zoneNames(plan),[plan])
 const [start]=useState(Date.now),[elapsed,setElapsed]=useState(0)
 useEffect(()=>{
   if(inMap||!user)return
   const tick=()=>setElapsed(Math.floor((Date.now()-start)/(STEP*1000))*STEP)
   tick()
   const interval=setInterval(tick,STEP*1000)
   return ()=>clearInterval(interval)
 },[start,inMap,userId])
 const monitor=React.useMemo(()=>snapshot(elapsed,slots),[elapsed,slots])
 const issues=demoIssues(monitor)
 const active=issues.filter(f=>status[f.id]?.state!=='Rezolvată')
 function notify(value){clearTimeout(timer.current);setNotice(value);timer.current=setTimeout(()=>setNotice(''),3100)}
 function close(){setModal(null)}
 function open(type,data){
   const required=({newEvent:'configurare',member:'echipa',scenario:'scenarii',moment:'editProgram'})[type]||(type==='confirm'?data?.require:null)
     ||(type==='artist'&&!data?'editProgram':null)
     ||(type==='form'?(data?.wizard==='camera'?'editCameras':data?.wizard==='program'?'editProgram':data?.fields?'configurare':null):null)
   if(required&&!can(required))return
   setMobile(false);setModal({type,data})
 }
 function login(id){
   if(!members.some(m=>m.id===id))return
   saveId(id);setUserId(id);reset()
 }
 function logout(){
   saveId(null);setUserId(null);setVisitedMap(false);setChat([]);setZone(-1)
   clearTimeout(timer.current);setNotice('')
   history.replaceState(null,'',location.pathname+location.search)
   reset()
 }
 function reset(){setPage(current());close();setMobile(false);window.scrollTo(0,0)}
 function go(id,z=-1){if(!can(id))return;setZone(typeof z==='number'?z:-1);if(location.hash==='#'+id)reset();else location.hash=id}
 useEffect(()=>{
   function key(e){if(e.key==='Escape'){close();setMobile(false)}}
   window.addEventListener('hashchange',reset);window.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',reset);window.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{
   document.title=(user?title:'Conectare demo')+' · Festival Twin'
   if(user&&requested[0]!==page){
     history.replaceState(null,'','#acasa')
     setPage(pages[0])
     notify('Secțiunea nu este disponibilă pentru acest rol.')
   }
 },[user,requested,page,title])
 useEffect(()=>{document.body.style.overflow=mobile||modal?'hidden':''; return ()=>document.body.style.overflow=''},[modal,mobile])
 const [variants,setVariants]=useState([]),[saved,setSaved]=useState([])
 function switchProfile(id){
   if(!members.some(m=>m.id===id))return
   logout()
   login(id)
 }
 const ui={user,can,logout,switchProfile,monitor,issues,event,setEvent,plan,stages,config,setConfig,go,notify,open,close,active,status,setStatus,shows:sets,setSets,lookup,setLookup,enrich,scenario,setScenario,zone,setZone,chat,setChat,members,setMembers,variants,setVariants,saved,setSaved}
 const mapActive=inMap&&!modal&&!mobile
 const liveMinute=now+Math.floor(monitor.at/60)
 const live=React.useMemo(()=>{
   const result={}
   anchors(plan).slice(0,3).forEach((f,i)=>{
     const set=f&&sets.find(r=>r.day===liveDay&&r.s===i&&r.start!=null&&r.start<=liveMinute&&r.end>liveMinute)
     if(set)result[f.properties.id]={name:set.name,when:time(set.start)+' – '+time(set.end),set}
   })
   return result
 },[plan,sets,liveMinute])
 // Monitoring updates do not need to re-render the GIS editor.
 const editor=React.useMemo(()=><MapEditor starting={plan} menu={trigger} onSave={savePlan} active={mapActive} live={live} onLive={set=>open('artist',set)}/>,[plan,savePlan,mapActive,trigger,live])
 if(!user)return <Login {...{members,login,dark}} theme={<ThemeSwitch dark={dark} onToggle={toggleTheme}/>}/>
 return <UI.Provider value={ui}><div className="festival" data-theme={dark?'dark':'light'}><div className={'shell'+(expanded&&!compact?' with-rail':'')}>
 <FestivalNav {...{page,expanded,toggle,compact,dark,toggleTheme}}/>
 {/* Keep the GIS session mounted across pages, including pending proposals and undo history. */}
 {can('teren')&&(visitedMap||inMap)&&<div className="gis" aria-hidden={!inMap} inert={inMap&&!modal&&!mobile?undefined:''}>
   {editor}
 </div>}
 {!inMap&&<div className="main" inert={mobile?'':undefined}>
 <div className="event-line">{trigger}
  <button className="event-name" title="Schimbă evenimentul" onClick={()=>open('event')}><span/>{expanded&&event.name==='NIBIRU'?event.place:event.name}</button>
  <span>{event.dates}</span>
  <time className="session-time">Demo · {clock(monitor.at)}</time>
  <EventTools/>
 </div>
 <main key={page}><Page/></main></div>}
 {modal&&<Overlay key={modal.type} {...modal}/>}
 {notice&&<div className="toast row" role="status"><CheckCircle2 size={18}/>{notice}</div>}
 </div></div></UI.Provider>
}
function Overlay({type,data}){
 const {go,open,close,active,event,setEvent,notify,monitor,user,can,logout,switchProfile,members}=useUI()
 const drawer=['chat','notifications','alert'].includes(type)
 const title=({chat:'Asistent AI',artist:isEvent(data)?'Moment special':data?.id!=null?'Detalii artist':'Adaugă artist',moment:'Adaugă moment special',confirm:data?.title,alert:'Detalii alertă',camera:'Previzualizare cameră',notifications:'Notificări',help:'Despre prototip',profile:'Profilul meu',event:'Evenimente',newEvent:'Eveniment nou',scenario:'Scenariu nou',member:data?'Editează profilul':'Adaugă un coleg',form:data?.title,method:'Cum estimăm publicul'})[type]
 const dialog=useRef()
 const [chosen,setChosen]=useState(user.id)
 useEffect(()=>{const prev=document.activeElement;dialog.current.focus();return()=>prev?.focus()},[])
 return <div className={'overlay '+(drawer?'drawer':'')} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div ref={dialog} className={'dialog '+type} role="dialog" tabIndex="-1" aria-modal="true" aria-label={title} onKeyDown={e=>{if(e.key!=='Tab')return; const nodes=dialog.current.querySelectorAll('button:not(:disabled),[href],input,select,textarea');const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&[first,dialog.current].includes(document.activeElement)){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}}>
 <div className="dialog-top between"><h3 className="row">{type==='chat'&&<MessageSquare color={colors[0]} size={20}/>}{title}</h3><IconButton icon={X} label="Închide" onClick={close}/></div>
 {type==='chat'?<Chat/>:<div className="dialog-body stack">
 {type==='notifications'&&<><p>Ziua 2 · 17 iulie, {clock(monitor.at)}</p><Alerts data={active} compact/><Button onClick={()=>go('alerte')}>Vezi toate alertele</Button></>}
 {type==='help'&&<><Tag c={colors[1]}>Festival Twin</Tag><p>{roles[user.role].description}</p>
  {can('teren')&&<p>În Teren GIS poți importa și edita planul. Asistentul GIS folosește OpenRouter prin serverul local.</p>}
  <p>Asistentul din panoul general afișează răspunsuri demonstrative. Profilurile sunt simulate, fără parole sau bază de date.</p>
  <p>Programul artiștilor se salvează în acest browser. Căutarea artiștilor folosește Deezer și, cu o cheie, Last.fm, prin serverul local. Pe grilă, concertele se mută prin tragere. Simulările și indicatorii sunt exemple.</p>
  {can('teren')&&<Button variant="primary" onClick={()=>go('teren')}>Deschide Teren GIS</Button>}</>}
 {type==='profile'&&<>
  <div className="row"><span className="demo-avatar">{initials(user.name)}</span><div><h3>{user.name}</h3><p>{roles[user.role].name} · {event.name}</p></div></div>
  <p>{roles[user.role].description}</p>
  {can('echipa')&&<Button icon={Users} onClick={()=>go('echipa')}>Gestionează echipa</Button>}
  {can('configurare')&&<Button icon={Settings} onClick={()=>go('configurare')}>Configurare eveniment</Button>}
  <label className="field">Profil demo<select className="role-picker" value={chosen} onChange={e=>setChosen(e.target.value)}>
   {members.map(m=><option key={m.id} value={m.id}>{m.name} · {roles[m.role].name}</option>)}
  </select></label>
  <Button variant="primary" disabled={chosen===user.id} onClick={()=>switchProfile(chosen)}>Schimbă profilul</Button>
  <button className="link" onClick={logout}>Deconectare</button>
 </>}
 {type==='member'&&<MemberForm member={data}/>}
 {type==='event'&&<><button className="choice" onClick={()=>go('acasa')}><span className="cover-tile"/><span className="grow"><strong>{event.name}</strong><p>{event.dates}</p></span><Check size={18} color={colors[1]}/></button>
 <h4>Ediții anterioare</h4><button className="choice" onClick={()=>open('form',{title:'NIBIRU 2026 · Arhivă',text:'Ediție demonstrativă · 3 zile · 126.400 de participanți · 41 de concerte.'})}><Photo i={14} size={38}/><span className="grow">NIBIRU 2026</span><Tag>Încheiat</Tag></button>
 {can('configurare')&&<Button icon={Plus} variant="primary" onClick={()=>open('newEvent')}>Eveniment nou</Button>}</>}
 {type==='newEvent'&&<form className="stack" onSubmit={e=>{e.preventDefault();setEvent({...event,...Object.fromEntries(new FormData(e.target))});go('configurare');notify('Schiță deschisă cu datele exemplu')}}>
 <Field label="Denumire" name="name" required maxLength={32}/><Field name="place" required label="Localitate"/><Field name="dates" label="Perioada" placeholder="16 – 18 iulie 2027" required/><p>Pornești de la modelul NIBIRU. Programul și datele demonstrative se păstrează.</p><Button variant="primary">Deschide schița</Button></form>}
 {type==='form'&&data?.wizard==='camera'&&<SourceWizard/>}
 {type==='form'&&data?.wizard==='program'&&<ImportProgram/>}
 {type==='artist'&&(isEvent(data)?<MomentForm item={data}/>:<ArtistForm item={data}/>)}
 {type==='moment'&&<MomentForm/>}
 {type==='confirm'&&<><p>{data.text}</p><div className="between"><Button onClick={close}>Renunță</Button><Button variant="danger" onClick={()=>{data.action();close()}}>{data.label}</Button></div></>}
 {type==='alert'&&<Detail id={data}/>}
 {type==='camera'&&<CameraDetail {...data}/>}
 {type==='method'&&<Method/>}
 {type==='form'&&!data?.wizard&&<><p>{data.text}</p>{data.fields?<form className="stack" onSubmit={e=>{e.preventDefault();data.save?.(Object.fromEntries(new FormData(e.target)));close();notify(data.done||'Previzualizare actualizată')}}>{data.fields.map(([label,value],i)=><Field key={label} name={String(i)} required label={label} defaultValue={value}/>)}<Button variant="primary">{data.submit||'Salvează în demo'}</Button></form>:<Button onClick={close}>Închide</Button>}</>}
 {type==='scenario'&&<form className="stack" onSubmit={e=>{e.preventDefault();data.add(e.target.test.value);close()}}><Field label="Ce vrei să testezi?" required name="test" defaultValue="Headlinerul întârzie 45 de minute"/><p>Previzualizarea folosește comparația demonstrativă a programului.</p><Button icon={MessageSquare} variant="primary">Previzualizează</Button></form>}
 </div>}</div></div>
}
function Detail({id}){
 const {go,status,setStatus,close,notify,issues,open,can}=useUI()
 const a=issues.find(item=>item.id===id),teams=['Coordonare teren','Echipă acces','Echipă tehnică','Dispecerat']
 const [team,setTeam]=useState(teams.indexOf(status[id]?.team||a?.team))
 if(!a)return <p>Alerta nu mai este activă.</p>
 function update(state){setStatus({...status,[id]:{state,team:teams[team]}});close();notify('Alertă actualizată în demo')}
 return <><div className="between"><Tag c={a.color}>{status[id]?.state||a.level}</Tag><p>17 iul. · {a.when}</p></div>
 <h2>{a.title}</h2><strong className="row"><MapPin size={16}/>{a.site}</strong><p>{a.desc}</p>
 <button className="camera-view" onClick={()=>open('camera',{zone:a.zone})}><Photo i={[11,10,13][id]}/><span className="live">Imagine demo</span></button>
 <Button icon={Map} onClick={()=>go('live',a.zone)}>Localizează pe hartă</Button>
 {can('editAlerts')?<><label>Responsabil</label><Select label="Echipă" options={teams} value={team} onChange={v=>setTeam(+v)}/>
 <Button variant="primary" onClick={()=>update('În lucru')}>Atribuie echipei</Button>
 <Button icon={Check} onClick={()=>update('Rezolvată')}>Marchează ca rezolvată</Button></>:<p>Responsabil · {status[id]?.team||a.team}</p>}</>
}
function Chat(){
 const {go,chat,setChat,event,active,monitor,can}=useUI(),[q,setQ]=useState(''),end=useRef()
 useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[chat])
 function ask(value){
 if(!value.trim())return
 const missing=monitor.zones.filter(z=>z.n===null).map(z=>z.name)
 const answer=/camer|video|dron|semnal/i.test(value)?
 [monitor.online+' din '+monitor.sources.length+' surse transmit cadre simulate.'+(missing.length?' Fără acoperire în prezent la '+missing.join(', ')+'.':''),'camere','Vezi sursele']:
 /public|oameni|persoane/i.test(value)?
 [monitor.total==null?'Nu sunt suficiente date.':'La '+clock(monitor.at)+' estimăm aproximativ '+fmt(monitor.total)+' de persoane în '+monitor.covered.length+' din '+monitor.zones.length+' zone. Combinăm cadrele care surprind același sector.','raport','Vezi evoluția']:
 /optim|scenari|schimb|decal|întârz/i.test(value)?['În scenariul cu program decalat, ocuparea estimată a Scenei 01 scade de la 112% la 92%.','scenarii','Compară planurile']:
 [active.map(a=>a.title+' · '+a.site).join('. ')||'Nu sunt alerte active.','alerte','Deschide alertele']
 setChat([...chat,{q:value,answer}]);setQ('')
 }
 return <><div className="conversation stack"><Tag>Răspunsuri demo</Tag><h2>Cu ce te pot ajuta?</h2><p>Am la îndemână programul, alertele și scenariile pentru {event.name}.</p>
 {['Care sunt principalele probleme?','Cât public este acum?','Ce camere au pierdut semnalul?'].map(t=><button key={t} className="choice" onClick={()=>ask(t)}>{t}</button>)}
 {chat.map(({q,answer},i)=><React.Fragment key={i}><div className="bubble">{q}</div><div className="row"><MessageSquare size={16} color={colors[0]}/>Festival Twin</div><p>{answer[0]}</p>{can(answer[1])&&<Button onClick={()=>go(answer[1])}>{answer[2]}</Button>}</React.Fragment>)}<div ref={end}/></div>
 <form className="chat-input row" onSubmit={e=>{e.preventDefault();ask(q)}}><input placeholder="Întreabă despre festival…" aria-label="Mesaj" value={q} onChange={e=>setQ(e.target.value)}/><IconButton label="Trimite" icon={Send} disabled={!q.trim()}/></form></>
}
