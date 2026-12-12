import {MAX_AGE} from './monitoring'
import {frameInterval} from './camera-profile'
import {Focus as ScanLine,Camera as Video} from '../signs'
import React,{useState} from 'react'
import {CheckCircle2,Check} from 'lucide-react'
import {Photo,Select,Button,Bar,Tag,Tabs,useUI,colors} from './ui'
export function SourceWizard(){
 const {close,notify,monitor}=useUI()
 const [step,choose]=useState(0),[area,select]=useState(0),[name,rename]=useState('Cameră nouă')
 const zones=monitor.zones.length?monitor.zones:[{name:'Zonă exemplu',img:8}]
 const frames=zones.map(z=>z.img),points=[[29,49],[72,49],[91,89],[10,89]]
 return <>
 <div className="between"><strong>{['Sursă și amplasare','Calibrare zonă','Test demonstrativ'][step]}</strong><Tag>Pasul {step+1} din 3</Tag></div>
 <Bar val={(step+1)*100/3}/>
 {!step?<><h3>Cameră pe stâlp</h3>
 <label className="field">Numele sursei<input value={name} onChange={e=>rename(e.target.value)}/></label>
 <div className="stack sm"><label>Zona monitorizată</label><Select label="Zonă" options={zones.map(z=>z.name)} value={area} onChange={v=>select(+v)}/></div>
 <p>Camera fixă generează un cadru color la {frameInterval/60} de minute. Drona acoperă deja întregul festival și oferă termoviziune.</p>
 <p>Simulăm separat numărul de persoane. Excludem observațiile mai vechi de {MAX_AGE} secunde.</p>
 <div className="row"><Photo i={frames[area]} size={58}/><div><strong>Cadru demonstrativ</strong><p>Previzualizare fără conexiune video.</p></div></div></>:<>
 <div className="camera-view"><Photo i={frames[area]}/><svg className="calibration" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={points.map(p=>p.join(',')).join(' ')} fill="#2f826966" stroke="#154c3b" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg>
 {points.map(([x,y],i)=><span key={i} className="reference" style={{left:x+'%',top:y+'%'}}>{i+1}</span>)}<span className="live">{name}</span></div>
 {step===1?<p>Patru repere delimitează zona de numărare din imagine. Pozițiile afișate sunt ilustrative.</p>:<div className="summary stack"><strong className="row"><CheckCircle2 color={colors[1]} size={18}/>Cadru disponibil · demo</strong><p>Zonă <b>{zones.map(z=>z.name)[area]}</b></p><p>Interval de generare <b>{frameInterval/60} min</b></p></div>}</>}
 <div className="between"><Button onClick={()=>step?choose(step-1):close()}>{step?'Înapoi':'Renunță'}</Button><Button disabled={!name.trim()} variant="primary" icon={[ScanLine,Video,Check][step]} onClick={()=>{if(step<2)choose(step+1);else{close();notify('Test demonstrativ încheiat')}}}>{['Vezi calibrarea','Testează sursa','Încheie testul'][step]}</Button></div>
 </>
}
