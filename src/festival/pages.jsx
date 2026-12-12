import {roles,initials} from './access'
import {Lineup as CalendarDays,Crew as Users,Bus,Stage as Music,Camera as Video,Alert as Bell,ImportFile as Upload,Command,Atlas as Map} from '../signs'
import React,{useState} from 'react'
import {Plus,MapPin,Check,CheckCircle2,Save,CalendarClock,CloudRain,Clock,UserPlus,Settings,AlertTriangle,ChevronRight,Download,Eraser,Search,Loader2,X,Star,Sparkles} from 'lucide-react'
import {clock,capacities} from './monitoring'
import {useUI,Photo,Panel,Button,Tabs,Head,Tag,Alerts,Bar,Avatar,colors,dayNames,now,liveDay,fmt,time} from './ui'
import {placed,planningScore,toCSV,crowds,attendance,minutes,tier,tiers,isEvent} from './lineup'
import {download} from './program'
import {useScheduleDrag,pinned} from './schedule'
export function Field({label,...props}){return <label className="field">{label}<input {...props}/></label>}
export const setupSections=['Eveniment','Participanți','Teren','Program și artiști','Acces și transport','Camere și dronă','Limite și alerte','Echipă']
export const setupFields=[
 [['Numele festivalului','name'],['Locație','place'],['Perioada','dates'],['Ora deschiderii','open'],['Ora închiderii','close']],
 [['Participanți estimați','total'],['Ziua 1 · participanți','day1'],['Ziua 2 · participanți','day2'],['Ziua 3 · participanți','day3']],
 [],[],[['Locuri de parcare','6200'],['Linii de autobuz','4'],['Interval de sosire','15 min'],['Poartă principală','Poarta Acces 1']],
 [],[['Scenă · ocupare','100%'],['Zonă de așteptare · ocupare','80%'],['Canal de notificare','În aplicație'],['Responsabil','Dispecerat']],[]]
export function Setup(){
 const {go,open,event,setEvent,notify,plan,monitor,members,config:progress,setConfig}=useUI()
 const {step,details}=progress
 const change=step=>setConfig(prev=>({...prev,step}))
 const count=kind=>plan.features.filter(f=>f.properties.kind===kind).length
 const target={3:'program',5:'camere',7:'echipa'}[step]
 const title=setupSections[step],stats={2:plan.features.length+' elemente · Scene '+count('stage')+' · Porți '+count('exit'),3:'3 scene demo · 3 zile de festival',5:monitor.sources.length+' surse video · '+monitor.online+' online',7:members.length+' membri în echipa de organizare'}
 function submit(e){
   e.preventDefault()
   const values=Object.fromEntries(new FormData(e.target))
   if(step<2)setEvent({...event,...Object.fromEntries(Object.entries(values).filter(([k])=>k in event))})
   setConfig({details:{...details,...values},step:Math.min(step+1,7)})
   notify('Modificări salvate în sesiunea curentă')
 }
 return <div className="settings-page">
 <div className="settings-title"><h1>Configurare</h1><button className="link" onClick={()=>open('chat',{ask:'Verifică planul festivalului: care sunt cele mai importante trei riscuri și ce recomanzi pentru fiecare?'})}>Verifică planul cu AI</button></div>
 <select className="section-picker" aria-label="Secțiunea de configurat" value={step} onChange={e=>change(Number(e.target.value))}>
   {setupSections.map((t,i)=><option value={i} key={t}>{t}</option>)}
 </select>
 <div className="settings-links" role="group" aria-label="Secțiuni">
   {setupSections.map((t,i)=><button onClick={()=>change(i)} aria-current={step===i?'true':undefined} key={t}>{t}</button>)}
 </div>
 <div className="settings-sheet">
   <section className="settings-section">
    <h2>{step===0?'Datele festivalului':title}</h2>
    <form key={step} onSubmit={submit}>
    {setupFields[step].length>0?<div className={'pair setup-fields '+(step===0?'event-fields':'')}>{setupFields[step].map(([label,key])=>
       <Field key={label} label={label} name={key} required defaultValue={event[key]??details[key]??key} type={['open','close'].includes(key)?'time':'text'}/>)}</div>:
     <div className="settings-target"><h3>{step===2?plan.name:title}</h3><p>{stats[step]}</p>
      {step===2?<><p>Simularea și monitorizarea folosesc versiunea salvată a hărții.</p>
       <div className="row wrap"><Button type="button" onClick={()=>go('teren')}>Deschide Teren GIS ↗</Button>
        <Button type="button" onClick={()=>go('simulare')}>Vezi simularea ↗</Button></div></>:
       <Button type="button" onClick={()=>go(target)}>Deschide secțiunea ↗</Button>}
     </div>}
    <div className="settings-actions">{step>0&&<Button type="button" onClick={()=>change(step-1)}>Înapoi</Button>}
     <Button variant="primary">{step<7?'Salvează și continuă':'Salvează'}</Button></div>
    </form>
   </section>
   <aside className="event-print"><div><strong>{event.name}</strong><span>{event.place}</span><span>{event.dates}</span></div></aside>
 </div></div>
}
function LookupBanner(){
 const {lookup,setLookup}=useUI()
 if(!lookup)return null
 const {running,done,total,found,missing,failed,error}=lookup
 return <div className="lookup panel">{running?<><div className="between"><span className="row"><Loader2 size={16} className="spin"/>Caut datele artiștilor pe Deezer și Last.fm</span><b>{done} / {total}</b></div><Bar val={done/total*100}/></>:
 <div className="between"><span className="row"><Search size={16}/>Date găsite pentru {found} din {total} artiști{missing?' · '+missing+' negăsiți':''}{failed?' · '+failed+' erori':''}</span><button className="iconbtn" aria-label="Închide" onClick={()=>setLookup(null)}><X size={16}/></button></div>}
 {!running&&failed>0&&<p className="red">{error}</p>}</div>
}
export function Lineup(){
 const {shows:sets,setSets,open,go,stages,event,lookup,enrich,notify,can}=useUI(),edit=can('editProgram'),[day,setDay]=useState(liveDay),[tab,setTab]=useState(0)
 const people=React.useMemo(()=>attendance(event),[event])
 const crowd=React.useMemo(()=>crowds(sets,people),[sets,people]),count=r=>crowd.get(r.id)?.count??0
 const rows=sets.filter(r=>r.day===day&&placed(r)).sort((a,b)=>a.start-b.start)
 const waiting=sets.filter(r=>!placed(r)),scheduled=sets.length-waiting.length
 // The grid covers 18:00–03:00 (for editors, the festival hours, so any slot can take a drop) and widens to fit sets outside it.
 const opens=minutes(event.open)??960,closes=minutes(event.close)??1740,movable=edit&&tab===0
 const from=Math.min(edit?Math.floor(opens/60)*60:1080,...rows.map(r=>Math.floor(r.start/60)*60)),to=Math.max(edit?Math.ceil(closes/60)*60:1620,...rows.map(r=>Math.ceil(r.end/60)*60)),span=to-from,hours=span/60
 const {drag,lanes,waiting:waitingZone,scroller,start,clicked}=useScheduleDrag({sets,setSets,day,from,span,open:opens,close:closes,stages,notify,enabled:movable})
 const target=drag?.target,moving=drag?.set
 // While a set is dragged, the ghost shows the estimate for the lineup as it would be after the drop.
 const preview=target?.kind==='lane'&&!target.problem?crowds(sets.map(r=>r.id===target.set.id?target.set:r),people).get(target.set.id):null
 const crowded=rows.filter(r=>count(r)>capacities[r.s])
 const endings=rows.flatMap(a=>rows.filter(b=>b.s>a.s&&Math.abs(a.end-b.end)<=15).map(b=>[a,b]))
 const unknown=sets.filter(r=>r.pop&&!r.pop.found),unchecked=sets.filter(r=>!r.pop&&!isEvent(r))
 const pop=r=>r.pop?.found?r.pop.score:r.pop?'negăsit':planningScore(r)!=null?planningScore(r)+' (manual)':'—'
 const pick=r=>{if(!clicked())open('artist',r)}
 const anchor=React.useRef(null)
 return <><Head title="Programul festivalului" sub={scheduled+' în program'+(waiting.length?' · '+waiting.length+' neprogramați':'')+' · '+stages.length+' scene · '+dayNames[day]}>
 {edit&&<Button icon={Upload} onClick={()=>open('form',{title:'Importă programul (CSV)',wizard:'program'})}>Importă CSV</Button>}
 <Button icon={Download} disabled={!sets.length} onClick={()=>download(event.name+'-program.csv',toCSV(sets,{stages}))}>Exportă</Button>
 {edit&&<><Button icon={Sparkles} onClick={()=>open('moment')}>Adaugă moment</Button><Button variant="primary" icon={Plus} onClick={()=>open('artist')}>Adaugă artist</Button></>}</Head>
 <span ref={anchor} hidden/>
 <LookupBanner/>
 {edit&&!lookup?.running&&unchecked.length>0&&<div className="lookup panel between"><span className="row"><Search size={16}/>{unchecked.length} artiști fără date de popularitate.</span><Button onClick={()=>enrich(unchecked.map(r=>({id:r.id,name:r.name})))}>Caută datele</Button></div>}
 <div className="between wrap"><Tabs values={dayNames} value={day} onChange={setDay}/><Tabs values={['Grilă','Listă']} value={tab} onChange={setTab}/></div>
 {tab===0&&<div className="grid-legend" aria-label="Legendă">
  <span className="muted">Popularitate</span>
  {tiers.map((t,i)=><span key={t.label}><i className={'swatch tier-'+i}/>{t.label}</span>)}
  <span><Star size={13}/>headlinerul zilei</span><span><i className="swatch event tier-2"/>moment special</span>
  <span><AlertTriangle size={13} className="crit"/>peste capacitate</span>
 </div>}
 {movable&&<p className="muted drag-hint">Trage un concert ca să-i schimbi ora sau scena. Pe telefon, ține apăsat, apoi trage.</p>}
 {tab===0&&(rows.length>0||edit)?<div className="panel timeline"><div className="horizontal" ref={scroller}><div className="schedule" style={hours>9?{minWidth:'calc(var(--lane) + '+hours*90+'px)'}:undefined}>
 <div className="slots" style={{gridTemplateColumns:'var(--lane) repeat('+hours+',1fr)'}}><h4>Scenă</h4>{Array.from({length:hours},(_,i)=><span key={i}>{time(from+i*60)}</span>)}</div>
 {stages.map((s,i)=>{const cap=capacities[i]
 return <div className="lane" key={s+i}><div className="scenename"><div className="row"><i style={{background:colors[i]}}/>{s}</div><p>{fmt(cap)} locuri</p></div>
 <div className="tracks" ref={el=>{lanes.current[i]=el}} style={{backgroundSize:100/hours+'% 100%'}}>{rows.filter(f=>f.s===i).map(r=>{const c=crowd.get(r.id),over=count(r)>cap
  return <button key={r.id} className={'show tier-'+tier(r)+(isEvent(r)?' event':'')+(movable?' movable':'')+(moving?.id===r.id?' dragging':'')} title={r.name+(isEvent(r)?' (moment special)':'')+' · '+time(r.start)+' – '+time(r.end)+' · popularitate '+(planningScore(r)??'—')+' · ≈ '+fmt(count(r))+' pers.'+(c?.headliner?' · headlinerul zilei':'')+(over?' · peste capacitate':'')} onPointerDown={e=>start(e,r)} onDragStart={e=>e.preventDefault()} onClick={()=>pick(r)} style={{'--tone':colors[i],left:(r.start-from)/span*100+'%',width:'calc('+(r.end-r.start)/span*100+'% - 5px)'}}>
  <Avatar set={r} size={29}/><strong>{r.name}</strong><small>{time(r.start)} – {time(r.end)}</small>
  {(c?.headliner||over)&&<span className="marks">{c?.headliner&&<Star size={13} aria-label="Headlinerul zilei"/>}{over&&<AlertTriangle size={13} className="crit" aria-label="Peste capacitate"/>}</span>}
  </button>})}
 {target?.kind==='lane'&&target.set.s===i&&<div aria-hidden="true" className={'show ghost'+(target.problem?' bad':'')} style={{'--tone':target.problem||preview?.count>cap?colors[4]:colors[i],left:(target.set.start-from)/span*100+'%',width:'calc('+drag.dur/span*100+'% - 5px)'}}>
 <strong>{target.set.name}</strong><small>{time(target.set.start)} – {time(target.set.end)}</small><small>{target.problem?'Se suprapune':'≈ '+fmt(preview?.count??0)+' pers.'+(preview?.headliner?' · headliner':'')}</small></div>}
 </div>
 </div>})}
 {day===liveDay&&now>=from&&now<=to&&<div className="nowline" style={{left:'calc(var(--lane) + (100% - var(--lane)) * '+(now-from)/span+')'}}><span>{time(now)}</span></div>}</div></div></div>:
 !rows.length?<Panel><div className="empty stack sm"><strong>Nicio reprezentație programată {dayNames[day].split(',')[0].toLowerCase()}.</strong><p>Adaugă un artist sau importă un CSV.</p></div></Panel>:
 <Panel><div className="tablelist five"><div className="tablerow head" aria-hidden="true"><span>Artist</span><span>Scenă</span><span>Ora</span><span>Popularitate</span><span>Public estimat</span></div>{rows.map(r=><button className="tablerow" key={r.id} onClick={()=>open('artist',r)}><div className="row"><Avatar set={r} size={36}/><strong>{r.name}</strong>{isEvent(r)&&<Tag c={colors[3]}>moment</Tag>}{crowd.get(r.id)?.headliner&&<Tag>headliner</Tag>}{r.pop?.approx&&<AlertTriangle size={15} color={colors[2]} aria-label="Potrivire aproximativă"/>}</div><span>{stages[r.s]}</span><span>{time(r.start)} – {time(r.end)}</span><span className="muted row"><i className={'swatch tier-'+tier(r)} style={{'--tone':colors[r.s]}}/>{pop(r)}</span><strong>{fmt(count(r))} pers.</strong></button>)}</div></Panel>}
 {(waiting.length>0||!!moving&&placed(moving))&&<div ref={waitingZone} className={target?.kind==='waiting'?'drop-here':undefined}><Panel title={'Neprogramați · '+waiting.length} sub={movable?'Trage un artist pe o scenă ca să-l programezi, sau un concert aici ca să-l scoți din program.':'Artiști fără zi, scenă sau oră.'}>
 <div className="tablelist five"><div className="tablerow head" aria-hidden="true"><span>Artist</span><span>Zi</span><span>Gen</span><span>Popularitate</span><span/></div>{waiting.map(r=><button className={'tablerow'+(movable?' movable':'')+(moving?.id===r.id?' dragging':'')} key={r.id} onPointerDown={e=>start(e,r)} onDragStart={e=>e.preventDefault()} onClick={()=>pick(r)}><div className="row"><Avatar set={r} size={36}/><strong>{r.name}</strong></div><span>{r.day!=null?dayNames[r.day]:'Fără zi'}</span><span className="muted">{r.genre||'—'}</span><span className="muted">{pop(r)}</span><ChevronRight size={17}/></button>)}</div></Panel></div>}
 {drag&&target?.kind!=='lane'&&<div className="drag-chip" aria-hidden="true" style={pinned(anchor.current,drag.x,drag.y)}>{drag.set.name}{target?.kind==='waiting'&&placed(drag.set)?' · scoate din program':''}</div>}
 <Panel title="Verificări de program" action={can('scenarii')&&<button className="link" onClick={()=>go('scenarii')}>Compară scenarii</button>}>
 {crowded.map(r=><button key={r.id} className="alert" onClick={()=>open('artist',r)}><span className="symbol" style={{'--tone':colors[4]}}><AlertTriangle size={18}/></span><div className="grow"><strong>{r.name} · {stages[r.s]}</strong><p>{crowd.get(r.id)?.headliner?'Headlinerul zilei atrage aproape toți cei '+fmt(people[day])+' de participanți. Zona are '+fmt(capacities[r.s])+' de locuri.':'Publicul estimat ('+fmt(count(r))+') depășește capacitatea zonei la '+time(r.start)+'.'}</p></div><Tag c={colors[4]}>{Math.round(count(r)/capacities[r.s]*100)}%</Tag></button>)}
 {endings.slice(0,3).map(([a,b])=><button key={a.id+b.id} className="alert" disabled={!can('simulare')} onClick={()=>go('simulare')}><span className="symbol" style={{'--tone':colors[2]}}><Clock size={18}/></span><div className="grow"><strong>Finaluri apropiate · {time(a.end)} și {time(b.end)}</strong><p>{a.name} ({stages[a.s]}) și {b.name} ({stages[b.s]}) termină aproape simultan. Publicul se mută în același timp.</p></div><ChevronRight size={17}/></button>)}
 {unknown.length>0&&<div className="alert"><span className="symbol" style={{'--tone':colors[3]}}><Search size={18}/></span><div className="grow"><strong>Date negăsite pentru {unknown.length} artiști</strong><p>{unknown.slice(0,5).map(r=>r.name).join(', ')}{unknown.length>5?'…':''}. Atracția lor este setată manual.</p></div></div>}
 {!crowded.length&&!endings.length&&!unknown.length&&<div className="empty row"><CheckCircle2 size={20}/>Nicio problemă găsită în această zi.</div>}
 </Panel>
 {edit&&sets.length>0&&<div className="row wrap"><Button icon={Eraser} onClick={()=>open('confirm',{require:'editProgram',title:'Golești programul?',text:'Toți cei '+sets.length+' artiști vor fi scoși din program. Exportă CSV înainte dacă vrei o copie.',label:'Golește programul',action:()=>{setSets([]);notify('Program golit')}})}>Golește programul</Button></div>}
 </>
}
export const tests=[
 [CalendarClock,'Decalarea programului','Mută un concert cu 15 minute și păstrează ora headlinerului.',[92,7,1,0]],
 [Users,'Cu 20% mai mult public','Testează un volum mai mare de sosiri la festival.',[134,14,5,32]],
 [CloudRain,'Ploaie de la ora 22:00','O parte din public se mută în spațiile acoperite.',[101,11,4,4]],
 [Bus,'Acces eșalonat','Decalează sosirile grupurilor cu 10 minute.',[105,6,2,7]]]
// Demo comparison values: [occupancy of Scena 01 %, average wait min, active alerts, minutes over capacity].
export const scenarioBase=[112,8,3,12],scenarioMetrics=['Ocupare Scena 01','Așteptare medie','Alerte active','Timp peste capacitate'],scenarioUnits=['%',' min','',' min']
export function Scenarios(){
 const {scenario,setScenario,go,open,notify}=useUI()
 const {variants:extra,setVariants:setExtra,saved,setSaved}=useUI()
 const options=[...tests,...extra],choice=options[scenario]||tests[0],after=choice[3],base=scenarioBase
 const add=t=>{setExtra([...extra,[Command,t,'Exemplu de comparație pentru o modificare de program.',tests[0][3]]]);setScenario(options.length)}
 return <><Head title="Compară scenarii" sub="Ziua 2 · ora 22:30 · valori demonstrative"><Button icon={Plus} onClick={()=>open('scenario',{add})}>Scenariu nou</Button><Button variant="primary" icon={Command} onClick={()=>{setScenario(0);notify('Este selectată propunerea demonstrativă de optimizare')}}>Optimizează cu AI</Button></Head>
 <div className="scenario-grid"><Panel title="Ce se schimbă?"><div className="stack pad-y">{options.map(([Icon,name,description],i)=><button key={name+i} className={'choice '+(choice===options[i]?'selected':'')} onClick={()=>setScenario(i)}><Icon size={20} color={colors[i%4]}/><div><strong>{name}</strong><p>{description}</p></div></button>)}</div></Panel>
 <Panel title={choice[1]} action={<Tag>Estimare</Tag>}><div className="compare-legend row"><span>Plan inițial</span><span>Scenariu</span></div>
 {scenarioMetrics.map((k,i)=>{
 const unit=scenarioUnits[i],max=[150,18,6,40][i],d=+(after[i]-base[i]).toFixed(2)
 return <div key={k} className="comparison"><div className="between"><strong>{k}</strong><Tag c={!d?'#586a61':d<0?colors[1]:colors[4]}>{(d>0?'+':'')+d.toLocaleString('ro-RO')+(i===0?' pp':unit)}</Tag></div>
 {[base[i],after[i]].map((v,j)=><div key={j} className="row"><Bar c={j?colors[0]:'#687b74'} val={v/max*100}/><b>{v.toLocaleString('ro-RO')}{unit}</b></div>)}</div>})}
 <div className="row wrap"><Button icon={Map} onClick={()=>go('simulare',-2)}>Vezi simularea</Button><Button variant="primary" disabled={saved.includes(choice)} icon={saved.includes(choice)?Check:Save} onClick={()=>{setSaved([...saved,choice]);notify('Scenariu marcat în această previzualizare')}}>{saved.includes(choice)?'Salvat':'Salvează varianta'}</Button></div>
 </Panel></div></>
}
export function AlertPage(){
 const {status,active,open,monitor,issues,can}=useUI(),[tab,pick]=useState(0)
 const list=[active,issues.filter(a=>status[a.id]?.state==='În lucru'),issues.filter(a=>status[a.id]?.state==='Rezolvată'),issues][tab]
 return <><Head title="Centrul de alerte" sub={'Ziua 2 · '+clock(monitor.at)+' · Monitorizare video simulată'}>{can('configurare')&&<Button icon={Settings} onClick={()=>open('form',{title:'Preferințe alerte',fields:[['Ocupare scenă','100%'],['Ocupare zonă de așteptare','80%'],['Cadru expirat după','15 s'],['Destinatar','Dispecerat']]})}>Preferințe</Button>}</Head>
 <Tabs values={['Active ('+active.length+')','În lucru','Rezolvate','Toate']} value={tab} onChange={pick}/>
 <Panel title="Jurnal de alerte"><Alerts data={list}/></Panel><Panel title="Surse monitorizate"><div className="pair pad-y">{['Ocuparea zonelor','Zonele de așteptare','Conexiuni video','Acoperirea sectoarelor'].map(t=><div key={t} className="choice"><CheckCircle2 size={18} color={colors[1]}/>{t}</div>)}</div></Panel></>
}
export {Cameras} from './monitor'
export function Team(){
 const {members,open,event,user}=useUI()
 return <><Head title="Echipa festivalului" sub={members.length+' membri · '+event.name}>
  <Button icon={UserPlus} variant="primary" onClick={()=>open('member')}>Adaugă membru</Button>
 </Head>
 <Panel title="Membri și permisiuni">{members.map(m=>
  <button key={m.id} className="alert" onClick={()=>m.id===user.id?open('profile'):open('member',m)}>
   <span className="demo-avatar">{initials(m.name)}</span>
   <div className="grow"><strong>{m.name}{user.id===m.id?' (tu)':''}</strong><p>{roles[m.role].name}</p></div>
   <span className="link">{user.id===m.id?'Profilul meu':'Editează'}</span>
  </button>)}</Panel></>
}
export {Reports} from './analytics'
