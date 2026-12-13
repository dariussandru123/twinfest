import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {Phone,PhoneOff,PhoneForwarded,Video,VideoOff,Mic,MicOff,Send,ArrowLeft,Megaphone,X} from 'lucide-react'
import {store,sendMessage,talks,isManager,nameOf,roleLabel,thread} from './client'
import {startCall,accept,decline,hangup,transfer,toggleMute,toggleCamera,dismiss} from './call'

export const useComms=()=>useSyncExternalStore(store.subscribe,store.get,store.get)
export const initials=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()
const clock=ms=>new Date(ms).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'})
const duration=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
export const ALL='all'

export function Person({user,online,size=38}){
 return <span className="comms-avatar" style={{width:size,height:size,fontSize:size*.36}} data-role={user?.role}>
  {initials(user?.name)}{online!==undefined&&<i className={online?'on':''} aria-label={online?'Conectat':'Deconectat'}/>}
 </span>
}

// Read markers per conversation, kept for this tab only.
const readKey='festival-twin:comms-read'
function readMarks(){try{return JSON.parse(sessionStorage.getItem(readKey))||{}}catch{return {}}}
export function markRead(peer){
 const read={...(store.get().read??readMarks()),[peer]:Date.now()}
 try{sessionStorage.setItem(readKey,JSON.stringify(read))}catch{}
 store.set({read})
}
export function unread(state,peer){
 const since=(state.read??readMarks())[peer]??0
 return thread(state.messages,state.me.id,peer).filter(m=>m.from!==state.me.id&&m.at>since).length
}
export const unreadTotal=state=>state.me?[ALL,...state.users.filter(u=>u.id!==state.me.id&&talks(u)).map(u=>u.id)].reduce((n,p)=>n+unread(state,p),0):0

export function CallButtons({peer,label=true}){
 const {online,call}=useComms()
 const reachable=online.includes(peer.id)&&!call
 const why=!online.includes(peer.id)?peer.name+' nu este conectat':call?'Ești deja într-un apel':''
 return <div className="comms-call-buttons">
  <button className="comms-chip" disabled={!reachable} title={why||'Apel vocal'} onClick={()=>startCall(peer.id)}><Phone size={16}/>{label&&'Apel'}</button>
  <button className="comms-chip" disabled={!reachable} title={why||'Apel video'} onClick={()=>startCall(peer.id,{video:true})}><Video size={16}/>{label&&'Video'}</button>
 </div>
}

// The list of conversations: the whole-team channel first, then people (online first).
export function Conversations({active,onOpen,filter=()=>true}){
 const state=useComms()
 const {me,users,online,messages}=state
 const people=users.filter(u=>u.id!==me.id&&talks(u)&&filter(u))
  .sort((a,b)=>online.includes(b.id)-online.includes(a.id)||(a.role==='field')-(b.role==='field')||a.name.localeCompare(b.name,'ro'))
 const last=peer=>thread(messages,me.id,peer).at(-1)
 const row=(peer,title,sub,avatar)=>{
  const n=unread(state,peer),m=last(peer)
  return <button key={peer} className="comms-row" aria-current={active===peer||undefined} onClick={()=>onOpen(peer)}>
   {avatar}
   <span className="grow"><strong>{title}</strong><small>{m?(m.from===me.id?'Tu: ':'')+m.text:sub}</small></span>
   <span className="comms-row-end">{m&&<time>{clock(m.at)}</time>}{n>0&&<b aria-label={n+' mesaje noi'}>{n}</b>}</span>
  </button>
 }
 return <div className="comms-list">
  {row(ALL,'Toată echipa','Canal pentru toți colegii',<span className="comms-avatar channel"><Megaphone size={17}/></span>)}
  {people.map(u=>row(u.id,u.name,(u.team||roleLabel[u.role])+(online.includes(u.id)?' · conectat':''),<Person user={u} online={online.includes(u.id)}/>))}
 </div>
}

export function Thread({peer,onBack}){
 const state=useComms()
 const {me,users,messages,online}=state
 const other=users.find(u=>u.id===peer)
 const list=thread(messages,me.id,peer)
 const [text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const end=useRef()
 useEffect(()=>{markRead(peer)},[peer,list.length])
 useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[peer,list.length])
 async function submit(e){
  e.preventDefault()
  if(!text.trim()||busy)return
  setBusy(true);setError('')
  try{await sendMessage(peer,text);setText('')}catch(err){setError(err.message)}
  setBusy(false)
 }
 if(peer!==ALL&&!other)return <div className="comms-thread"><p className="comms-empty">Conversația nu mai este disponibilă.</p></div>
 return <section className="comms-thread" aria-label={'Conversație cu '+(other?.name||'toată echipa')}>
  <header>
   {onBack&&<button className="comms-icon" aria-label="Înapoi" onClick={onBack}><ArrowLeft size={19}/></button>}
   {other?<Person user={other} online={online.includes(other.id)}/>:<span className="comms-avatar channel"><Megaphone size={17}/></span>}
   <span className="grow"><strong>{other?.name||'Toată echipa'}</strong><small>{other?(other.team||roleLabel[other.role])+' · '+(online.includes(other.id)?'conectat':'deconectat'):users.filter(talks).length+' persoane'}</small></span>
   {other&&<CallButtons peer={other} label={false}/>}
  </header>
  <ol className="comms-messages">
   {list.map((m,i)=>{
    const own=m.from===me.id,first=list[i-1]?.from!==m.from
    return <li key={m.id} className={own?'own':''}>
     {!own&&peer===ALL&&first&&<small>{nameOf(users,m.from)}</small>}
     <p>{m.text}</p><time>{clock(m.at)}</time>
    </li>
   })}
   {!list.length&&<li className="comms-empty">Niciun mesaj încă. Scrie primul.</li>}
   <li ref={end} aria-hidden="true"/>
  </ol>
  {error&&<p className="comms-error" role="alert">{error}</p>}
  <form className="comms-compose" onSubmit={submit}>
   <input value={text} onChange={e=>setText(e.target.value)} maxLength={2000} placeholder={'Mesaj către '+(other?.name.split(' ')[0]||'toată echipa')} aria-label="Mesaj"/>
   <button className="comms-send" disabled={!text.trim()||busy} aria-label="Trimite"><Send size={18}/></button>
  </form>
 </section>
}

function Stream({stream,muted=false,className}){
 const node=useRef()
 useEffect(()=>{if(node.current&&node.current.srcObject!==stream)node.current.srcObject=stream??null},[stream])
 return <video ref={node} className={className} autoPlay playsInline muted={muted}/>
}

// Incoming call prompt and the call window. Mounted once per app.
export function CallLayer(){
 const {call,users,me,online}=useComms()
 const [, tick]=useState(0)
 const [picking,setPicking]=useState(false)
 useEffect(()=>{
  if(call?.phase!=='active')return
  const t=setInterval(()=>tick(n=>n+1),1000)
  return ()=>clearInterval(t)
 },[call?.phase])
 useEffect(()=>{if(call?.phase!=='active')setPicking(false)},[call?.phase])
 useEffect(()=>{
  if(call?.phase!=='incoming')return
  const title=document.title
  let on=false
  const t=setInterval(()=>{on=!on;document.title=on?'📞 '+nameOf(users,call.peer):title},900)
  return ()=>{clearInterval(t);document.title=title}
 },[call?.phase,call?.id])
 if(!call||!me)return null
 const peer=users.find(u=>u.id===call.peer)||{name:'Coleg'}
 const by=call.transferredBy&&nameOf(users,call.transferredBy)
 if(call.phase==='incoming')return <div className="call-incoming" role="alertdialog" aria-label={'Apel de la '+peer.name}>
  <Person user={peer} size={52}/>
  <div className="grow">
   <small>{call.video?'Apel video':'Apel vocal'}{by?' · transferat de '+by:''}</small>
   <strong>{peer.name}</strong>
   <span>{peer.team||roleLabel[peer.role]}</span>
  </div>
  <div className="call-answer">
   <button className="call-round decline" onClick={decline} aria-label="Respinge"><PhoneOff size={22}/></button>
   <button className="call-round accept" onClick={accept} aria-label="Răspunde" autoFocus>{call.video?<Video size={22}/>:<Phone size={22}/>}</button>
  </div>
 </div>
 const status={ringing:'Sună…',connecting:'Se conectează…',active:call.startedAt?duration(Math.floor((Date.now()-call.startedAt)/1000)):'În apel',ended:call.reason}[call.phase]
 const targets=users.filter(u=>u.id!==me.id&&u.id!==call.peer&&talks(u)&&online.includes(u.id))
 const showVideo=call.video&&call.phase!=='ended'
 return <div className={'call-window'+(call.video?' video':'')+(call.phase==='ended'?' ended':'')} role="dialog" aria-label={'Apel cu '+peer.name}>
  <div className="call-stage">
   {showVideo&&call.remote&&!call.remoteCameraOff?<Stream stream={call.remote} className="call-remote"/>:
    <div className="call-portrait"><Person user={peer} size={92}/>{call.remote&&<Stream stream={call.remote} className="call-hidden"/>}</div>}
   {showVideo&&call.local&&<Stream stream={call.local} muted className={'call-local'+(call.cameraOff?' off':'')}/>}
   <div className="call-caption">
    <strong>{peer.name}</strong>
    <span>{status}{call.unstable&&call.phase==='active'?' · semnal slab':''}</span>
    {by&&<small>Transferat de {by}</small>}
    {call.simulated&&call.phase!=='ended'&&<small>{call.simulated==='camera'?'Cameră simulată: camera nu este disponibilă':'Cameră și microfon simulate'}</small>}
   </div>
  </div>
  {picking&&<div className="call-transfer">
   <div className="between"><strong>Transferă apelul către</strong><button className="comms-icon" aria-label="Închide" onClick={()=>setPicking(false)}><X size={18}/></button></div>
   <p>{peer.name.split(' ')[0]} va vorbi direct cu persoana aleasă. Tu ieși din apel.</p>
   {targets.map(u=><button key={u.id} className="comms-row" onClick={()=>transfer(u.id)}><Person user={u} online/><span className="grow"><strong>{u.name}</strong><small>{u.team||roleLabel[u.role]}</small></span><PhoneForwarded size={17}/></button>)}
   {!targets.length&&<p className="comms-empty">Niciun alt coleg conectat acum.</p>}
  </div>}
  {call.phase==='ended'?<div className="call-controls"><button className="call-pill" onClick={dismiss}>Închide</button></div>:
  <div className="call-controls">
   <button className="call-round" aria-pressed={call.muted} onClick={toggleMute} aria-label={call.muted?'Pornește microfonul':'Oprește microfonul'}>{call.muted?<MicOff size={20}/>:<Mic size={20}/>}</button>
   {call.video&&<button className="call-round" aria-pressed={call.cameraOff} onClick={toggleCamera} aria-label={call.cameraOff?'Pornește camera':'Oprește camera'}>{call.cameraOff?<VideoOff size={20}/>:<Video size={20}/>}</button>}
   {isManager(me)&&<button className="call-round" disabled={call.phase!=='active'} aria-pressed={picking} onClick={()=>setPicking(!picking)} aria-label="Transferă apelul" title="Transferă apelul"><PhoneForwarded size={20}/></button>}
   <button className="call-round decline" onClick={hangup} aria-label="Închide apelul"><PhoneOff size={22}/></button>
  </div>}
 </div>
}
