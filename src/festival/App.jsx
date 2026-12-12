import React,{useEffect,useState,useRef} from 'react'
import {LayoutDashboard,CalendarDays,Map,GitCompare,Radio,Video,Bell,BarChart3,Sparkles,Menu,X,PanelLeft,ChevronsUpDown,MapPin,Plus,Users,Check,HelpCircle,SlidersHorizontal,Send,MoreHorizontal,FlaskConical,CheckCircle2,Activity,Settings} from 'lucide-react'
import {UI,useUI,demoIssues,colors,shows,fmt,artists,time,Button,IconButton,Tag,Mark,Photo,Bar,Select,Alerts} from './ui'
import {Setup,Lineup,Scenarios,Reports,AlertPage,Cameras,Team,Field} from './pages'
import {Simulation,Live} from './terrain'
import {SourceWizard,ProgramPreview} from './preview'
import MapEditor from '../app'
import {restore} from '../geo'
import {stageNames,zoneNames} from './plan'
import {Dashboard,CameraDetail,Method} from './monitor'
import {STEP,snapshot,clock,capacities} from './monitoring'

const navigation=[
 ['Planificare',['acasa','Panou general',LayoutDashboard,Dashboard],['configurare','Configurare',SlidersHorizontal,Setup],['teren','Teren GIS',Map,MapEditor],['program','Program artiști',CalendarDays,Lineup],['simulare','Simulare',Activity,Simulation],['scenarii','Scenarii',GitCompare,Scenarios]],
 ['Operațiuni',['live','Monitorizare live',Radio,Live],['camere','Camere',Video,Cameras],['alerte','Alerte',Bell,AlertPage]],
 ['Analiză',['raport','Rapoarte',BarChart3,Reports]]]
const pages=[...navigation.flatMap(g=>g.slice(1)),['echipa','Echipă',Users,Team]]
const current=()=>pages.find(p=>p[0]===globalThis.location?.hash?.slice(1))||pages.find(p=>p[0]==='teren')
const defaultEvent={name:'NIBIRU',dates:'16 – 18 iulie 2027',place:'Costinești, România',total:'150000',open:'16:00',close:'05:00'}
export function App({initialPage}={}){
 const [[page,title,I,Page],setPage]=useState(()=>pages.find(p=>p[0]===initialPage)||current()),[mobile,setMobile]=useState(false),[collapsed,collapse]=useState(false)
 const [plan,setPlan]=useState(restore)
 const [event,setEvent]=useState(()=>({...defaultEvent,name:plan.name})),[sets,setSets]=useState(shows),[status,setStatus]=useState({}),[modal,setModal]=useState(null),[notice,setNotice]=useState(''),timer=useRef()
 const [config,setConfig]=useState({step:0,details:{},done:[0,1,2,3,5,7]})
 const inMap=page==='teren'
 const [visitedMap,setVisitedMap]=useState(inMap)
 const stages=React.useMemo(()=>stageNames(plan),[plan])
 const savePlan=React.useCallback(next=>{
   if(next.name!==plan.name)setEvent(e=>({...e,name:next.name}))
   setPlan(next)
 },[plan.name])
 useEffect(()=>{if(inMap)setVisitedMap(true)},[inMap])
 const [scenario,setScenario]=useState(0),[zone,setZone]=useState(-1),[chat,setChat]=useState([]),[members,setMembers]=useState([['Mara Ionescu','Administrator','MI'],['Andrei Pavel','Coordonare teren','AP'],['Daria Petre','Operator','DP'],['Luca Mureșan','Analist','LM']])
 const slots=React.useMemo(()=>zoneNames(plan),[plan])
 const [start]=useState(Date.now),[elapsed,setElapsed]=useState(0)
 useEffect(()=>{
   if(inMap)return
   const tick=()=>setElapsed(Math.floor((Date.now()-start)/(STEP*1000))*STEP)
   tick()
   const interval=setInterval(tick,STEP*1000)
   return ()=>clearInterval(interval)
 },[start,inMap])
 const monitor=React.useMemo(()=>snapshot(elapsed,slots),[elapsed,slots])
 const issues=demoIssues(monitor)
 const active=issues.filter(f=>status[f.id]?.state!=='Rezolvată')
 function notify(value){clearTimeout(timer.current);setNotice(value);timer.current=setTimeout(()=>setNotice(''),3100)}
 function close(){setModal(null)}
 function open(type,data){setMobile(false);setModal({type,data})}
 function reset(){setPage(current());close();setMobile(false);window.scrollTo(0,0)}
 function go(id,z=-1){setZone(typeof z==='number'?z:-1);if(location.hash==='#'+id)reset();else location.hash=id}
 useEffect(()=>{
   function key(e){if(e.key==='Escape'){close();setMobile(false)}}
   window.addEventListener('hashchange',reset);window.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',reset);window.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{document.title=title+' · Festival Twin';},[title])
 useEffect(()=>{document.body.style.overflow=mobile||modal?'hidden':''; return ()=>document.body.style.overflow=''},[modal,mobile])
 const [variants,setVariants]=useState([]),[saved,setSaved]=useState([])
 const ui={monitor,issues,event,setEvent,plan,stages,config,setConfig,go,notify,open,close,active,status,setStatus,shows:sets,setSets,scenario,setScenario,zone,setZone,chat,setChat,members,setMembers,variants,setVariants,saved,setSaved}
 const menu=React.useMemo(()=><><button className="mobile-toggle iconbtn" aria-label="Navigare" onClick={()=>setMobile(true)}><Menu size={22}/></button>
 <button className="desktop-toggle iconbtn" aria-label="Restrânge sau extinde meniul" onClick={()=>collapse(!collapsed)}><PanelLeft size={19}/></button></>,[collapsed])
 const mapActive=inMap&&!modal&&!mobile
 // Monitoring updates do not need to re-render the GIS editor.
 const editor=React.useMemo(()=><MapEditor starting={plan} menu={<div className="map-menu">{menu}</div>} onSave={savePlan} active={mapActive}/>,[plan,menu,savePlan,mapActive])
 return <UI.Provider value={ui}><div className="festival"><div className={'shell'+(collapsed?' collapsed':'')+(mobile?' mobile':'')}>
 {mobile&&<button className="shade" aria-label="Închide navigarea" onClick={()=>setMobile(false)}/>}
 <aside className="sidebar">
 <div className="brand"><Mark/><span>Festival <b>Twin</b></span><button aria-label="Închide" className="mobile-toggle" onClick={()=>{setMobile(false);collapse(false)}}><X/></button></div>
 <button className="event-picker" onClick={()=>open('event')} title="Evenimente"><span className="cover-tile"/><span className="grow"><strong>{event.name}</strong><small>Ediția 2027</small></span><ChevronsUpDown size={16}/></button>
 <nav>{navigation.map(([heading,...items])=><div className="navgroup" key={heading}><h4>{heading}</h4>
 {items.map(([id,text,Icon])=><a href={'#'+id} onClick={e=>{e.preventDefault();go(id)}} title={text} key={id} aria-current={page===id?'page':undefined}><Icon size={18}/><span>{text}</span>{id==='live'&&<i className="online"/>}{id==='alerte'&&active.length>0&&<b className="count">{active.length}</b>}</a>)}</div>)}</nav>
 <div className="nav-end">
 <a href="#echipa" onClick={e=>{e.preventDefault();go('echipa')}} title="Echipă" aria-current={page==='echipa'?'page':undefined}><Users size={18}/><span>Echipă</span></a>
 <button onClick={()=>open('help')} title="Ajutor"><HelpCircle size={18}/><span>Ajutor</span></button>
 <button className="account" title="Profilul meu" onClick={()=>open('profile')}><span className="initials">MI</span><span className="grow"><strong>Mara Ionescu</strong><small>Administrator</small></span><MoreHorizontal size={17}/></button>
 </div></aside>
 {/* Keep the GIS session mounted across pages, including pending proposals and undo history. */}
 {(visitedMap||inMap)&&<div className="gis" aria-hidden={!inMap} inert={inMap&&!modal&&!mobile?undefined:''}>
   {editor}
 </div>}
 {!inMap&&<div className="main">
 <header><div className="row left-header">
 {menu}
 <h1>{title}</h1></div>
 <div className="row controls">
 <button className="demo" title="Despre date" onClick={()=>open('help')}><FlaskConical size={15}/>Date demo</button>
 <button className="notification iconbtn" aria-label="Notificări" onClick={()=>open('notifications')}><Bell size={19}/>{active.length>0&&<i/>}</button>
 <Button icon={Sparkles} variant="ai" aria-label="Asistent AI" onClick={()=>open('chat')}>Asistent AI</Button>
 </div></header>
 <main key={page}><Page/></main></div>}
 {modal&&<Overlay key={modal.type} {...modal}/>}
 {notice&&<div className="toast row" role="status"><CheckCircle2 size={18}/>{notice}</div>}
 </div></div></UI.Provider>
}
function Overlay({type,data}){
 const {go,open,close,active,event,setEvent,notify,monitor}=useUI()
 const drawer=['chat','notifications','alert'].includes(type)
 const title=({chat:'Asistent AI',artist:data?.id!=null?'Detalii artist':'Adaugă artist',alert:'Detalii alertă',camera:'Previzualizare cameră',notifications:'Notificări',help:'Despre prototip',profile:'Profilul meu',event:'Evenimente',newEvent:'Eveniment nou',scenario:'Scenariu nou',member:'Adaugă un coleg',form:data?.title,method:'Cum estimăm publicul'})[type]
 const dialog=useRef()
 useEffect(()=>{const prev=document.activeElement;dialog.current.focus();return()=>prev?.focus()},[])
 return <div className={'overlay '+(drawer?'drawer':'')} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div ref={dialog} className={'dialog '+type} role="dialog" tabIndex="-1" aria-modal="true" aria-label={title} onKeyDown={e=>{if(e.key!=='Tab')return; const nodes=dialog.current.querySelectorAll('button:not(:disabled),[href],input,select,textarea');const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&[first,dialog.current].includes(document.activeElement)){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}}>
 <div className="dialog-top between"><h3 className="row">{type==='chat'&&<Sparkles color={colors[0]} size={20}/>}{title}</h3><IconButton icon={X} label="Închide" onClick={close}/></div>
 {type==='chat'?<Chat/>:<div className="dialog-body stack">
 {type==='notifications'&&<><p>Ziua 2 · 17 iulie, {clock(monitor.at)}</p><Alerts data={active} compact/><Button onClick={()=>go('alerte')}>Vezi toate alertele</Button></>}
 {type==='help'&&<><Tag c={colors[1]}>Festival Twin</Tag><p>În Teren GIS poți importa și edita planul. Deschide harta pentru a confirma importul sau apasă Salvează după editare. Planul se păstrează în acest browser.</p><p>Asistentul GIS folosește OpenRouter prin serverul local. Asistentul din panoul general afișează răspunsuri demonstrative.</p><p>Programul, simulările, imaginile și indicatorii sunt exemple. Modificările din aceste pagini se păstrează până la reîncărcare.</p><Button variant="primary" onClick={()=>go('teren')}>Deschide Teren GIS</Button></>}
 {type==='profile'&&<><div className="row"><span className="initials large">MI</span><div><h3>Mara Ionescu</h3><p>Administrator · {event.name}</p></div></div><Button icon={Users} onClick={()=>go('echipa')}>Gestionează echipa</Button><Button icon={Settings} onClick={()=>go('configurare')}>Configurare eveniment</Button></>}
 {type==='event'&&<><button className="choice" onClick={()=>go('acasa')}><span className="cover-tile"/><span className="grow"><strong>{event.name}</strong><p>{event.dates}</p></span><Check size={18} color={colors[1]}/></button>
 <h4>Ediții anterioare</h4><button className="choice" onClick={()=>open('form',{title:'NIBIRU 2026 · Arhivă',text:'Ediție demonstrativă · 3 zile · 126.400 de participanți · 41 de concerte.'})}><Photo i={14} size={38}/><span className="grow">NIBIRU 2026</span><Tag>Încheiat</Tag></button>
 <Button icon={Plus} variant="primary" onClick={()=>open('newEvent')}>Eveniment nou</Button></>}
 {type==='newEvent'&&<form className="stack" onSubmit={e=>{e.preventDefault();setEvent({...event,...Object.fromEntries(new FormData(e.target))});go('configurare');notify('Schiță deschisă cu datele exemplu')}}>
 <Field label="Denumire" name="name" required maxLength={32}/><Field name="place" required label="Localitate"/><Field name="dates" label="Perioada" placeholder="16 – 18 iulie 2027" required/><p>Pornești de la modelul NIBIRU. Programul și datele demonstrative se păstrează.</p><Button variant="primary">Deschide schița</Button></form>}
 {type==='form'&&data?.wizard==='camera'&&<SourceWizard/>}
 {type==='form'&&data?.wizard==='program'&&<ProgramPreview/>}
 {type==='artist'&&<Artist item={data}/>}
 {type==='alert'&&<Detail id={data}/>}
 {type==='camera'&&<CameraDetail {...data}/>}
 {type==='method'&&<Method/>}
 {type==='form'&&!data?.wizard&&<><p>{data.text}</p>{data.fields?<form className="stack" onSubmit={e=>{e.preventDefault();data.save?.(Object.fromEntries(new FormData(e.target)));close();notify(data.done||'Previzualizare actualizată')}}>{data.fields.map(([label,value],i)=><Field key={label} name={String(i)} required label={label} defaultValue={value}/>)}<Button variant="primary">{data.submit||'Salvează în demo'}</Button></form>:<Button onClick={close}>Închide</Button>}</>}
 {type==='scenario'&&<form className="stack" onSubmit={e=>{e.preventDefault();data.add(e.target.test.value);close()}}><Field label="Ce vrei să testezi?" required name="test" defaultValue="Headlinerul întârzie 45 de minute"/><p>Previzualizarea folosește comparația demonstrativă a programului.</p><Button icon={Sparkles} variant="primary">Previzualizează</Button></form>}
 </div>}</div></div>
}
function Artist({item}){
 const {setSets,shows:all,notify,close,go,stages}=useUI()
 const [s,setS]=useState(item?.s||0),[score,setScore]=useState(item?.score??(item?.count>20000?5:4)),[warning,setWarning]=useState('')
 const capacity=capacities[s],count=item?.count||9200
 return <form className="stack" onSubmit={e=>{
 e.preventDefault();const form=Object.fromEntries(new FormData(e.target))
 const minutes=t=>{let [h,m]=t.split(':').map(Number);return (h<6?h+24:h)*60+m}
 const start=minutes(form.start),end=minutes(form.end)
 if(end<=start||start<1080||end>1620)return setWarning('Alege un interval între 18:00 și 03:00.')
 if(all.some(r=>r.id!==item?.id&&r.s===s&&r.start<end&&r.end>start))return setWarning('Se suprapune cu alt artist pe aceeași scenă.')
 const updated={id:item?.id??all.length,a:item?.a??24,name:form.name||item?.name,s,start,end,count,score}
 setSets([...all.filter(r=>r.id!==updated.id),updated].sort((a,b)=>a.start-b.start));close();notify('Program actualizat în demo')
 }}>
 {item?<div className="row"><Photo i={item.a%8} size={62} className="portrait"/><div><h2>{artists[item.a]||item.name}</h2><p>{stages[item.s]} · {time(item.start)} – {time(item.end)}</p></div></div>:<Field label="Artist" required name="name"/>}
 <div className="stack sm"><label>Scenă</label><Select label="Scenă" options={stages} value={s} onChange={v=>setS(+v)}/></div>
 <div className="pair"><Field type="time" label="Început" name="start" defaultValue={time(item?.start??1155)} required/><Field type="time" label="Sfârșit" name="end" defaultValue={time(item?.end??1170)} required/></div>
 <div className="between"><label>Atracția artistului</label><div className="scale">{[1,2,3,4,5].map(i=><button type="button" className={score>=i?'chosen':''} key={i} onClick={()=>setScore(i)}>{i}</button>)}</div></div>
 <div className="summary"><p>Public estimat în plan <b>{fmt(count)} / {fmt(capacity)}</b></p><Bar val={count/capacity*100} c={count>capacity?colors[4]:colors[1]}/><p>{count>capacity?'Peste capacitatea zonei':'În limita configurată'} <b>{Math.round(count/capacity*100)}%</b></p></div>
 {warning&&<p className="red">{warning}</p>}
 <div className="row wrap"><Button type="button" onClick={()=>go('simulare',+s)}>Vezi simularea</Button><Button variant="primary">Salvează</Button></div>
 </form>
}
function Detail({id}){
 const {go,status,setStatus,close,notify,issues,open}=useUI()
 const a=issues.find(item=>item.id===id),teams=['Coordonare teren','Echipă acces','Echipă tehnică','Dispecerat']
 const [team,setTeam]=useState(teams.indexOf(status[id]?.team||a?.team))
 if(!a)return <p>Alerta nu mai este activă.</p>
 function update(state){setStatus({...status,[id]:{state,team:teams[team]}});close();notify('Alertă actualizată în demo')}
 return <><div className="between"><Tag c={a.color}>{status[id]?.state||a.level}</Tag><p>17 iul. · {a.when}</p></div>
 <h2>{a.title}</h2><strong className="row"><MapPin size={16}/>{a.site}</strong><p>{a.desc}</p>
 <button className="camera-view" onClick={()=>open('camera',{zone:a.zone})}><Photo i={[11,10,13][id]}/><span className="live">Imagine demo</span></button>
 <Button icon={Map} onClick={()=>go('live',a.zone)}>Localizează pe hartă</Button>
 <label>Responsabil</label><Select label="Echipă" options={teams} value={team} onChange={v=>setTeam(+v)}/>
 <Button variant="primary" onClick={()=>update('În lucru')}>Atribuie echipei</Button>
 <Button icon={Check} onClick={()=>update('Rezolvată')}>Marchează ca rezolvată</Button></>
}
function Chat(){
 const {go,chat,setChat,event,active,monitor}=useUI(),[q,setQ]=useState(''),end=useRef()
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
 {chat.map(({q,answer},i)=><React.Fragment key={i}><div className="bubble">{q}</div><div className="row"><Sparkles size={16} color={colors[0]}/>Festival Twin</div><p>{answer[0]}</p><Button onClick={()=>go(answer[1])}>{answer[2]}</Button></React.Fragment>)}<div ref={end}/></div>
 <form className="chat-input row" onSubmit={e=>{e.preventDefault();ask(q)}}><input placeholder="Întreabă despre festival…" aria-label="Mesaj" value={q} onChange={e=>setQ(e.target.value)}/><IconButton label="Trimite" icon={Send} disabled={!q.trim()}/></form></>
}
