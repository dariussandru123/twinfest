import {Alert as Bell,Message as MessageSquare,Crew as Users} from '../signs'
import React,{useEffect,useMemo,useState,useRef} from 'react'
import {X,Plus,Check,Siren,CheckCircle2,Settings,Loader2} from 'lucide-react'
import {LayoutDashboard,Map as MapIcon,CalendarDays,SlidersHorizontal,Route,Radio,Video,BellRing,Layers,Users2,ChevronDown,ChevronsUpDown,PanelLeftClose,MessagesSquare} from 'lucide-react'
import {UI,useUI,colors,demoLineup,time,now,liveDay,Button,IconButton,Tag,Photo,Alerts} from './ui'
import {FestivalLogo} from '../FestivalLogo'
import {roles,allows,initials,readMembers,readId,saveId,Login,ServerLogin,MemberForm} from './access'
import {Setup,SetupForm,Lineup,Cameras,Team,Field} from './pages'
import {ParallelSimulations} from './analytics'
import {Dashboard} from './dashboard'
import {CommsPage,SendAlertForm,levelColor} from './comms-page'
import {start as startComms,logout as signOut,onMessage,onAlert,saveAccount,removeAccount,nameOf} from '../comms/client'
import {useComms,CallLayer,unreadTotal} from '../comms/ui'
import {Live} from './terrain'
import {Simulation} from './simulation'
import {useBackground} from '../map-background'
import {loadTrains} from './trains.js'
import {loadWeather} from './conditions'
import {readConfiguration,saveConfiguration} from './configuration'
import {SourceWizard} from './preview'
import {ArtistForm,ArtistProfile,MomentForm,ImportProgram,lookupMany} from './program'
import {dailyHeadliners,fromDemo,loadLineup,saveLineup,withProfile,isEvent} from './lineup'
import MapEditor from '../app'
import {restore,key as planKey} from '../geo'
import {Chat} from './assistant'
import {AlertPage,AlertDetail} from './alerts'
import {useAlertLog} from './use-alert-log'
import {createIncidentImages} from './incident-images'
import {useTeamLocations} from './use-team-locations'
import {stageNames,zoneNames,anchors} from './plan'
import {CameraDetail,Method} from './monitor'
import {clock,capacities} from './monitoring'
import {useLiveFeed} from './use-live-feed'
import {useLiveImages} from './live-panels'
import {createStudio} from './frame-stream'
import {cameraCache} from './camera-cache'
import {photoSnapshot} from './photo-analysis'
import {ActiveSimulations} from './camera-view'
import {afterPagePaint} from './page-change'

const navigation=[
 {label:'Festival',items:[['acasa','Panou general',LayoutDashboard,Dashboard],['teren','Teren GIS',MapIcon,MapEditor],['program','Program artiști',CalendarDays,Lineup]]},
 {label:'Simulare',mode:'simulare',items:[['configurare','Configurare',SlidersHorizontal,Setup],['simulare','Harta simulării',Route,Simulation],['laborator','Simulări paralele',Layers,ParallelSimulations]]},
 {label:'Timp real',mode:'live',items:[['live','Monitorizare live',Radio,Live],['camere','Camere',Video,Cameras],['alerte','Alerte',BellRing,AlertPage],['comunicare','Comunicare',MessagesSquare,CommsPage]]},
 {label:'Organizare',items:[['echipa','Echipă',Users2,Team]]}
]
const pages=navigation.flatMap(g=>g.items)
const hashPage=()=>globalThis.location?.hash?.slice(1)
const current=(id=hashPage())=>pages.find(p=>p[0]===(id==='scenarii'?'simulare':id==='raport'?'laborator':id))||pages[0]
const modeKey='festival-twin:mode'
function rememberedMode(){
 try{return sessionStorage.getItem(modeKey)==='simulare'?'simulare':'live'}catch{return 'live'}
}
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
function EventTools({hazard}){
 const {open,active,can}=useUI()
 return <div className="event-tools">
  {hazard&&<button className={'hazard-button'+(hazard.on?' on':'')} onClick={hazard.toggle} aria-label={hazard.on?'Oprește hazardul':'Pornește hazardul'} title={hazard.on?'Oprește incidentele simulate':'Pornește incidentele simulate pentru monitorizarea live'}>
   <Siren size={17} aria-hidden="true"/><span>{hazard.on?'Oprește hazardul':'Pornește hazardul'}</span>
   {hazard.on&&<b className="hazard-count" aria-label={hazard.running+' activ'+(hazard.running===1?'':'e')+', '+hazard.pending+' urmează'}>{hazard.running+hazard.pending}</b>}
  </button>}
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
  {can('alerte')&&<button className="notice-button" aria-label={'Notificări · '+active.length+' alerte active'} title="Notificări" onClick={()=>open('notifications')}><Bell size={20}/>{active.length>0&&<b className="notice-count">{active.length}</b>}</button>}
 </div>
}
function SideButton({expanded,toggle}){
 const label=expanded?'Închide meniul':'Deschide meniul'
 return <button className="side-trigger" aria-controls="festival-nav" title={label} aria-label={label} aria-expanded={expanded} onClick={toggle}>
  {expanded?<PanelLeftClose size={19} aria-hidden="true"/>:<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
   <path d="M2 5H22 M2 12H17 M2 19H22"/>
  </svg>}
 </button>
}
function ModeSwitch(){
 const {can,mode,go}=useUI()
 if(!can('simulare')||!can('live'))return null
 return <div className="work-modes" role="group" aria-label="Mod de lucru">
   <button aria-pressed={mode==='simulare'} onClick={()=>go('simulare',-1,true)}>Simulare</button>
   <button aria-pressed={mode==='live'} onClick={()=>go('live')}>Timp real</button>
 </div>
}
function NavSection({group,page}){
 const {active,go,can,loadingPage,unread}=useUI()
 const {label,mode}=group
 const items=group.items.filter(([id])=>can(id))
 const current=items.some(([id])=>id===page)
 const [folded,setFolded]=useState(false)
 // Links from the map, notifications or history should reveal their destination.
 useEffect(()=>{if(current)setFolded(false)},[page,current])
 if(!items.length)return null
 const badge=active.length>0&&<b className="alert-count" aria-label={active.length+' alerte active'}>{active.length}</b>
 return <section aria-label={label} data-mode={mode} data-current={current||undefined}>
   {mode&&<h2><button aria-expanded={!folded} aria-controls={'nav-'+mode} onClick={()=>setFolded(!folded)}>
    {label}{mode==='live'&&folded&&badge}<ChevronDown size={15} aria-hidden="true"/>
   </button></h2>}
   <div id={mode?'nav-'+mode:undefined} hidden={folded}>
    {items.map(([id,text,Icon])=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined} aria-busy={loadingPage===id||undefined} onClick={e=>{
     if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
     e.preventDefault();go(id,-1,id==='simulare')
    }}><Icon size={18} aria-hidden="true"/>{text}{id==='alerte'&&badge}{id==='comunicare'&&unread>0&&<b className="alert-count" aria-label={unread+' mesaje necitite'}>{unread}</b>}</a>)}
   </div>
 </section>
}
function FestivalNav({page,expanded,toggle,compact,dark,toggleTheme}){
 const {event,open,user}=useUI()
 const node=useRef()
 useEffect(()=>{
   if(expanded&&compact)node.current.querySelector('button').focus()
 },[expanded,compact])
 return <>
  {expanded&&compact&&<button className="nav-scrim" tabIndex={-1} aria-label="Închide navigarea" onClick={toggle}/>}
  <aside className="festival-nav" id="festival-nav" ref={node} hidden={!expanded}>
   <div className="rail-brand">
    <button onClick={()=>open('event')} title="Schimbă evenimentul" aria-label={'FestivalTwin · '+event.name}>
     <FestivalLogo/>
    </button>
    <SideButton {...{expanded,toggle}}/>
   </div>
   <nav aria-label="Navigare principală">{navigation.map(group=><NavSection key={group.label} group={group} page={page}/>)}</nav>
   <ThemeSwitch dark={dark} onToggle={toggleTheme}/>
   <button className="rail-profile" onClick={()=>open('profile')}><span>{initials(user.name)}</span><strong>{user.name}<small>{roles[user.role].name}</small></strong><ChevronsUpDown size={16} aria-hidden="true"/></button>
  </aside>
 </>
}
export function App({initialPage}={}){
 const [dark,setDark]=useState(()=>{try{return localStorage.getItem(themeKey)==='dark'}catch{return false}})
 function toggleTheme(){
   setDark(!dark)
   try{localStorage.setItem(themeKey,dark?'light':'dark')}catch{}
 }
 // With the local server running, accounts are real (comms.mjs); offline, the demo profiles stay in this tab.
 const comms=useComms()
 useEffect(()=>{startComms('control')},[])
 const online=comms.phase!=='demo'
 const [demoMembers,setDemoMembers]=useState(readMembers),[demoId,setUserId]=useState(readId)
 const members=online?comms.users:demoMembers
 const userId=online?comms.me?.id??null:demoId
 const user=online?comms.me&&(members.find(m=>m.id===userId)||comms.me):members.find(m=>m.id===userId)
 const can=grant=>allows(user,grant,online)
 // The AI assistant proposes team changes as a new list; online, they become account changes on the server.
 const setMembers=React.useCallback(next=>{
   if(!online)return setDemoMembers(next)
   const list=typeof next==='function'?next(comms.users):next
   const jobs=[...comms.users.filter(u=>!list.some(m=>m.id===u.id)).map(u=>removeAccount(u.id)),
     ...list.filter(m=>!comms.users.some(u=>u.id===m.id)).map(m=>saveAccount({name:m.name,role:m.role,team:m.role==='analyst'?null:m.team||'Coordonare teren',
       username:m.name.normalize('NFD').replace(/[^\w\s]/g,'').trim().toLowerCase().replace(/\s+/g,'.').slice(0,32),password:comms.server?.demoPassword||'festival'})),
     ...list.filter(m=>{const u=comms.users.find(u=>u.id===m.id);return u&&(u.role!==m.role||u.name!==m.name)}).map(m=>saveAccount({name:m.name,role:m.role},m.id))]
   Promise.allSettled(jobs).then(results=>{const failed=results.find(r=>r.status==='rejected');if(failed)notify(failed.reason.message)})
 },[online,comms.users])
 const [requested,setPage]=useState(()=>current(initialPage)),[mobile,setMobile]=useState(false)
 // A role lands on its first allowed page (operators start on live monitoring).
 const [page,title,,Page]=can(requested[0])?requested:pages.find(([id])=>can(id))??pages[0]
 const [background,chooseBackground]=useBackground()
 const [mapRequest,setMapRequest]=useState(null)
 const preparingMap=!!mapRequest&&!mapRequest.failed
 const [pendingPage,setPendingPage]=useState(null)
 const loadingPage=preparingMap?'simulare':pendingPage
 const deferred=useRef(null)
 useEffect(()=>()=>deferred.current?.(),[])
 function cancelPage(){
   deferred.current?.()
   deferred.current=null
   setPendingPage(null)
 }
 function changePage(id,show){
   cancelPage()
   if(id===page||!user){show();return}
   close();setMobile(false);setMapRequest(null)
   setPendingPage(id)
   deferred.current=afterPagePaint(()=>{
     deferred.current=null
     setPendingPage(null)
     show()
   })
 }
 useEffect(()=>{
   if(!preparingMap)return
   const timeout=setTimeout(()=>setMapRequest(req=>req===mapRequest?{...req,failed:true}:req),20000)
   return ()=>clearTimeout(timeout)
 },[mapRequest,preparingMap])
 const [lastMode,setLastMode]=useState(rememberedMode)
 const pageMode=navigation.find(group=>group.items.some(([id])=>id===page))?.mode
 const mode=can('simulare')&&can('live')?(pageMode||lastMode):can('live')?'live':'simulare'
 useEffect(()=>{
   if(!user||!pageMode||!can('simulare'))return
   setLastMode(pageMode)
   try{sessionStorage.setItem(modeKey,pageMode)}catch{}
 },[pageMode,user])
 const [plan,setPlan]=useState(restore)
 const [initialConfig]=useState(()=>readConfiguration(plan.name))
 const [event,setEvent]=useState(initialConfig.event),[sets,setSets]=useState(()=>loadLineup(fromDemo(demoLineup))),[lookup,setLookup]=useState(null),[modal,setModal]=useState(null),[notice,setNotice]=useState(''),timer=useRef()
 const [config,setConfig]=useState({step:0,details:initialConfig.details,confirmed:initialConfig.confirmed})
 useEffect(()=>saveConfiguration(plan.name,event,config.details,config.confirmed),[plan.name,event,config.details,config.confirmed])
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
 // A plan changed outside the GIS editor (the AI assistant): save it like the editor does and remount the editor on it.
 const [mapVersion,setMapVersion]=useState(0)
 const applyPlan=React.useCallback(next=>{
   try{localStorage.setItem(planKey,JSON.stringify(next))}catch{}
   savePlan(next);setMapVersion(v=>v+1)
 },[savePlan])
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
   // Fetch the three poster portraits in the first batch, without extra lookups.
   const featured=new Set(dailyHeadliners(sets))
   const pending=sets.filter(s=>!s.pop&&!isEvent(s))
   pending.sort((a,b)=>Number(featured.has(b))-Number(featured.has(a)))
   enrich(pending.map(s=>({id:s.id,name:s.name})))
 },[userId])
 const [scenario,setScenario]=useState(0),[zone,setZone]=useState(-1),[chat,setChat]=useState([])
 const [compareOpen,setCompareOpen]=useState(()=>(initialPage??hashPage())==='scenarii')

 function compare(){
   if(!can('simulare'))return
   setCompareOpen(true)
   if(page==='simulare')close()
   else go('simulare',-1,true)
 }
 const [simDay,setSimDay]=useState(0),[simMinute,setSimMinute]=useState(null)
 const [trains,setTrains]=useState(loadTrains),[forecasts,setForecasts]=useState(loadWeather)
 function simulate(day,minute,index=-1){
   setSimDay(day)
   setSimMinute(minute)
   go('simulare',index,true)
 }
 const slots=React.useMemo(()=>zoneNames(plan),[plan])
 const [start]=useState(Date.now)
 const [pin,setPin]=useState(null)
 const [liveLayer,setLiveLayer]=useState('alerts')
 const enabled=!!user&&(pageMode==='live'||['camera','notifications','alert','chat'].includes(modal?.type))
 const {monitor,geometry:liveGeometry,layout:liveLayout,hazard,playback}=useLiveFeed({enabled,plan,event,slots,shows:sets,trains,weather:forecasts[0]})
 const liveImages=useLiveImages(plan,monitor,enabled)
 const studio=React.useMemo(()=>createStudio({plan,slots,start,cache:cameraCache,autoplay:false}),[plan,slots,start,userId])
 // Only completed analyses change the layer. The player cursor and the
 // paused simulation clock in the GIS editor must never extend its lifetime.
 const captures=React.useSyncExternalStore(studio.subscribe,studio.getCaptures,studio.getCaptures)
 const [expiry,refreshPhotos]=React.useReducer(n=>n+1,0)
 const photoData=React.useMemo(()=>photoSnapshot(captures,Date.now()),[captures,expiry])
 useEffect(()=>{
   if(!photoData)return
   const deadline=setTimeout(refreshPhotos,Math.max(1,photoData.expiresAt-Date.now()))
   return ()=>clearTimeout(deadline)
 },[photoData])
 useEffect(()=>{
   if(userId)studio.restore()
   window.addEventListener('pagehide',studio.stopAll)
   return ()=>{window.removeEventListener('pagehide',studio.stopAll);studio.dispose()}
 },[studio,userId])
 const alertScope=JSON.stringify([plan.name,event.name,event.dates])
 const alertLog=useAlertLog(monitor,enabled,alertScope,liveGeometry,event)
 // Alerts sent to the field live on the comms server. A simulated alert that was sent keeps its id and shows the field state.
 const remote=online?comms.alerts:null
 const issues=useMemo(()=>!remote?alertLog.issues:[
   ...alertLog.issues.map(issue=>{const match=remote.find(a=>a.key==='sim-'+issue.id);return match?{...issue,remote:match}:issue}),
   ...remote.filter(a=>!a.key?.startsWith('sim-')).map(a=>({id:a.id,title:a.title,desc:a.desc,site:a.site||'Fără zonă',zone:a.zone,level:a.level,color:levelColor[a.level]||colors[0],
     icon:BellRing,when:new Date(a.createdAt).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}),team:a.team,remote:a}))],[alertLog.issues,remote])
 const status=useMemo(()=>!remote?alertLog.status:{...alertLog.status,...Object.fromEntries(issues.filter(i=>i.remote).map(i=>[i.id,{state:i.remote.state,
   team:i.remote.assignee?nameOf(comms.users,i.remote.assignee):i.remote.team}]))},[alertLog.status,issues,remote,comms.users])
 const setStatus=alertLog.setStatus
 const active=useMemo(()=>remote?issues.filter(f=>status[f.id]?.state!=='Rezolvată'):alertLog.active,[issues,status,remote,alertLog.active])
 const teamLocations=useTeamLocations(alertScope,userId,status,setPin)
 const unread=online&&comms.me?unreadTotal(comms):0
 function notify(value){clearTimeout(timer.current);setNotice(value);timer.current=setTimeout(()=>setNotice(''),3100)}
 const incidentImages=React.useMemo(()=>createIncidentImages(),[alertScope])
 const announced=useRef(new Set())
 useEffect(()=>{
   const fresh=active.filter(i=>!i.restored&&!announced.current.has(i.id))
   for(const i of fresh){
    announced.current.add(i.id)
    if(can('editCameras')&&globalThis.location?.protocol!=='file:')incidentImages.prepare(i,plan,liveGeometry)
   }
   if(fresh.length&&!(page==='live'&&liveLayer==='density'))notify('Alertă nouă · '+fresh[0].title+' · '+fresh[0].site+(fresh.length>1?' · încă '+(fresh.length-1):''))
 },[active,incidentImages,plan,liveGeometry,page,liveLayer])
 function close(){setModal(null)}
 function open(type,data){
   const required=({newEvent:'configurare',editSetup:'configurare',member:'echipa',moment:'editProgram',sendAlert:'editAlerts'})[type]||(type==='confirm'?data?.require:null)
     ||(type==='artist'&&!data?'editProgram':null)
     ||(type==='form'?(data?.wizard==='camera'?'editCameras':data?.wizard==='program'?'editProgram':data?.fields?'configurare':null):null)
   if(required&&!can(required))return
   setMapRequest(null);setMobile(false);setModal({type,data})
 }
 function login(id){
   if(!members.some(m=>m.id===id))return
   saveId(id);setUserId(id);reset()
 }
 function logout(){
   if(online)signOut()
   saveId(null);setUserId(null);setVisitedMap(false);setChat([]);setZone(-1);setPin(null);setLiveLayer('alerts')
   clearTimeout(timer.current);setNotice('')
   history.replaceState(null,'',location.pathname+location.search)
   reset()
 }
 function reset(){
   cancelPage()
   setMapRequest(null)
   const id=hashPage()
   if(id!=='simulare')setCompareOpen(id==='scenarii')
   if(id==='scenarii')history.replaceState(null,'','#simulare')
   setPage(current(id));close();setMobile(false);window.scrollTo(0,0)
 }
 function go(id,z=-1,preview=false,point=null){
   if(!can(id))return
   changePage(id,()=>showPage(id,z,preview,point))
 }
 function showPage(id,z,preview,point){
   if(id==='live'&&point)setLiveLayer('alerts')
   setPin(point?{...point,locatedAt:Date.now()}:null)
   const targetZone=typeof z==='number'?z:-1
   if(id==='simulare'&&page!==id){
     if(!preview){setSimDay(0);setSimMinute(null)}
     if(background==='CARTO'){
       close();setMobile(false)
       setMapRequest({zone:targetZone})
       return
     }
   }
   setMapRequest(null)
   setZone(targetZone)
   if(location.hash!=='#'+id)history.pushState(null,'','#'+id)
   reset()
 }
 function finishMap(ready){
   if(!ready){setMapRequest({...mapRequest,failed:true});return}
   setZone(mapRequest.zone)
   history.pushState(null,'','#simulare')
   reset()
 }
 useEffect(()=>{
   function changed(){changePage(current()[0],reset)}
   function key(e){if(e.key==='Escape'){
     if(current()[0]===page)cancelPage()
     setMapRequest(null);close();setMobile(false)
   }}
   window.addEventListener('hashchange',changed);window.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',changed);window.removeEventListener('keydown',key)}
 },[page,user])
 useEffect(()=>{
   document.title=(user?title:'Conectare demo')+' · FestivalTwin'
   if(user&&page==='simulare'&&hashPage()==='scenarii')history.replaceState(null,'','#simulare')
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
 const sections=pages.filter(([id])=>can(id)).map(([id,text])=>[id,text])
 // Messages and field updates arriving while you work elsewhere in the app.
 const pageRef=useRef(page);pageRef.current=page
 useEffect(()=>{
   if(!online||!userId)return
   const offMessage=onMessage(m=>{if(m.from!==userId&&pageRef.current!=='comunicare')notify(nameOf(comms.users,m.from)+': '+m.text)})
   const offAlert=onAlert(a=>{
     const last=a.history.at(-1)
     if(last&&last.by!==userId&&last.state!=='Trimisă')notify(nameOf(comms.users,last.by)+(last.state==='În lucru'?' a preluat: ':' a rezolvat: ')+a.title)
   })
   return ()=>{offMessage();offAlert()}
 },[online,userId,comms.users])
 const ui={user,can,online,unread,sections,page:title,applyPlan,hazard,playback,pin,setPin,liveLayer,setLiveLayer,compare,logout,switchProfile,monitor,liveGeometry,liveLayout,liveImages,studio,issues,incidentImages,teamLocations,event,setEvent,plan,stages,config,setConfig,go,notify,open,close,active,status,setStatus,shows:sets,setSets,lookup,setLookup,enrich,scenario,setScenario,zone,setZone,chat,setChat,members,setMembers,variants,setVariants,saved,setSaved,
   mode,loadingPage,compareOpen,setCompareOpen,simDay,setSimDay,simMinute,setSimMinute,simulate,trains,setTrains,forecasts,setForecasts,slots,captures,photoData}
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
 const editor=React.useMemo(()=><MapEditor key={mapVersion} starting={plan} menu={trigger} onSave={savePlan} active={mapActive} live={live} photoData={photoData} onLive={set=>open('artist',set)}/>,[plan,savePlan,mapActive,trigger,live,photoData,mapVersion])
 if(online&&comms.phase==='checking')return <div className="festival" data-theme={dark?'dark':'light'}/>
 if(online&&!user)return <ServerLogin dark={dark} theme={<ThemeSwitch dark={dark} onToggle={toggleTheme}/>}/>
 if(!user)return <Login {...{members,login,dark}} theme={<ThemeSwitch dark={dark} onToggle={toggleTheme}/>}/>
 const eventLine=<div className="event-line">{trigger}{!expanded&&<ModeSwitch/>}
  <button className="event-name" title="Schimbă evenimentul" onClick={()=>open('event')}><span/>{expanded&&event.name==='NIBIRU'?event.place:event.name}</button>
  <span>{event.dates}</span>
  {page!=='acasa'&&<time className="session-time">{page==='simulare'?'Estimare demo · Ziua '+(simDay+1):page==='laborator'?'Estimări simulate':page==='configurare'?'Configurare':pageMode==='live'?(monitor.live.ended?'Transmisiune încheiată':monitor.live.paused?'În pauză · Ziua 1':'Date simulate · Ziua 1'):'Demo · Ziua 1'}</time>}
  <EventTools hazard={page==='alerte'?hazard:null}/>
 </div>
 return <UI.Provider value={ui}><div className="festival" data-theme={dark?'dark':'light'}><div className={'shell'+(expanded&&!compact?' with-rail':'')}>
 <FestivalNav {...{page,expanded,toggle,compact,dark,toggleTheme}}/>
 {loadingPage&&<div key={loadingPage} className="page-loading">
  <div className="page-progress" aria-hidden="true"/>
  {!preparingMap&&<div className="page-loading-label" role="status">
   <Loader2 aria-hidden="true" size={17}/>Se încarcă „{current(loadingPage)[1]}”…
  </div>}
 </div>}
 {/* Keep the GIS session mounted across pages, including pending proposals and undo history. */}
 {can('teren')&&(visitedMap||inMap)&&<div className="gis" aria-hidden={!inMap} inert={inMap&&!modal&&!mobile?undefined:''}>
   {editor}
 </div>}
 {!inMap&&page!=='simulare'&&<div className="main" inert={mobile?'':undefined}>
   {eventLine}<main key={page}><Page/></main>
 </div>}
 {(preparingMap||page==='simulare')&&<div className="main" aria-hidden={preparingMap||undefined} inert={mobile||preparingMap?'':undefined}>
   {!preparingMap&&eventLine}
   <main><Simulation requestedZone={mapRequest?.zone} onBackground={preparingMap?finishMap:undefined}/></main>
 </div>}
 {!modal&&page!=='camere'&&<ActiveSimulations floating/>}
 {modal&&<Overlay key={modal.type} {...modal}/>}
 {mapRequest?<div className="toast row map-loading">
   {preparingMap?<span className="row" role="status"><Loader2 className="spin" size={18}/>Se încarcă fundalul CARTO…</span>:<>
     <span role="alert">Fundalul CARTO nu s-a încărcat.</span>
     <button onClick={()=>go('simulare',mapRequest.zone,true)}>Reîncearcă</button>
     <button onClick={()=>{chooseBackground('Plan');finishMap(true)}}>Deschide cu planul local</button>
   </>}
   <button aria-label={preparingMap?'Anulează încărcarea':'Închide'} onClick={()=>setMapRequest(null)}><X size={17}/></button>
 </div>:notice&&<div className="toast row" role="status"><CheckCircle2 size={18}/>{notice}</div>}
 {online&&<CallLayer/>}
 </div></div></UI.Provider>
}
function Overlay({type,data}){
 const {go,open,close,active,event,setEvent,notify,monitor,user,can,logout,switchProfile,members,online}=useUI()
 const drawer=['chat','notifications'].includes(type)
 const title=({editSetup:data?.title,chat:'Asistent AI',artistProfile:'Profil artist',artist:isEvent(data)?'Moment special':data?.id!=null?'Detalii artist':'Adaugă artist',moment:'Adaugă moment special',confirm:data?.title,alert:'Detalii alertă',camera:'Previzualizare cameră',notifications:'Notificări',help:'Despre prototip',profile:'Profilul meu',event:'Evenimente',newEvent:'Eveniment nou',member:data?'Editează profilul':'Adaugă un coleg',form:data?.title,method:'Cum estimăm publicul',sendAlert:'Trimite o alertă în teren'})[type]
 const dialog=useRef()
 const [chosen,setChosen]=useState(user.id)
 useEffect(()=>{const prev=document.activeElement;dialog.current.focus();return()=>prev?.focus()},[])
 return <div className={'overlay '+(drawer?'drawer':'')} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div ref={dialog} className={'dialog '+(type==='alert'?'incident-dialog':type)} role="dialog" tabIndex="-1" aria-modal="true" aria-label={title} onKeyDown={e=>{if(e.key!=='Tab')return; const nodes=dialog.current.querySelectorAll('button:not(:disabled),[href],input,select,textarea');const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&[first,dialog.current].includes(document.activeElement)){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}}>
 <div className="dialog-top between"><h3 className="row">{type==='chat'&&<MessageSquare color={colors[0]} size={20}/>}{title}</h3><IconButton icon={X} label="Închide" onClick={close}/></div>
 {type==='chat'?<Chat ask={data?.ask}/>:<div className="dialog-body stack">
 {type==='notifications'&&<><p>Ziua 1 · {clock(monitor.at)}</p><Alerts data={active} compact/><Button onClick={()=>go('alerte')}>Vezi toate alertele</Button></>}
 {type==='help'&&<><Tag c={colors[1]}>Festival Twin</Tag><p>{roles[user.role].description}</p>
  {can('teren')&&<p>În Teren GIS poți importa și edita planul. Asistentul GIS folosește OpenRouter prin serverul local.</p>}
  <p>Asistentul AI din bara de sus trimite întrebarea și datele curente ale festivalului (program, hartă, monitorizare, alerte, scenarii) către OpenRouter, prin serverul local. Poate propune modificări în program, hartă, setări, alerte, trenuri și echipă, pe care le aplici tu. Profilurile sunt simulate, fără parole sau bază de date.</p>
  <p>Programul artiștilor se salvează în acest browser. Căutarea artiștilor folosește Deezer și, cu o cheie, Last.fm, prin serverul local. Pe grilă, concertele se mută prin tragere. Simulările și indicatorii sunt exemple.</p>
  {can('teren')&&<Button variant="primary" onClick={()=>go('teren')}>Deschide Teren GIS</Button>}</>}
 {type==='profile'&&<>
  <div className="row"><span className="demo-avatar">{initials(user.name)}</span><div><h3>{user.name}</h3><p>{roles[user.role].name} · {event.name}</p></div></div>
  <p>{roles[user.role].description}</p>
  {can('echipa')&&<Button icon={Users} onClick={()=>go('echipa')}>Gestionează echipa</Button>}
  {can('configurare')&&<Button icon={Settings} onClick={()=>go('configurare')}>Configurare eveniment</Button>}
  {online?<p>Cont: <b>{user.username}</b>{user.team?' · '+user.team:''}</p>:<><label className="field">Profil demo<select className="role-picker" value={chosen} onChange={e=>setChosen(e.target.value)}>
   {members.map(m=><option key={m.id} value={m.id}>{m.name} · {roles[m.role].name}</option>)}
  </select></label>
  <Button variant="primary" disabled={chosen===user.id} onClick={()=>switchProfile(chosen)}>Schimbă profilul</Button></>}
  <button className="link" onClick={logout}>Deconectare</button>
 </>}
 {type==='member'&&<MemberForm member={data}/>}
 {type==='editSetup'&&<SetupForm step={data.step} quick/>}
 {type==='event'&&<><button className="choice" onClick={()=>go('acasa')}><span className="cover-tile"/><span className="grow"><strong>{event.name}</strong><p>{event.dates}</p></span><Check size={18} color={colors[1]}/></button>
 <h4>Ediții anterioare</h4><button className="choice" onClick={()=>open('form',{title:'NIBIRU 2026 · Arhivă',text:'Ediție demonstrativă · 3 zile · 126.400 de participanți · 41 de concerte.'})}><Photo i={14} size={38}/><span className="grow">NIBIRU 2026</span><Tag>Încheiat</Tag></button>
 {can('configurare')&&<Button icon={Plus} variant="primary" onClick={()=>open('newEvent')}>Eveniment nou</Button>}</>}
 {type==='newEvent'&&<form className="stack" onSubmit={e=>{e.preventDefault();setEvent({...event,...Object.fromEntries(new FormData(e.target))});go('configurare');notify('Schiță deschisă cu datele exemplu')}}>
 <Field label="Denumire" name="name" required maxLength={32}/><Field name="place" required label="Localitate"/><Field name="dates" label="Perioada" placeholder="16 – 18 iulie 2027" required/><p>Pornești de la modelul NIBIRU. Programul și datele demonstrative se păstrează.</p><Button variant="primary">Deschide schița</Button></form>}
 {type==='form'&&data?.wizard==='camera'&&<SourceWizard/>}
 {type==='form'&&data?.wizard==='program'&&<ImportProgram/>}
 {type==='artistProfile'&&<ArtistProfile item={data}/>}
 {type==='artist'&&(isEvent(data)?<MomentForm item={data}/>:<ArtistForm item={data}/>)}
 {type==='moment'&&<MomentForm/>}
 {type==='confirm'&&<><p>{data.text}</p><div className="between"><Button onClick={close}>Renunță</Button><Button variant="danger" onClick={()=>{data.action();close()}}>{data.label}</Button></div></>}
 {type==='alert'&&<AlertDetail id={data}/>}
 {type==='camera'&&<CameraDetail {...data}/>}
 {type==='method'&&<Method/>}
 {type==='sendAlert'&&<SendAlertForm/>}
 {type==='form'&&!data?.wizard&&<><p>{data.text}</p>{data.fields?<form className="stack" onSubmit={e=>{e.preventDefault();data.save?.(Object.fromEntries(new FormData(e.target)));close();notify(data.done||'Previzualizare actualizată')}}>{data.fields.map(([label,value],i)=><Field key={label} name={String(i)} required label={label} defaultValue={value}/>)}<Button variant="primary">{data.submit||'Salvează în demo'}</Button></form>:<Button onClick={close}>Închide</Button>}</>}
 </div>}</div></div>
}
