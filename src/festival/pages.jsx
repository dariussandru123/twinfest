import React,{useState} from 'react'
import {Plus,CalendarDays,Users,MapPin,Bus,Music,Video,Bell,Check,CheckCircle2,Save,Upload,CalendarClock,CloudRain,Sparkles,Clock,UserPlus,Settings,AlertTriangle,Map,ChevronRight} from 'lucide-react'
import {clock,capacities} from './monitoring'
import {useUI,Photo,Panel,Button,Tabs,Head,Tag,Alerts,Bar,colors,dayNames,artists,now,fmt,time} from './ui'
export function Field({label,...props}){return <label className="field">{label}<input {...props}/></label>}
const setupSections=[
 [CalendarDays,'Eveniment'],[Users,'Participanți'],[MapPin,'Teren'],[Music,'Program și artiști'],[Bus,'Acces și transport'],[Video,'Camere și dronă'],[Bell,'Limite și alerte'],[Users,'Echipă']
]
const config=[
 [['Numele festivalului','name'],['Locație','place'],['Perioada','dates'],['Ora deschiderii','open'],['Ora închiderii','close']],
 [['Participanți estimați','total'],['Ziua 1 · public estimat','69000'],['Ziua 2 · public estimat','82000'],['Ziua 3 · public estimat','74000']],
 [],[],[['Locuri de parcare','6200'],['Linii de autobuz','4'],['Interval de sosire','15 min'],['Poartă principală','Poarta Acces 1']],
 [],[['Scenă · ocupare','100%'],['Zonă de așteptare · ocupare','80%'],['Canal de notificare','În aplicație'],['Responsabil','Dispecerat']],[]]
export function Setup(){
 const {go,open,event,setEvent,notify,plan,monitor,config:progress,setConfig}=useUI()
 const {step,details,done}=progress
 const change=step=>setConfig(prev=>({...prev,step}))
 const count=kind=>plan.features.filter(f=>f.properties.kind===kind).length
 const target={3:'program',5:'camere',7:'echipa'}[step]
 const title=setupSections[step][1],stats={2:plan.features.length+' elemente · Scene '+count('stage')+' · Porți '+count('exit'),3:'3 scene demo · 3 zile de festival',5:monitor.sources.length+' surse video · '+monitor.online+' online',7:'4 membri în echipa de organizare'}
 function submit(e){
   e.preventDefault()
   const values=Object.fromEntries(new FormData(e.target))
   if(step<2)setEvent({...event,...Object.fromEntries(Object.entries(values).filter(([k])=>k in event))})
   setConfig({details:{...details,...values},done:[...new Set([...done,step])],step:Math.min(step+1,7)})
   notify('Configurație păstrată pentru această previzualizare')
 }
 return <><Head title="Configurare eveniment" sub={event.name+' · '+event.dates}><Button icon={Sparkles} onClick={()=>open('chat')}>Verifică planul cu AI</Button></Head>
 <div className="config-grid"><Panel title="Progres" action={<Tag>{Math.round(done.length/8*100)}%</Tag>}>
 <Bar val={done.length/8*100}/><div className="steps">{setupSections.map(([I,t],i)=><button onClick={()=>change(i)} className={step===i?'selected':''} key={i}><I size={17}/><span className="grow">{t}</span>{done.includes(i)?<CheckCircle2 size={16} color={colors[1]}/>:<span className="ring"/>}</button>)}</div></Panel>
 <Panel title={title} action={<span className="muted">Pasul {step+1} din 8</span>}>
 <form key={step} onSubmit={submit} className="stack pad-y">
 {step===0&&<div className="mini-cover"><h2>{event.name}</h2><p>{event.place}</p></div>}
 {config[step].length>0?<div className="pair">{config[step].map(([label,key],i)=><Field key={label} label={label} name={key} required defaultValue={event[key]??details[key]??key} type={['open','close'].includes(key)?'time':'text'}/>)}</div>:
 <div className="summary stack"><div className="row"><Photo i={{2:14,3:0,5:8,7:5}[step]} size={58}/><div><h3>{step===2?plan.name:title}</h3><p>{stats[step]}</p></div></div>
 {step===2?<><p>Importă sau ajustează planul în Teren GIS. Simularea și monitorizarea folosesc versiunea salvată.</p><div className="row wrap"><Button type="button" variant="primary" icon={Map} onClick={()=>go('teren')}>Deschide Teren GIS</Button><Button type="button" onClick={()=>go('simulare')}>Vezi simularea</Button></div></>:<Button type="button" onClick={()=>go(target)}>Deschide secțiunea</Button>}</div>}
 <div className="row wrap"><Button type="button" onClick={()=>change(Math.max(0,step-1))} disabled={!step}>Înapoi</Button><Button icon={Save} variant="primary">{step<7?'Salvează și continuă':'Salvează'}</Button></div></form></Panel></div></>
}
export function Lineup(){
 const {shows,open,go,stages}=useUI(),[day,setDay]=useState(1),[tab,setTab]=useState(0)
 const rows=shows.map(r=>({...r,a:r.a>=8?r.a:r.a+[8,0,16][day]})).sort((a,b)=>a.start-b.start)
 return <><Head title="Programul festivalului" sub={rows.length+' concerte · 3 scene · '+dayNames[day]}>
 <Button icon={Upload} onClick={()=>open('form',{title:'Importă programul',wizard:'program'})}>Importă</Button>
 <Button variant="primary" icon={Plus} onClick={()=>open('artist')}>Adaugă artist</Button></Head>
 <div className="between wrap"><Tabs values={dayNames} value={day} onChange={setDay}/><Tabs values={['Grilă','Listă']} value={tab} onChange={setTab}/></div>
 {!tab?<div className="panel timeline"><div className="horizontal"><div className="schedule">
 <div className="slots"><h4>Scenă</h4>{Array.from({length:9},(_,i)=><span key={i}>{time(1080+i*60)}</span>)}</div>
 {stages.map((s,i)=><div className="lane" key={s}><div className="scenename"><div className="row"><i style={{background:colors[i]}}/>{s}</div><p>{fmt(capacities[i])} locuri</p></div>
 <div className="tracks">{rows.filter(f=>f.s===i).map(r=><button key={r.id} className="show" onClick={()=>open('artist',r)} style={{'--tone':r.count>capacities[i]?colors[4]:colors[i],left:(r.start-1080)/5.4+'%',width:'calc('+(r.end-r.start)/5.4+'% - 5px)'}}>
 <Photo i={r.a%8} size={29} className="portrait"/><strong>{artists[r.a]||r.name}</strong><small>{time(r.start)} – {time(r.end)}</small>
 </button>)}</div></div>)}
 {day===1&&<div className="nowline"><span>22:30</span></div>}</div></div></div>:
 <Panel><div className="tablelist">{rows.map(r=><button className="tablerow" key={r.id} onClick={()=>open('artist',r)}><div className="row"><Photo i={r.a%8} size={36} className="portrait"/><strong>{artists[r.a]||r.name}</strong></div><span>{stages[r.s]}</span><span>{time(r.start)} – {time(r.end)}</span><strong>{fmt(r.count)} pers.</strong></button>)}</div></Panel>}
 <Panel title="Verificări de program" action={<button className="link" onClick={()=>go('scenarii')}>Compară scenarii</button>}>
 {rows.filter(r=>r.count>capacities[r.s]).map(r=><button key={r.id} className="alert" onClick={()=>open('artist',r)}><span className="symbol" style={{'--tone':colors[4]}}><AlertTriangle size={18}/></span><div className="grow"><strong>{artists[r.a]||r.name} · {stages[r.s]}</strong><p>Publicul estimat depășește capacitatea zonei la {time(r.start)}.</p></div><Tag c={colors[4]}>{Math.round(r.count/capacities[r.s]*100)}%</Tag></button>)}
 <button className="alert" onClick={()=>go('simulare')}><span className="symbol" style={{'--tone':colors[2]}}><Clock size={18}/></span><div className="grow"><strong>Finaluri apropiate · 23:00 și 23:15</strong><p>Vezi cum se schimbă distribuția publicului între concerte.</p></div><ChevronRight size={17}/></button>
 </Panel></>
}
const tests=[
 [CalendarClock,'Decalarea programului','Mută un concert cu 15 minute și păstrează ora headlinerului.',[92,7,1,0]],
 [Users,'Cu 20% mai mult public','Testează un volum mai mare de sosiri la festival.',[134,14,5,32]],
 [CloudRain,'Ploaie de la ora 22:00','O parte din public se mută în spațiile acoperite.',[101,11,4,4]],
 [Bus,'Acces eșalonat','Decalează sosirile grupurilor cu 10 minute.',[105,6,2,7]]]
export function Scenarios(){
 const {scenario,setScenario,go,open,notify}=useUI()
 const {variants:extra,setVariants:setExtra,saved,setSaved}=useUI()
 const options=[...tests,...extra],choice=options[scenario]||tests[0],after=choice[3],base=[112,8,3,12]
 const add=t=>{setExtra([...extra,[Sparkles,t,'Exemplu de comparație pentru o modificare de program.',tests[0][3]]]);setScenario(options.length)}
 return <><Head title="Compară scenarii" sub="Ziua 2 · ora 22:30 · valori demonstrative"><Button icon={Plus} onClick={()=>open('scenario',{add})}>Scenariu nou</Button><Button variant="primary" icon={Sparkles} onClick={()=>{setScenario(0);notify('Este selectată propunerea demonstrativă de optimizare')}}>Optimizează cu AI</Button></Head>
 <div className="scenario-grid"><Panel title="Ce se schimbă?"><div className="stack pad-y">{options.map(([Icon,name,description],i)=><button key={name+i} className={'choice '+(choice===options[i]?'selected':'')} onClick={()=>setScenario(i)}><Icon size={20} color={colors[i%4]}/><div><strong>{name}</strong><p>{description}</p></div></button>)}</div></Panel>
 <Panel title={choice[1]} action={<Tag>Estimare</Tag>}><div className="compare-legend row"><span>Plan inițial</span><span>Scenariu</span></div>
 {['Ocupare Scena 01','Așteptare medie','Alerte active','Timp peste capacitate'].map((k,i)=>{
 const unit=['%',' min','',' min'][i],max=[150,18,6,40][i],d=+(after[i]-base[i]).toFixed(2)
 return <div key={k} className="comparison"><div className="between"><strong>{k}</strong><Tag c={!d?'#b8b7c8':d<0?colors[1]:colors[4]}>{(d>0?'+':'')+d.toLocaleString('ro-RO')+(i===0?' pp':unit)}</Tag></div>
 {[base[i],after[i]].map((v,j)=><div key={j} className="row"><Bar c={j?colors[0]:'#57596c'} val={v/max*100}/><b>{v.toLocaleString('ro-RO')}{unit}</b></div>)}</div>})}
 <div className="row wrap"><Button icon={Map} onClick={()=>go('simulare',-2)}>Vezi simularea</Button><Button variant="primary" disabled={saved.includes(choice)} icon={saved.includes(choice)?Check:Save} onClick={()=>{setSaved([...saved,choice]);notify('Scenariu marcat în această previzualizare')}}>{saved.includes(choice)?'Salvat':'Salvează varianta'}</Button></div>
 </Panel></div></>
}
export function AlertPage(){
 const {status,active,open,monitor,issues}=useUI(),[tab,pick]=useState(0)
 const list=[active,issues.filter(a=>status[a.id]?.state==='În lucru'),issues.filter(a=>status[a.id]?.state==='Rezolvată'),issues][tab]
 return <><Head title="Centrul de alerte" sub={'Ziua 2 · '+clock(monitor.at)+' · Monitorizare video simulată'}><Button icon={Settings} onClick={()=>open('form',{title:'Preferințe alerte',fields:[['Ocupare scenă','100%'],['Ocupare zonă de așteptare','80%'],['Cadru expirat după','15 s'],['Destinatar','Dispecerat']]})}>Preferințe</Button></Head>
 <Tabs values={['Active ('+active.length+')','În lucru','Rezolvate','Toate']} value={tab} onChange={pick}/>
 <Panel title="Jurnal de alerte"><Alerts data={list}/></Panel><Panel title="Surse monitorizate"><div className="pair pad-y">{['Ocuparea zonelor','Zonele de așteptare','Conexiuni video','Acoperirea sectoarelor'].map(t=><div key={t} className="choice"><CheckCircle2 size={18} color={colors[1]}/>{t}</div>)}</div></Panel></>
}
export {Cameras} from './monitor'
export function Team(){
 const {members,setMembers,open,event}=useUI()
 return <><Head title="Echipa festivalului" sub={members.length+' membri · '+event.name}><Button icon={UserPlus} variant="primary" onClick={()=>open('form',{title:'Adaugă un coleg',text:'Cont demonstrativ. Nu se trimite nicio invitație.',fields:[['Nume',''],['Rol','Operator']],save:d=>setMembers([...members,[d[0],d[1],d[0].split(' ').map(s=>s[0]).join('').slice(0,2)]])})}>Adaugă membru</Button></Head><Panel title="Membri și permisiuni">{members.map(([n,r,initials],i)=><button key={i} className="alert" onClick={()=>open('form',{title:n,fields:[['Rol',r]],save:d=>setMembers(members.map((m,j)=>j===i?[n,d[0],initials]:m))})}><span className="initials">{initials}</span><div className="grow"><strong>{n}</strong><p>{r}</p></div><Tag c={colors[1-i%2]}>{i%2?'Invitat':'Activ'}</Tag><Settings size={16}/></button>)}</Panel></>
}
export {Reports} from './analytics'
