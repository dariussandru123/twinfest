import React,{useEffect,useRef,useState} from 'react'
import {BellRing,MessageSquare,Users,LogOut,MapPin,Phone,MessageCircle,CheckCircle2,Hand,Moon,Sun,ChevronDown} from 'lucide-react'
import {start,login,logout,updateAlert,onAlert,onMessage,mine,nameOf,talks,isManager,roleLabel,ALERT_TEAMS} from '../comms/client'
import {useComms,Person,Conversations,Thread,CallLayer,CallButtons,unreadTotal,ALL} from '../comms/ui'
import {startCall} from '../comms/call'
import {FestivalLogo} from '../FestivalLogo'

// The field staff app: a phone-first page in the NIBIRU look (white or black, pink accents, pill buttons).
const themeKey='festival-twin:theme'
const levels={'Critică':'critical','Ridicată':'high','Medie':'medium','Informare':'info'}
const clock=ms=>new Date(ms).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'})

function beep(){
 try{
  const ctx=new AudioContext(),o=ctx.createOscillator(),g=ctx.createGain()
  o.frequency.value=1046;g.gain.setValueAtTime(.2,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.5)
  o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+.5);o.onended=()=>ctx.close()
 }catch{}
}
// The phone's own light or dark setting, until the person picks one here.
function initialDark(){
 try{const saved=localStorage.getItem(themeKey);if(saved)return saved==='dark'}catch{}
 return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches??false
}

export function FieldApp(){
 const [dark,setDark]=useState(initialDark)
 const state=useComms()
 useEffect(()=>{start('field')},[])
 useEffect(()=>{document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#101012':'#ffffff')},[dark])
 function toggle(){const next=!dark;setDark(next);try{localStorage.setItem(themeKey,next?'dark':'light')}catch{}}
 let body
 if(state.phase==='checking')body=<div className="field-center"><FestivalLogo/><p>Se conectează la serverul festivalului…</p></div>
 else if(state.phase==='demo')body=<div className="field-center"><FestivalLogo/><h1>Aplicația de teren</h1><p>Are nevoie de serverul local al festivalului. Pornește-l cu <code>npm start</code> și deschide <b>http://localhost:5173/field</b>.</p></div>
 else if(state.phase==='signedOut'||!state.me)body=<Login dark={dark} toggle={toggle}/>
 else body=<Main dark={dark} toggle={toggle}/>
 return <div className="festival field-app" data-theme={dark?'dark':'light'}>{body}<CallLayer/></div>
}

function ThemeButton({dark,toggle}){
 return <button className="field-icon" onClick={toggle} aria-label={dark?'Mod luminos':'Mod întunecat'} title={dark?'Mod luminos':'Mod întunecat'}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
}

function Login({dark,toggle}){
 const {server,error:expired}=useComms()
 const staff=(server?.accounts||[]).filter(a=>a.role==='field')
 const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(expired||''),[busy,setBusy]=useState(false)
 async function submit(e){
  e.preventDefault();setBusy(true);setError('')
  try{await login(username,password)}catch(err){setError(err.message)}
  setBusy(false)
 }
 return <div className="field-login">
  <div className="field-bar"><span className="field-brand"><FestivalLogo/><small>Teren</small></span><ThemeButton dark={dark} toggle={toggle}/></div>
  <form onSubmit={submit}>
   <div className="field-hero">
    <span className="field-kicker">Personal din teren</span>
    <h1>Conectare</h1>
    <p>Alerte, mesaje și apeluri cu camera de control, direct pe telefon.</p>
   </div>
   <label className="field-input">Utilizator<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required autoCapitalize="none" autoCorrect="off" spellCheck={false}/></label>
   <label className="field-input">Parolă<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
   {error&&<p className="field-error" role="alert">{error}</p>}
   <button className="field-btn primary wide" disabled={busy}>{busy?'Se conectează…':'Intră'}</button>
   {staff.length>0&&<section className="field-demo" aria-label="Conturi demo">
    <h2>Conturi demo <span>parola {server.demoPassword}</span></h2>
    {staff.map(a=><button type="button" key={a.username} className="field-row" aria-pressed={username===a.username} onClick={()=>{setUsername(a.username);setPassword(server.demoPassword)}}>
     <Person user={{...a}} size={40}/><span className="grow"><strong>{a.name}</strong><small>{a.team} · {a.username}</small></span>
    </button>)}
   </section>}
  </form>
 </div>
}

function Profile({dark,toggle}){
 const {me,phase}=useComms()
 const [open,setOpen]=useState(false),ref=useRef()
 useEffect(()=>{
  if(!open)return
  const away=e=>{if(!ref.current?.contains(e.target))setOpen(false)}
  const esc=e=>{if(e.key==='Escape')setOpen(false)}
  document.addEventListener('pointerdown',away);document.addEventListener('keydown',esc)
  return ()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',esc)}
 },[open])
 const live=phase==='live'
 return <div className="field-profile" ref={ref}>
  <button className="field-me" aria-expanded={open} aria-haspopup="true" aria-label={'Profil · '+me.name+' · '+(live?'conectat':'se reconectează')} onClick={()=>setOpen(!open)}>
   <Person user={me} online={live} size={38}/><ChevronDown size={16}/>
  </button>
  {open&&<div className="field-menu" role="menu">
   <div className="field-menu-who"><Person user={me} size={44}/><span><strong>{me.name}</strong><small>{me.team}</small></span></div>
   <button role="menuitem" className="field-row" onClick={toggle}>{dark?<Sun size={19}/>:<Moon size={19}/>}<span className="grow">{dark?'Mod luminos':'Mod întunecat'}</span></button>
   <button role="menuitem" className="field-row" onClick={logout}><LogOut size={19}/><span className="grow">Deconectare</span></button>
  </div>}
 </div>
}

function Main({dark,toggle}){
 const state=useComms()
 const {me,alerts,phase}=state
 const [tab,setTab]=useState('alerts'),[peer,setPeer]=useState(null),[toast,setToast]=useState(null)
 const timer=useRef(),body=useRef()
 const tabRef=useRef(tab);tabRef.current=tab
 const peerRef=useRef(peer);peerRef.current=peer
 function show(text,action){clearTimeout(timer.current);setToast({text,action});timer.current=setTimeout(()=>setToast(null),5000)}
 useEffect(()=>onAlert(alert=>{
  if(!mine(alert,me)||alert.state!=='Trimisă'||alert.history.at(-1)?.by===me.id)return
  beep();navigator.vibrate?.([200,100,200])
  show('Alertă nouă · '+alert.title,()=>setTab('alerts'))
 }),[me.id])
 useEffect(()=>onMessage(m=>{
  if(m.from===me.id)return
  const conv=m.to==='all'?ALL:m.from
  if(tabRef.current==='messages'&&peerRef.current===conv)return
  show(nameOf(state.users,m.from)+': '+m.text,()=>{setTab('messages');setPeer(conv)})
 }),[me.id,state.users])
 useEffect(()=>{body.current?.scrollTo(0,0)},[tab])
 const waiting=alerts.filter(a=>mine(a,me)&&a.state==='Trimisă').length
 const unread=unreadTotal(state)
 function message(id){setTab('messages');setPeer(id)}
 const chatting=tab==='messages'&&peer
 return <div className={'field-shell'+(chatting?' chatting':'')}>
  <header className="field-bar">
   <span className="field-brand"><FestivalLogo/><small>Teren</small></span>
   <Profile dark={dark} toggle={toggle}/>
  </header>
  {phase!=='live'&&<p className="field-offline" role="status"><i/>Se reconectează la camera de control…</p>}
  <main className="field-body" ref={body}>
   {tab==='alerts'&&<AlertList onMessage={message}/>}
   {tab==='messages'&&(peer?<Thread peer={peer} onBack={()=>setPeer(null)}/>:<div className="field-page">
    <Heading title="Mesaje" sub="Conversații cu camera de control și cu echipa."/>
    <div className="field-card field-list"><Conversations onOpen={setPeer}/></div>
   </div>)}
   {tab==='team'&&<Team onMessage={message}/>}
  </main>
  <nav className="field-tabs" aria-label="Secțiuni">
   {[['alerts','Alerte',BellRing,waiting],['messages','Mesaje',MessageSquare,unread],['team','Echipă',Users,0]].map(([id,label,Icon,n])=>
    <button key={id} aria-current={tab===id?'page':undefined} onClick={()=>{setTab(id);if(id==='messages')setPeer(null)}}>
     <span className="field-tab-icon"><Icon size={22}/>{n>0&&<b aria-label={n+' noi'}>{n}</b>}</span>{label}
    </button>)}
  </nav>
  {toast&&<button className="field-toast" onClick={()=>{toast.action?.();setToast(null)}}>{toast.text}</button>}
 </div>
}

function Heading({title,sub,children}){
 return <div className="field-heading"><div><h1>{title}</h1>{sub&&<p>{sub}</p>}</div>{children}</div>
}

const groups=[['Trimisă','De preluat'],['În lucru','În lucru'],['Rezolvată','Rezolvate']]
function AlertList({onMessage}){
 const {alerts,me}=useComms()
 const list=alerts.filter(a=>mine(a,me)).sort((a,b)=>b.updatedAt-a.updatedAt)
 const count=state=>list.filter(a=>a.state===state).length
 const [picked,pick]=useState(null)
 // Open on the first group that has something, until the person picks one.
 const state=picked??groups.find(([s])=>count(s))?.[0]??'Trimisă'
 const items=list.filter(a=>a.state===state)
 return <div className="field-page">
  <Heading title="Alerte" sub={'Pentru tine și pentru '+me.team+'.'}/>
  <div className="field-segments" role="tablist" aria-label="Stare alerte">
   {groups.map(([s,label])=><button key={s} role="tab" aria-selected={state===s} onClick={()=>pick(s)}>{label}<b>{count(s)}</b></button>)}
  </div>
  {!items.length&&<div className="field-calm"><CheckCircle2 size={30}/>
   <p>{!list.length?'Nicio alertă pentru tine sau pentru '+me.team+'. Camera de control te anunță aici.':state==='Trimisă'?'Nimic de preluat acum.':state==='În lucru'?'Nicio alertă în lucru.':'Nicio alertă rezolvată încă.'}</p></div>}
  {items.map(a=><AlertCard key={a.id} alert={a} onMessage={onMessage}/>)}
 </div>
}

function AlertCard({alert,onMessage}){
 const {users,me,online}=useComms()
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const sender=users.find(u=>u.id===alert.from)
 async function set(state){
  setBusy(true);setError('')
  try{await updateAlert(alert.id,state)}catch(e){setError(e.message)}
  setBusy(false)
 }
 const done=alert.state==='Rezolvată',reachable=sender&&online.includes(sender.id)
 const owner=!alert.assignee?'pentru '+alert.team:alert.assignee===me.id?'atribuită ție':'preluată de '+nameOf(users,alert.assignee)
 return <article className={'field-alert'+(done?' done':'')} data-level={levels[alert.level]??'medium'}>
  <div className="field-alert-head"><span className="field-level"><i/>{alert.level}</span><time>{clock(alert.updatedAt)}</time></div>
  <h2>{alert.title}</h2>
  {alert.site&&<p className="field-site"><MapPin size={16}/>{alert.site}</p>}
  {alert.desc&&<p className="field-desc">{alert.desc}</p>}
  <p className="field-meta">De la {sender?.name||'camera de control'} · {owner}</p>
  {error&&<p className="field-error" role="alert">{error}</p>}
  {!done&&<div className="field-actions">
   {alert.state==='Trimisă'&&<button className="field-btn primary wide" disabled={busy} onClick={()=>set('În lucru')}><Hand size={18}/>Preiau alerta</button>}
   {alert.state==='În lucru'&&alert.assignee===me.id&&<button className="field-btn primary wide" disabled={busy} onClick={()=>set('Rezolvată')}><CheckCircle2 size={18}/>Marchează rezolvată</button>}
   {sender&&<div className="field-pair">
    <button className="field-btn" disabled={!reachable} onClick={()=>startCall(sender.id)} title={reachable?'Sună '+sender.name:sender.name+' nu este conectat'}><Phone size={17}/>Sună</button>
    <button className="field-btn" onClick={()=>onMessage(sender.id)}><MessageCircle size={17}/>Mesaj</button>
   </div>}
  </div>}
 </article>
}

function Team({onMessage}){
 const {users,me,online}=useComms()
 const people=users.filter(u=>u.id!==me.id&&talks(u))
 const sections=[['Camera de control',people.filter(isManager)],...ALERT_TEAMS.map(t=>[t,people.filter(u=>u.role==='field'&&u.team===t)])]
 const connected=online.filter(id=>id!==me.id).length
 return <div className="field-page">
  <Heading title="Echipă" sub={connected===1?'Un coleg conectat acum.':connected+' colegi conectați acum.'}/>
  {sections.map(([title,list])=>list.length>0&&<section key={title} className="field-group"><h2 className="field-label">{title}<span>{list.length}</span></h2>
   <div className="field-card">
    {list.map(u=><div key={u.id} className="field-person">
     <Person user={u} online={online.includes(u.id)} size={42}/>
     <span className="grow"><strong>{u.name}</strong><small>{u.role==='field'?u.team:roleLabel[u.role]}</small></span>
     <button className="field-icon outline" onClick={()=>onMessage(u.id)} aria-label={'Mesaj către '+u.name} title="Mesaj"><MessageCircle size={18}/></button>
     <CallButtons peer={u} label={false}/>
    </div>)}
   </div>
  </section>)}
 </div>
}
