import React,{useState} from 'react'
import {MessageCircle,Send,Phone,Video,CheckCircle2,Clock3} from 'lucide-react'
import {useUI,Head,Panel,Button,Tag,colors} from './ui'
import {useComms,Person,Conversations,Thread,CallButtons} from '../comms/ui'
import {startCall} from '../comms/call'
import {sendAlert,nameOf,ALERT_LEVELS,ALERT_TEAMS} from '../comms/client'

export const levelColor={'Critică':colors[4],'Ridicată':colors[2],'Medie':colors[1],'Informare':colors[3]}
const clock=ms=>new Date(ms).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'})

// Control room: who is on the ground, what they are working on, and the conversations.
export function CommsPage(){
 const {users,online,alerts,me}=useComms()
 const [peer,setPeer]=useState(null)
 const staff=users.filter(u=>u.role==='field').sort((a,b)=>online.includes(b.id)-online.includes(a.id)||a.team.localeCompare(b.team,'ro'))
 const working=id=>alerts.filter(a=>a.assignee===id&&a.state==='În lucru')
 const connected=staff.filter(u=>online.includes(u.id)).length
 return <>
  <Head title="Comunicare" sub={connected+' din '+staff.length+' colegi din teren conectați · apeluri directe între browsere, pe acest calculator'}/>
  <Panel title="Personal din teren" sub="Mesaj, apel vocal sau video. În apel poți transfera conversația către un coleg.">
   <div className="crew-grid">
    {staff.map(u=>{
     const busy=working(u.id)
     return <article key={u.id} className="crew-card">
      <div className="row"><Person user={u} online={online.includes(u.id)} size={44}/>
       <div className="grow"><strong>{u.name}</strong><p>{u.team}</p></div></div>
      <p className="crew-status">{!online.includes(u.id)?'Deconectat':busy.length?<><Clock3 size={14}/>În lucru: {busy[0].title}</>:<><CheckCircle2 size={14}/>Disponibil</>}</p>
      <div className="row"><button className="comms-chip" onClick={()=>setPeer(u.id)}><MessageCircle size={16}/>Mesaj</button><CallButtons peer={u}/></div>
     </article>
    })}
    {!staff.length&&<p className="comms-empty">Niciun cont de teren. Administratorul le adaugă din Echipă.</p>}
   </div>
  </Panel>
  <Panel title="Conversații" className="comms-panel">
   <div className={'comms-split'+(peer?' open':'')}>
    <Conversations active={peer} onOpen={setPeer}/>
    {peer?<Thread peer={peer} onBack={()=>setPeer(null)}/>:<div className="comms-placeholder"><MessageCircle size={28}/><p>Alege o conversație. „Toată echipa” ajunge la toți colegii, din teren și din camera de control.</p></div>}
   </div>
  </Panel>
 </>
}

function Recipient({value,onChange,people=false}){
 const {users,online}=useComms()
 const staff=users.filter(u=>u.role==='field')
 return <label className="field">Destinatar<select className="role-picker" value={value} onChange={e=>onChange(e.target.value)} required>
  <option value="" disabled>{people?'Alege o persoană':'Alege o persoană sau o echipă'}</option>
  <optgroup label="Persoane din teren">{staff.map(u=><option key={u.id} value={'user:'+u.id}>{u.name} · {u.team}{online.includes(u.id)?' · conectat':''}</option>)}</optgroup>
  {!people&&<optgroup label="Echipe">{[...ALERT_TEAMS,'Toată echipa'].map(t=><option key={t} value={'team:'+t}>{t}</option>)}</optgroup>}
 </select></label>
}
const target=value=>value.startsWith('user:')?{assignee:value.slice(5)}:{team:value.slice(5)}

// A new alert written by the control room and sent to someone in the field.
export function SendAlertForm(){
 const {monitor,close,notify}=useUI()
 const [form,setForm]=useState({title:'',desc:'',level:'Ridicată',zone:'-1',to:''})
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const set=key=>e=>setForm({...form,[key]:e.target.value})
 async function submit(e){
  e.preventDefault();setBusy(true);setError('')
  const z=monitor.zones.find(z=>z.index===+form.zone)
  try{
   await sendAlert({title:form.title,desc:form.desc,level:form.level,zone:+form.zone,site:z?.name||'',...target(form.to)})
   close();notify('Alertă trimisă în teren')
  }catch(err){setError(err.message);setBusy(false)}
 }
 return <form className="stack" onSubmit={submit}>
  <label className="field">Titlu<input required maxLength={120} value={form.title} onChange={set('title')} placeholder="Ex.: Persoană rănită lângă bar"/></label>
  <label className="field">Detalii<textarea rows={3} maxLength={2000} value={form.desc} onChange={set('desc')}/></label>
  <div className="pair">
   <label className="field">Nivel<select className="role-picker" value={form.level} onChange={set('level')}>{ALERT_LEVELS.map(l=><option key={l}>{l}</option>)}</select></label>
   <label className="field">Zonă<select className="role-picker" value={form.zone} onChange={set('zone')}><option value="-1">Fără zonă</option>{monitor.zones.map(z=><option key={z.index} value={z.index}>{z.name}</option>)}</select></label>
  </div>
  <Recipient value={form.to} onChange={to=>setForm({...form,to})}/>
  {error&&<p role="alert">{error}</p>}
  <Button variant="primary" icon={Send} disabled={busy}>Trimite alerta</Button>
 </form>
}

// In the alert card, under the team dispatch: send the alert to one person in the field, follow its history and call the assignee.
export function FieldDispatch({issue}){
 const {notify}=useUI()
 const {users,online}=useComms()
 const remote=issue.remote
 const [to,setTo]=useState(remote?.assignee?'user:'+remote.assignee:'')
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function send(){
  setBusy(true);setError('')
  try{
   await sendAlert({key:remote?.key??'sim-'+issue.id,title:issue.title,desc:issue.desc,level:issue.level in levelColor?issue.level:'Ridicată',
    site:issue.site,zone:issue.zone??-1,...target(to)})
   notify('Alertă trimisă · '+nameOf(users,to.slice(5)))
  }catch(err){setError(err.message)}
  setBusy(false)
 }
 const person=remote?.assignee&&users.find(u=>u.id===remote.assignee)
 return <section className="stack field-dispatch" aria-label="Trimite în teren">
  {remote?<div className="between"><h4>În teren</h4><Tag c={remote.state==='Rezolvată'?colors[1]:remote.state==='În lucru'?colors[2]:colors[0]}>{remote.state}</Tag></div>:
   <h4>Sau trimite direct unei persoane</h4>}
  {remote&&<>
   <ol className="dispatch-log">{remote.history.map((h,i)=><li key={i}><time>{clock(h.at)}</time>{nameOf(users,h.by)} · {h.state==='Trimisă'?'trimisă către '+(h.assignee?nameOf(users,h.assignee):h.team):h.state==='În lucru'?'a preluat alerta':'a marcat-o rezolvată'}{h.note?' · '+h.note:''}</li>)}</ol>
   {person&&<div className="row wrap"><button className="comms-chip" disabled={!online.includes(person.id)} onClick={()=>startCall(person.id)}><Phone size={16}/>Sună pe {person.name.split(' ')[0]}</button>
    <button className="comms-chip" disabled={!online.includes(person.id)} onClick={()=>startCall(person.id,{video:true})}><Video size={16}/>Video</button></div>}
  </>}
  {remote?.state!=='Rezolvată'&&<div className="field-dispatch-send">
   <Recipient people value={to} onChange={setTo}/>
   <Button icon={Send} disabled={busy||!to} onClick={send}>{remote?.assignee&&to==='user:'+remote.assignee?'Retrimite':'Trimite persoanei'}</Button>
  </div>}
  {error&&<p role="alert">{error}</p>}
 </section>
}
