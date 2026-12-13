import React,{useState} from 'react'
import {useUI,Button} from './ui'
import {FestivalLogo} from '../FestivalLogo'
import {login as signIn,saveAccount,removeAccount,ALERT_TEAMS} from '../comms/client'
import {useComms} from '../comms/ui'

// Pages per role. Operators work the live event; analysts plan and review it. Admin has everything.
const overview=['acasa']
const lineup=['program']
const live=['live','camere','alerte']
const planning=['simulare','laborator']
// Chat and calls with the field staff need the local server; see `allows` below.
const talk=['comunicare']
export const roles={
 admin:{name:'Administrator',description:'Acces complet, inclusiv configurarea evenimentului și gestionarea echipei.',grants:[...overview,...lineup,...live,...planning,...talk,'configurare','teren','echipa','editProgram','editAlerts','editCameras']},
 coordinator:{name:'Coordonator teren',description:'Editează harta și programul, testează scenarii și gestionează alertele.',grants:[...overview,...lineup,...live,...planning,...talk,'teren','editProgram','editAlerts']},
 operator:{name:'Operator',description:'Monitorizează live camerele și publicul, atribuie și rezolvă alerte, comunică cu echipa din teren.',grants:[...live,...talk,'editAlerts']},
 analyst:{name:'Analist',description:'Consultă programul, compară scenarii și rulează simulări paralele. Fără acces la operațiunile live.',grants:[...overview,...lineup,...planning]},
 field:{name:'Personal teren',description:'Primește alerte, discută și răspunde la apeluri din aplicația de teren.',grants:[]}
}
export const accounts=[
 {id:'mara',name:'Mara Ionescu',role:'admin'},
 {id:'andrei',name:'Andrei Pavel',role:'coordinator'},
 {id:'daria',name:'Daria Petre',role:'operator'},
 {id:'luca',name:'Luca Mureșan',role:'analyst'}
]
export const initials=name=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()
export const allows=(user,grant,online=false)=>!!user&&roles[user.role]?.grants.includes(grant)&&(online||!talk.includes(grant))
const rosterKey='festival-twin:demo-roster'
const loginKey='festival-twin:demo-user'
export function readMembers(){
 try{
  const list=JSON.parse(sessionStorage.getItem(rosterKey))
  if(Array.isArray(list)&&list.some(u=>u.role==='admin')&&new Set(list.map(u=>u.id)).size===list.length&&
    list.every(u=>typeof u.name==='string'&&u.name.trim()&&typeof u.id==='string'&&u.id&&Object.hasOwn(roles,u.role)))return list
 }catch{}
 return accounts
}
export function readId(){
 try{return sessionStorage.getItem(loginKey)}catch{return null}
}
export function saveId(id){
 try{if(id)sessionStorage.setItem(loginKey,id);else sessionStorage.removeItem(loginKey)}catch{}
}
export function saveMembers(list){
 try{sessionStorage.setItem(rosterKey,JSON.stringify(list))}catch{}
}

export function Login({members,login,dark,theme}){
 const [selected,select]=useState(members[0].id)
 return <div className="festival" data-theme={dark?'dark':'light'}>
  <main className="demo-login">
   <div className="login-cover"><FestivalLogo/></div>
   <div className="login-side">
    <div className="login-bar">{theme}</div>
    <form onSubmit={e=>{e.preventDefault();login(selected)}}>
     <h1>Alege un profil</h1>
     <p>Acces demo, fără parolă. Poți schimba profilul oricând din meniu.</p>
     <fieldset aria-label="Profiluri demo">{members.map(m=><label key={m.id} className="profile-pick">
      <input type="radio" name="account" value={m.id} checked={selected===m.id} onChange={()=>select(m.id)}/>
      <span className="demo-avatar">{initials(m.name)}</span>
      <span><strong>{m.name}</strong><small>{roles[m.role].name}</small></span>
     </label>)}</fieldset>
     <p className="login-access" aria-live="polite">{roles[members.find(m=>m.id===selected).role].description}</p>
     <Button type="submit" variant="primary">Intră în aplicație</Button>
    </form>
   </div>
  </main>
 </div>
}

// Sign-in with a real account, when the local server runs. The demo accounts are listed to fill the form.
export function ServerLogin({dark,theme}){
 const {server,error:expired}=useComms()
 const accounts=(server?.accounts||[]).filter(a=>a.role!=='field')
 const staff=(server?.accounts||[]).filter(a=>a.role==='field').length
 const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(expired||''),[busy,setBusy]=useState(false)
 async function submit(e){
  e.preventDefault();setBusy(true);setError('')
  try{await signIn(username,password)}catch(err){setError(err.message);setBusy(false)}
 }
 return <div className="festival" data-theme={dark?'dark':'light'}>
  <main className="demo-login">
   <div className="login-cover"><FestivalLogo/></div>
   <div className="login-side">
    <div className="login-bar">{theme}</div>
    <form onSubmit={submit}>
     <h1>Conectare</h1>
     <p>Camera de control. Personalul din teren folosește <a href="/field" target="_blank" rel="noopener">aplicația de teren</a>{staff?' ('+staff+' conturi)':''}.</p>
     <div className="login-fields">
      <label className="field">Utilizator<input autoComplete="username" autoCapitalize="none" required value={username} onChange={e=>setUsername(e.target.value)}/></label>
      <label className="field">Parolă<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
     </div>
     {error&&<p role="alert" className="login-error">{error}</p>}
     <Button type="submit" variant="primary" disabled={busy}>{busy?'Se conectează…':'Intră în aplicație'}</Button>
     {accounts.length>0&&<><p className="login-access">Conturi demo · parola <b>{server.demoPassword}</b></p>
     <fieldset aria-label="Conturi demo">{accounts.map(a=><button type="button" key={a.username} className="profile-pick" onClick={()=>{setUsername(a.username);setPassword(server.demoPassword)}}>
      <span className="demo-avatar">{initials(a.name)}</span>
      <span><strong>{a.name}</strong><small>{roles[a.role]?.name} · {a.username}</small></span>
     </button>)}</fieldset></>}
    </form>
   </div>
  </main>
 </div>
}

// Accounts on the local server: the admin sets the username, password and, for field staff, the team.
function AccountForm({member}){
 const {close,notify,user}=useUI()
 const [form,setForm]=useState({name:member?.name||'',username:member?.username||'',role:member?.role||'field',team:member?.team||ALERT_TEAMS[0],password:''})
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const set=key=>e=>setForm({...form,[key]:e.target.value})
 const self=member?.id===user.id
 async function save(e){
  e.preventDefault();setBusy(true);setError('')
  try{
   await saveAccount({...form,team:form.role==='analyst'?null:form.team,password:form.password||undefined},member?.id)
   close();notify(member?'Cont actualizat':'Cont creat. '+form.name.split(' ')[0]+' se poate conecta acum.')
  }catch(err){setError(err.message);setBusy(false)}
 }
 async function remove(){
  setBusy(true)
  try{await removeAccount(member.id);close();notify('Cont șters')}catch(err){setError(err.message);setBusy(false)}
 }
 return <form className="stack" onSubmit={save}>
  <label className="field">Nume<input required maxLength={54} value={form.name} onChange={set('name')}/></label>
  <label className="field">Utilizator<input required maxLength={32} pattern="[a-z0-9._\-]{2,32}" title="Litere mici, cifre, punct sau cratimă" autoCapitalize="none" value={form.username} onChange={e=>setForm({...form,username:e.target.value.toLowerCase()})}/></label>
  <label className="field">{member?'Parolă nouă (opțional)':'Parolă'}<input type="password" autoComplete="new-password" minLength={6} required={!member} value={form.password} onChange={set('password')}/></label>
  <label className="field">Rol<select className="role-picker" disabled={self} value={form.role} onChange={set('role')}>
   {Object.entries(roles).map(([id,r])=><option key={id} value={id}>{r.name}</option>)}
  </select></label>
  <p>{roles[form.role].description}</p>
  {form.role!=='analyst'&&<label className="field">Echipă<select className="role-picker" value={form.team} onChange={set('team')}>
   {ALERT_TEAMS.map(t=><option key={t}>{t}</option>)}
  </select></label>}
  {form.role==='field'&&<p>Se conectează din aplicația de teren, la adresa /field.</p>}
  {error&&<p role="alert">{error}</p>}
  <Button variant="primary" disabled={busy}>{member?'Salvează contul':'Creează contul'}</Button>
  {member&&!self&&<Button type="button" variant="danger" disabled={busy} onClick={remove}>Șterge contul</Button>}
 </form>
}

export function MemberForm({member}){
 const {online}=useUI()
 return online?<AccountForm member={member}/>:<DemoMemberForm member={member}/>
}
function DemoMemberForm({member}){
 const {members,setMembers,close,notify,user}=useUI()
 const [name,setName]=useState(member?.name||''),[role,setRole]=useState(member?.role||'operator')
 const clean=name.trim().replace(/\s+/g,' ')
 const duplicate=members.some(m=>m.id!==member?.id&&m.name.toLowerCase()===clean.toLowerCase())
 function save(e){
  e.preventDefault()
  if(!clean||duplicate||member?.id===user.id)return
  const next=member?members.map(m=>m.id===member.id?{...m,name:clean,role}:m):[...members,{id:crypto.randomUUID(),name:clean,role}]
  saveMembers(next);setMembers(next);close();notify('Profil disponibil la conectarea demo')
 }
 return <form className="stack" onSubmit={save}>
  <label className="field">Nume<input required maxLength={54} value={name} onChange={e=>setName(e.target.value)}/></label>
  {duplicate&&<p role="alert">Există deja un profil cu acest nume.</p>}
  <label className="field">Rol<select className="role-picker" value={role} onChange={e=>setRole(e.target.value)}>
   {Object.entries(roles).filter(([id])=>id!=='field').map(([id,r])=><option key={id} value={id}>{r.name}</option>)}
  </select></label>
  <p>{roles[role].description}</p>
  <p>Profilul este disponibil doar în această filă. Nu se trimite nicio invitație.</p>
  <Button variant="primary" disabled={!clean||duplicate}>Salvează profilul</Button>
 </form>
}
