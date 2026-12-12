import React,{useMemo,useState} from 'react'
import {Check,Plus,Save,X} from 'lucide-react'
import {Atlas} from '../signs'
import {Button,IconButton,Select,useUI,fmt,time,dayNames} from './ui'
import {useForecast} from './use-forecast'

export const presets=[
 {id:0,name:'Program decalat',description:'Un concert se mută cu 15 minute într-un interval liber.'},
 {id:1,name:'Public +20%',description:'Numărul de participanți crește cu 20% pentru ziua aleasă.'},
 {id:2,name:'Ploaie de la 22:00',description:'Publicul petrece mai puțin timp la scene. O parte pleacă mai devreme.'},
 {id:3,name:'Acces eșalonat',description:'O parte din sosiri se amână cu 10 minute. Orarul trenurilor se păstrează.'}
]

function metrics({attendance,frames}){
 const peak=accept=>Math.max(0,...frames.flatMap(f=>f.zones.filter(z=>accept(z.index)).map(z=>z.v)))
 // Count each minute only once, even if several areas are full.
 const busy=frames.slice(1).reduce((sum,f,i)=>sum+(frames[i].zones.some(z=>z.n>=z.cap)?f.minute-frames[i].minute:0),0)
 return [attendance,Math.max(...frames.map(f=>f.total)),peak(i=>i<3),peak(i=>i===4),peak(i=>i===5),busy]
}
function comparePlans(base,after){
 let largest=0,change
 after.frames.forEach(({minute,zones},i)=>zones.forEach((zone,j)=>{
   const initial=base.frames[i].zones[j],delta=Math.abs(zone.v-initial.v)
   if(delta>largest){largest=delta;change={minute,initial,zone}}
 }))
 return {before:metrics(base),result:metrics(after),change}
}

export function ScenarioPanel({program,preview,close}){
 const {scenario=0,setScenario,simDay,slots,variants=[],setVariants,saved=[],setSaved,notify}=useUI()
 const [creating,create]=useState(false)
 const options=[...presets,...variants],choice=options[scenario]||presets[0]
 const base=useForecast(-1,program),after=useForecast(choice.id,program)
 const {before,result,change}=useMemo(()=>comparePlans(base,after),[base,after])
 const key=simDay+'-'+scenario,marked=saved.includes(key)
 const labels=['Participanți în ziua aleasă','Public simultan maxim',slots.slice(0,3).some(Boolean)&&'Ocupare maximă la scene',slots[4],slots[5],'La capacitate sau peste']
 const shift=after.shifted
 const explanation=choice.id!==0?choice.description:shift?shift.name+' începe la '+time(shift.start)+' și se termină la '+time(shift.end)+'.':'Nu există un interval liber pentru decalare.'
 function add(e){
  e.preventDefault()
  const name=e.currentTarget.elements.namedItem('name').value.trim()
  if(!name)return
  setVariants([...variants,{...choice,name}])
  setScenario(options.length)
  create(false)
 }
 return <aside className="scenario-panel" id="sim-scenarios" aria-label="Compară scenarii">
  <div className="between">
   <h2>Compară scenarii</h2>
   <IconButton label="Închide comparația" icon={X} onClick={close}/>
  </div>
  <div className="scenario-pick">
   <Select label="Scenariu" options={options.map(o=>o.name)} value={scenario} onChange={v=>setScenario(+v)}/>
   <IconButton icon={Plus} label="Scenariu nou" aria-expanded={creating} onClick={()=>create(!creating)}/>
  </div>
  {creating&&<form onSubmit={add}>
   <label className="field">Denumirea variantei<input name="name" required maxLength={45} defaultValue="Variantă nouă"/></label>
   <p>Varianta va folosi aceleași condiții ca „{choice.name}”.</p>
   <div className="row"><Button>Adaugă</Button><button type="button" className="link" onClick={()=>create(false)}>Renunță</button></div>
  </form>}
  <p>{explanation}</p>
  <table>
   <caption>{dayNames[simDay]} · {time(base.open)} – {time(base.close)}</caption>
   <thead><tr><th>Estimări</th><th>Plan inițial</th><th>Scenariu</th></tr></thead>
   <tbody>{labels.map((label,i)=>{
    if(!label)return null
    const unit=['','','%','%','%',' min'][i]
    const d=result[i]-before[i]
    return <tr key={i}>
     <th scope="row">{label}</th>
     <td>{fmt(before[i])}{unit}</td>
     <td>{fmt(result[i])}{unit}{d!==0&&<small>{d>0?'+':''}{fmt(d)}{unit==='%'?' pp':unit}</small>}</td>
    </tr>
   })}</tbody>
  </table>
  {change&&<p>Diferența cea mai mare apare la <strong>{time(change.minute)}</strong> în zona {change.zone.name}. Ocuparea trece de la {change.initial.v}% la {change.zone.v}%.</p>}
  <div className="scenario-buttons">
   <Button variant="primary" icon={Atlas} onClick={()=>preview(choice,change)}>Vezi pe hartă</Button>
   <Button disabled={marked} icon={marked?Check:Save} onClick={()=>{setSaved([...saved,key]);notify('Scenariu marcat pentru '+dayNames[simDay].toLowerCase())}}>{marked?'Salvat':'Salvează varianta'}</Button>
  </div>
 </aside>
}
