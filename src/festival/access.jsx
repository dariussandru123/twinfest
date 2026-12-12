import React,{useState} from 'react'
import {useUI,Wordmark,Button} from './ui'

const common=['acasa','program','live','camere','alerte','raport']
const planning=['simulare','scenarii']
export const roles={
 admin:{name:'Administrator',description:'Acces complet, inclusiv configurarea evenimentului și gestionarea echipei.',grants:[...common,...planning,'configurare','teren','echipa','editProgram','editAlerts','editCameras']},
 coordinator:{name:'Coordonator teren',description:'Editează harta și programul, testează scenarii și gestionează alertele.',grants:[...common,...planning,'teren','editProgram','editAlerts']},
 operator:{name:'Operator',description:'Monitorizează camerele și publicul, atribuie și rezolvă alerte.',grants:[...common,'editAlerts']},
 analyst:{name:'Analist',description:'Compară scenarii, rulează simulări și consultă rapoarte. Fără modificări operaționale.',grants:[...common,...planning]}
}
export const accounts=[
 {id:'mara',name:'Mara Ionescu',role:'admin'},
 {id:'andrei',name:'Andrei Pavel',role:'coordinator'},
 {id:'daria',name:'Daria Petre',role:'operator'},
 {id:'luca',name:'Luca Mureșan',role:'analyst'}
]
export const initials=name=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()
export const allows=(user,grant)=>!!user&&roles[user.role]?.grants.includes(grant)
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
   <div className="login-cover">
    <Wordmark/>
    <div><strong>Festival Twin</strong><span>Costinești, România</span></div>
   </div>
   <div className="login-side">
    <div className="login-bar"><b>Festival Twin</b>{theme}</div>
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

export function MemberForm({member}){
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
   {Object.entries(roles).map(([id,r])=><option key={id} value={id}>{r.name}</option>)}
  </select></label>
  <p>{roles[role].description}</p>
  <p>Profilul este disponibil doar în această filă. Nu se trimite nicio invitație.</p>
  <Button variant="primary" disabled={!clean||duplicate}>Salvează profilul</Button>
 </form>
}
