import {Focus as ScanLine,ImportFile as Upload,Camera as Video} from '../signs'
import React,{useState} from 'react'
import {CheckCircle2,FileSpreadsheet,Check} from 'lucide-react'
import {Photo,Select,Button,Bar,Tag,Tabs,useUI,colors,artists,time} from './ui'
export function SourceWizard(){
 const {close,notify,monitor}=useUI()
 const [step,choose]=useState(0),[area,select]=useState(0),[mode,change]=useState(0),[name,rename]=useState('Cameră nouă')
 const zones=monitor.zones.length?monitor.zones:[{name:'Zonă exemplu',img:8}]
 const frames=zones.map(z=>z.img),points=[[29,49],[72,49],[91,89],[10,89]]
 return <>
 <div className="between"><strong>{['Sursă și amplasare','Calibrare zonă','Test demonstrativ'][step]}</strong><Tag>Pasul {step+1} din 3</Tag></div>
 <Bar val={(step+1)*100/3}/>
 {!step?<><Tabs values={['Cameră pe stâlp','Dronă']} value={mode} onChange={v=>{change(v);rename(v?'Dronă nouă':'Cameră nouă')}}/>
 <label className="field">Numele sursei<input value={name} onChange={e=>rename(e.target.value)}/></label>
 <div className="stack sm"><label>Zona monitorizată</label><Select label="Zonă" options={zones.map(z=>z.name)} value={area} onChange={v=>select(+v)}/></div>
 <p>Un cadru la {mode?10:5} secunde. Cadrele mai vechi de 15 secunde se exclud automat.</p>
 <div className="row"><Photo i={frames[area]} size={58}/><div><strong>Cadru demonstrativ</strong><p>Previzualizare fără conexiune video.</p></div></div></>:<>
 <div className="camera-view"><Photo i={frames[area]}/><svg className="calibration" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={points.map(p=>p.join(',')).join(' ')} fill="#2f826966" stroke="#154c3b" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg>
 {points.map(([x,y],i)=><span key={i} className="reference" style={{left:x+'%',top:y+'%'}}>{i+1}</span>)}<span className="live">{name}</span></div>
 {step===1?<p>Patru repere delimitează zona de numărare din imagine. Pozițiile afișate sunt ilustrative.</p>:<div className="summary stack"><strong className="row"><CheckCircle2 color={colors[1]} size={18}/>Cadru disponibil · demo</strong><p>Zonă <b>{zones.map(z=>z.name)[area]}</b></p><p>Interval <b>{mode?10:5} s</b></p></div>}</>}
 <div className="between"><Button onClick={()=>step?choose(step-1):close()}>{step?'Înapoi':'Renunță'}</Button><Button disabled={!name.trim()} variant="primary" icon={[ScanLine,Video,Check][step]} onClick={()=>{if(step<2)choose(step+1);else{close();notify('Test demonstrativ încheiat')}}}>{['Vezi calibrarea','Testează sursa','Încheie testul'][step]}</Button></div>
 </>
}
export function ProgramPreview(){
 const {close,shows,stages}=useUI(),[sample,setSample]=useState(false)
 return <><button className="filedrop" onClick={()=>setSample(true)}><FileSpreadsheet size={35} color={colors[0]}/><strong>{sample?'program-ziua-2.csv':'Încearcă fișierul demonstrativ'}</strong><p>Program artiști · CSV sau Excel</p></button>
 {sample?<><div className="between"><strong>Previzualizare</strong><Tag c={colors[1]}>{shows.length} concerte</Tag></div>
 {shows.filter(r=>r.start<=1350&&r.end>1350).map(r=><div key={r.id} className="row"><Photo i={r.a%8} size={38} className="portrait"/><div className="grow"><strong>{artists[r.a]||r.name}</strong><p>{stages[r.s]}</p></div><small>{time(r.start)} – {time(r.end)}</small></div>)}
 <Button icon={Check} variant="primary" onClick={close}>Vezi programul existent</Button></>:<><p>Coloane necesare — artist, scenă, zi, ora de început și ora de sfârșit.</p><Button icon={Upload} variant="primary" onClick={()=>setSample(true)}>Previzualizează exemplul</Button></>}
 </>
}
