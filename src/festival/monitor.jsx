import {Crew as Users,Camera as Video,Focus as ScanLine,Alert as Bell,Broadcast as Radio,Atlas as Map} from '../signs'
import React,{useId,useMemo,useState} from 'react'
import {Plus,Info,ChevronRight} from 'lucide-react'
import {useUI,fmt,colors,Button,Select,Tag,Head,Panel,Tabs,Bar,Photo,Stages,Alerts} from './ui'
import {clock,historyFor,MAX_AGE,STEP} from './monitoring'

const windows=[5,15,60]
const count=n=>n==null?'—':'≈ '+fmt(n)
export function CrowdMetrics(){
 const {monitor,go,active}=useUI()
 const {covered,zones,online,total,sources}=monitor
 const drones=sources.filter(s=>s.drone&&s.online).length
 const timeline=useMemo(()=>historyFor(monitor,5),[monitor])
 const diff=total==null?0:total-timeline[0].total
 const metrics=[
   [Users,'Public estimat',count(total),'',total==null?'Fără date':(diff>0?'+':'')+fmt(diff)+' în 5 min','live',colors[0]],
   [Video,'Surse online',online,'/ '+sources.length,(online-drones)+' fixe · '+drones+(drones===1?' dronă':' drone'),'camere',colors[1]],
   [ScanLine,'Zone acoperite',covered.length,'/ '+zones.length,!zones.length?'Fără zone':zones.length===covered.length?'Acoperire completă':(zones.length-covered.length)+' fără semnal','raport',colors[3]],
   [Bell,'Alerte active',active.length,'',active.length?active.some(a=>a.level==='Critică')?'1 alertă critică':'Fără alerte critice':'Totul la zi','alerte',colors[2]]
 ]
 const series=timeline.map(f=>f.total),min=Math.min(...series),delta=Math.max(1,Math.max(...series)-min)
 return <div className="metrics observed">{metrics.map(([Icon,label,value,unit,note,dest,c],i)=>
  <button className="panel metric" key={dest} onClick={()=>go(dest)} style={{'--tone':c}}>
   <span className="metric-label"><Icon color={c} size={18}/>{label}</span>
   <span className="metric-value">{value} <small>{unit}</small></span>
   <span className="metric-note">{note}</span>
   {!i&&series.length>0?<svg className="spark" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true">
     <polyline points={series.map((v,j)=>j*2+','+(36-(v-min)*31/delta)).join(' ')} stroke={c} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
   </svg>:<div className="indicator" aria-hidden="true">{(i===1?sources:i===2?zones:i===3?active:[]).map((obj,j)=><i key={j} style={{background:i===3?obj.color:(i===1?obj.online:obj.n!=null)?c:colors[4]}}/>)}</div>}
  </button>)}</div>
}
export function CrowdChart({initial=1,home=false}){
 const {monitor,open}=useUI(),[range,select]=useState(initial),[hover,inspect]=useState(null),uid=useId()
 const [area,pickArea]=useState(0),zoneIndex=monitor.covered[area-1]?.index??null
 const samples=useMemo(()=>historyFor(monitor,windows[range],zoneIndex),[monitor,range,zoneIndex])
 const points=samples.map(s=>s.total),max=Math.max(...points),min=Math.min(...points)
 const step=[10,20,50,100,200,500,1000,2000,5000,10000,20000].find(n=>n*3>=max-min)
 const low=Math.max(0,Math.floor(((min+max)/2-2*step)/step+.5)*step),span=step*4
 const x=i=>i/60*100,y=n=>100-100*(n-low)/span
 const line=samples.map(({total},i)=>(i?'L':'M')+x(i)+' '+y(total)).join(' ')
 const index=hover??60,sample=samples[index],tone=colors[0]
 return <Panel className="crowd-panel" title="Evoluția publicului" action={<Select label="Interval de monitorizare" value={range} options={windows.map(m=>'Ultimele '+m+' min')} onChange={v=>select(+v)}/>}>
 {home&&samples.length>0&&<div className="headcount">
   <strong>{fmt(points.at(-1))}</strong><span>persoane estimate</span>
   <small>{points.at(-1)>points[0]?'+':''}{fmt(points.at(-1)-points[0])} în {windows[range]} min</small>
 </div>}
 {!samples.length?<p className="empty">Fără zone cu imagini recente.</p>:<div className="chart-wrap">
  <div className="legend between wrap">
   <span className="video-legend"><i style={{background:tone}}/>Estimare video · {STEP} s
    <Select label="Zonă monitorizată" value={area} options={['Total · '+monitor.covered.length+'/'+monitor.zones.length+' zone',...monitor.covered.map(z=>z.name)]} onChange={v=>pickArea(+v)}/>
   </span>
   <button className="link row" onClick={()=>open('method')}><Info size={14}/>Cum estimăm</button>
  </div>
  <div className="chart">
   {[4,3,2,1,0].map((v,i)=><div className="gridline" key={v} style={{top:i*25+'%'}}><span>{fmt(low+step*v)}</span></div>)}
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={'Public estimat în ultimele '+windows[range]+' minute, de la '+fmt(points[0])+' la '+fmt(points[60])+' persoane'}>
    <defs><linearGradient id={uid} x2="0" y2="1"><stop stopColor={tone} stopOpacity=".4"/><stop offset="1" stopColor={tone} stopOpacity=".02"/></linearGradient></defs>
    <path d={line+'V100H0Z'} fill={'url(#'+uid+')'}/>
    <path d={line} fill="none" stroke={tone} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
   </svg>
   <div className="xaxis">{[0,15,30,45,60].map(i=><span key={i} style={{left:x(i)+'%'}}>{clock(samples[i].t,true)}</span>)}</div>
   <div className="inspect" onPointerLeave={()=>inspect(null)} onPointerMove={e=>{const box=e.currentTarget.getBoundingClientRect();inspect(Math.min(60,Math.max(0,Math.round((e.clientX-box.left)/box.width*60))))}}>
    <div className="cursor-line" style={{left:x(index)+'%','--tone':tone}}>
     <span style={{top:y(sample.total)+'%'}}/><strong className={index<12?'start':index>48?'end':''}>{clock(sample.t)} · {count(sample.total)}</strong>
    </div>
   </div>
  </div>
 </div>}
 </Panel>
}
export function Dashboard(){
 const {go,active,monitor}=useUI()
 const {online,sources,covered,zones}=monitor
 return <div className="overview">
 <div className="overview-title"><h1>Panou general</h1><button className="btn primary" onClick={()=>go('live')}><Radio size={17}/>Monitorizare live</button></div>
 <div className="overview-grid">
  <div className="audience">
   <CrowdChart home/>
   <div className="feed-totals">
    <button onClick={()=>go('camere')}><strong>{online}<small> / {sources.length}</small></strong>Surse online</button>
    <button onClick={()=>go('raport')}><strong>{covered.length}<small> / {zones.length}</small></strong>Zone acoperite</button>
    <button onClick={()=>go('alerte')}><strong>{active.length}</strong>Alerte active</button>
   </div>
  </div>
  <Panel className="on-stage" title="Acum pe scenă" action={<button className="link" onClick={()=>go('program')}>Program</button>}><Stages poster/></Panel>
 </div>
 <div className="overview-grid lower">
 <Panel title="Alerte active" action={<button className="link" onClick={()=>go('alerte')}>Vezi toate</button>}><Alerts compact data={active}/></Panel>
 <Panel title="Ocuparea scenelor" action={<button className="link" onClick={()=>go('live')}>Vezi pe hartă</button>}>
 <div className="stack pad-y">{monitor.covered.filter(z=>z.index<3).map(({index,name,v})=>{
 const c=v>=100?colors[4]:v>=80?colors[2]:colors[1]
 return <div key={index}><div className="between"><strong>{name}</strong><b style={{color:c}}>{v}%</b></div><Bar c={c} val={v}/></div>})}
 {!monitor.covered.some(z=>z.index<3)&&<p>Fără scene monitorizate.</p>}</div>
 </Panel></div></div>
}
export function Method(){
 const {go,monitor}=useUI()
 return <>
  <Tag>Simulare video · {clock(monitor.at)}</Tag>
  <h3>Public prezent în zonele acoperite</h3>
  <p>În demo, fiecare cameră fixă oferă o estimare la {STEP} secunde, iar dronele la 10 secunde. Fotografiile sunt ilustrative. Numărătorile sunt simulate.</p>
  <p>Fiecare zonă e împărțită în sectoare distincte. Folosim mediana ultimelor trei valori recente de la o sursă sau media dacă sunt mai puține. Când două surse văd același sector, facem media estimărilor lor. Rotunjim numărul de persoane pe zonă la 5 sau 10.</p>
  <p>Ignorăm cadrele mai vechi de {MAX_AGE} secunde. Dacă lipsește un sector, excludem zona din total și din tot intervalul afișat. Astfel, pierderea semnalului nu apare ca o plecare a publicului.</p>
  <p>Unghiul camerei, lumina și persoanele ascunse în mulțime pot afecta estimarea. Graficul nu măsoară vizitatorii unici.</p>
  <Button icon={Video} onClick={()=>go('camere')}>Vezi sursele video</Button>
 </>
}
export function Cameras(){
 const [tab,pick]=useState(0),{open,monitor,go,can}=useUI()
 const {online,sources,zones}=monitor
 const filtered=zones.filter(z=>[true,z.n!==null,z.sources.some(s=>s.drone),z.n===null][tab])
 return <>
  <Head title="Surse video" sub={online+' din '+sources.length+' surse online · Cadre simulate la 5 s pe stâlpi și la 10 s din drone'}>
   <Button icon={Info} onClick={()=>open('method')}>Cum estimăm</Button>
   {can('editCameras')&&<Button icon={Plus} variant="primary" onClick={()=>open('form',{title:'Adaugă sursă video',wizard:'camera'})}>Adaugă sursă</Button>}
  </Head>
  <div className="between wrap"><Tabs values={['Toate zonele','Online','Cu dronă','Fără semnal']} value={tab} onChange={pick}/>
   <p className="row"><Radio size={16}/>Demo · {clock(monitor.at)}</p>
  </div>
  <div className="cam-grid">{filtered.map(z=>{
   const fixed=z.sources.filter(s=>!s.drone),drone=z.sources.find(s=>s.drone)
   return <button key={z.index} className="panel cam" onClick={()=>open('camera',{zone:z.index,drone:tab===2})}>
    <div className={'camera-view'+(z.n===null?' offline':'')}><Photo i={z.img}/>
     <span className="live"><Video size={14}/>{fixed.length} {fixed.length===1?'fixă':'fixe'}{drone?' + dronă':''}</span>
     <span className="cam-time">{clock(fixed[0].t)}</span>
    </div>
    <div className="between"><strong>{z.name}</strong><Tag c={z.n===null?colors[4]:colors[1]} dot>{z.n===null?'Fără semnal':'Online'}</Tag></div>
    <p>{z.n===null?'Ultimul cadru exclus din estimare':count(z.n)+' persoane în zonă · '+z.v+'%'}</p>
   </button>
  })}</div>
  {!filtered.length&&<Panel><p>{zones.length?'Nicio zonă pentru acest filtru.':'Nu există zone monitorizabile în plan.'}</p>{!zones.length&&can('teren')&&<Button onClick={()=>go('teren')}>Deschide Teren GIS</Button>}</Panel>}
 </>
}
export function CameraDetail({zone,drone=false}){
 const {monitor,go}=useUI()
 const z=monitor.zones.find(z=>z.index===zone)
 const [selected,select]=useState(()=>drone&&z?z.sources.length-1:0)
 if(!z)return <p>Zona lipsește din planul salvat.</p>
 const source=z.sources[selected],same=z.sources.filter(s=>s.sector===source.sector)
 return <>
  <div className="between wrap"><h3>{z.name}</h3>
   <Select label="Sursă video" value={selected} options={z.sources.map(s=>s.id+' · '+(s.drone?'aerian':'stâlp')+' · '+s.period+' s')} onChange={v=>select(+v)}/>
  </div>
  <div className={'camera-view'+(source.online?'':' offline')}><Photo i={z.img}/>
   <span className="live">{source.id} · DEMO</span><span className="cam-time">{clock(source.t)}</span>
   <span className="frame-caption">Imagine ilustrativă · sector {source.sector+1}</span>
  </div>
  <div className="between wrap"><Tag dot c={source.online?colors[1]:colors[4]}>{source.online?'Cadru simulat la '+source.period+' s':'Fără semnal'}</Tag>
   <strong>{source.online?count(z.n)+' persoane în zonă':'Zonă exclusă din total'}</strong></div>
  {source.online?<div className="summary stack sm">
    {same.map(s=><p key={s.id}>{s.id} · {clock(s.t)} <b>{fmt(s.count)} pers. în cadru</b></p>)}
    <p>Sector {source.sector+1} · estimare filtrată <b>{count(source.estimate)} pers.</b></p>
    <p>{same.length>1?'Cele două surse acoperă același sector. Valorile filtrate sunt mediate.':'Totalul zonei combină estimările sectoarelor distincte.'}</p>
  </div>:<p>Ultimul cadru a sosit la {clock(source.t)}. După {MAX_AGE} secunde fără imagini noi, estimarea devine indisponibilă.</p>}
  <div className="row wrap"><Button icon={Map} variant="primary" onClick={()=>go('live',z.index)}>Vezi zona pe hartă</Button>
  <Button icon={ChevronRight} onClick={()=>go('alerte')}>Alertele echipei</Button></div>
 </>
}
