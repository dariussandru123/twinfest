import React,{useState} from 'react'
import {Pencil,Plus,Trash2} from 'lucide-react'
import {useUI,Button,IconButton,Select,dayNames,time} from './ui'
import {minutes,uid} from './lineup'
import {passage,overlaps,saveTrains,railFocus} from './trains.js'
import {LaneEditor} from './lane-editor'
import './trains.css'

const byTime=(a,b)=>a.day-b.day||minutes(a.time)-minutes(b.time)
const outside=(train,event)=>!overlaps(passage(train),minutes(event.open),minutes(event.close))

function TrainTime({minute}){
 return <time>{time(minute)}{minute>=1440&&<sup aria-label="a doua zi">+1</sup>}</time>
}

function TrainForm({initial,save,cancel}){
 const {event,trains}=useUI()
 const [draft,setDraft]=useState(initial)
 const [error,setError]=useState('')
 function change(e){
  const {name,value}=e.target
  setDraft({...draft,[name]:['day','before','after'].includes(name)&&value!==''?Number(value):value})
  setError('')
 }
 function submit(e){
  e.preventDefault()
  const train={...draft,name:draft.name.trim()}
  if(!train.name)return setError('Completează numele trenului.')
  if(trains.some(t=>t.id!==train.id&&t.day===train.day&&t.time===train.time&&t.name.toLowerCase()===train.name.toLowerCase()))
    return setError('Trenul este deja în orar la această oră.')
  save(train)
 }
 return <form className="train-form stack" onSubmit={submit}>
  <h2>{initial.id?'Editează trenul':'Adaugă tren'}</h2>
  <label className="field">Denumirea trenului<input autoFocus name="name" value={draft.name} onChange={change} placeholder="T101 · București Nord" required/></label>
  <div className="pair">
   <label className="field">Ziua festivalului<select name="day" value={draft.day} onChange={change}>
    {dayNames.map((day,i)=><option value={i} key={i}>{day}</option>)}
   </select></label>
   <label className="field">Ora trecerii<input type="time" name="time" value={draft.time} onChange={change} required/></label>
   <label className="field">Închidere înainte de trecere (min)<input type="number" name="before" min="1" max="15" step="1" value={draft.before} onChange={change} required/></label>
   <label className="field">Redeschidere după trecere (min)<input type="number" name="after" min="1" max="15" step="1" value={draft.after} onChange={change} required/></label>
  </div>
  {draft.time&&<p>Bariera rămâne coborâtă între <TrainTime minute={passage(draft).start}/> și <TrainTime minute={passage(draft).end}/>.
   {outside(draft,event)&&<span className="red"> În afara programului festivalului.</span>}
  </p>}
  {error&&<p role="alert" className="red">{error}</p>}
  <div className="between wrap"><Button type="button" onClick={cancel}>Renunță</Button><Button variant="primary">Salvează trenul</Button></div>
 </form>
}

export function TrainSchedule(){
 const {trains,setTrains,simDay,setSimDay,event,simulate,notify,open}=useUI()
 const [editing,edit]=useState(null)
 const rows=trains.filter(t=>t.day===simDay).sort(byTime)
 function commit(next){
  const saved=saveTrains(next)
  setTrains(next)
  notify(saved?'Orarul trenurilor a fost salvat':'Stocarea locală nu este disponibilă. Orarul se păstrează doar în sesiunea curentă.')
 }
 function save(train){
  const next=train.id?trains.map(t=>t.id===train.id?train:t):[...trains,{...train,id:uid()}]
  commit(next.sort(byTime))
  setSimDay(train.day)
  edit(null)
 }
 function remove(train){
  open('confirm',{require:'configurare',title:'Ștergi trenul din orar?',label:'Șterge trenul',
   text:train.name+' · '+dayNames[train.day]+' · '+train.time,
   action:()=>commit(trains.filter(t=>t.id!==train.id))})
 }
 return <><LaneEditor/><section className="settings-section train-schedule">
  {editing?<TrainForm initial={editing} save={save} cancel={()=>edit(null)}/>:<>
   <div className="between wrap">
    <h2>Orarul trenurilor</h2>
    <Button icon={Plus} onClick={()=>edit({day:simDay,name:'',time:'',before:2,after:1})}>Adaugă tren</Button>
   </div>
   <p>Trenurile trec fără oprire prin dreptul festivalului. Bariera blochează traversarea pietonală. Intervalele care se suprapun sunt unite în simulare.</p>
   <div className="between wrap">
    <Select label="Ziua trenurilor" options={dayNames} value={simDay} onChange={v=>setSimDay(Number(v))}/>
    <button className="link" onClick={()=>simulate(simDay,minutes(event.open))}>Vezi simularea ↗</button>
   </div>
   {rows.length?<table aria-label={'Trenuri · '+dayNames[simDay]}>
    <thead><tr><th>Gară</th><th>Tren</th><th>Poartă</th><th>Public</th><th aria-label="Acțiuni"/></tr></thead>
    <tbody>{rows.map(train=>{
     const label=train.name+' · '+train.time
     const {start,end}=passage(train)
     const skip=outside(train,event)
     const range=<><TrainTime minute={start}/> – <TrainTime minute={end}/></>
     const preview=skip?range:<button className="gate-preview" title="Vezi bariera în simulare" aria-label={'Vezi bariera pentru '+label} onClick={()=>simulate(train.day,Math.max(minutes(event.open),start),railFocus)}>{range}</button>
     return <tr key={train.id}>
      <td><TrainTime minute={minutes(train.time)}/></td>
      <td><strong>{train.name}</strong><small><span>{preview}</span></small>
       {skip&&<small className="red">În afara programului</small>}</td>
      <td>{preview}</td>
      <td><div className="row"><IconButton icon={Pencil} label={'Editează '+label} onClick={()=>edit(train)}/><IconButton icon={Trash2} label={'Șterge '+label} onClick={()=>remove(train)}/></div></td>
     </tr>
    })}</tbody>
   </table>:<p className="empty">Nu ai trenuri programate în această zi.</p>}
   <small>+1 indică dimineața următoare, până la 06:00. Orele și duratele sunt simulate.</small>
  </>}
 </section></>
}
