import {Crew as Users,Camera as Video,Focus as ScanLine,Alert as Bell} from '../signs'
import React,{useId,useMemo,useState} from 'react'
export {CameraDetail,Cameras} from './camera-view'
import {Info} from 'lucide-react'
import {useUI,fmt,colors,Button,Select,Tag,Panel} from './ui'
import {clock,historyFor,MAX_AGE,STEP} from './monitoring'
import {frameInterval} from './camera-profile'

const windows=[5,15,60]
const count=n=>n==null?'—':'≈ '+fmt(n)
export function CrowdMetrics(){
 const {monitor,go,active}=useUI()
 const {covered,zones,online,total,sources}=monitor
 const fixed=sources.filter(s=>!s.drone&&s.online).length
 const timeline=useMemo(()=>historyFor(monitor,5),[monitor])
 const diff=total==null?0:total-timeline[0].total
 const metrics=[
   [Users,'Public estimat',count(total),'',total==null?'Fără date':(diff>0?'+':'')+fmt(diff)+' în 5 min','live',colors[0]],
   [Video,'Surse online',online,'/ '+sources.length,fixed+' fixe · 1 dronă','camere',colors[1]],
   [ScanLine,'Zone acoperite',covered.length,'/ '+zones.length,!zones.length?'Fără zone':zones.length===covered.length?'Acoperire completă':(zones.length-covered.length)+' fără semnal','camere',colors[3]],
   [Bell,'Alerte active',active.length,'',active.length?active.some(a=>a.level==='Critică')?'1 alertă critică':'Fără alerte critice':'Totul la zi','alerte',colors[2]]
 ]
 const series=timeline.map(f=>f.total),min=Math.min(...series),delta=Math.max(1,Math.max(...series)-min)
 return <div className="metrics observed">{metrics.map(([Icon,label,value,unit,note,dest,c],i)=>
  <button className="panel metric" key={label} onClick={()=>go(dest)} style={{'--tone':c}}>
   <span className="metric-label"><Icon color={c} size={18}/>{label}</span>
   <span className="metric-value">{value} <small>{unit}</small></span>
   <span className="metric-note">{note}</span>
   {!i&&series.length>0?<svg className="spark" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true">
     <polyline points={series.map((v,j)=>j*120/(series.length-1)+','+(36-(v-min)*31/delta)).join(' ')} stroke={c} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
   </svg>:<div className="indicator" aria-hidden="true">{(i===1?sources:i===2?zones:i===3?active:[]).map((obj,j)=><i key={j} style={{background:i===3?obj.color:(i===1?obj.online:obj.n!=null)?c:colors[4]}}/>)}</div>}
  </button>)}</div>
}
export function CrowdChart({initial=1}){
 const {monitor,open}=useUI(),[range,select]=useState(initial),[hover,inspect]=useState(null),uid=useId()
 const [area,pickArea]=useState(0),zoneIndex=monitor.covered[area-1]?.index??null
 const samples=useMemo(()=>historyFor(monitor,windows[range],zoneIndex),[monitor,range,zoneIndex])
 const points=samples.map(s=>s.total),max=Math.max(...points),min=Math.min(...points)
 const step=[10,20,50,100,200,500,1000,2000,5000,10000,20000].find(n=>n*3>=max-min)
 const low=Math.max(0,Math.floor(((min+max)/2-2*step)/step+.5)*step),span=step*4
 const last=points.length-1,x=i=>i/last*100,y=n=>100-100*(n-low)/span
 const line=samples.map(({total},i)=>(i?'L':'M')+x(i)+' '+y(total)).join(' ')
 const index=Math.min(hover??last,last),sample=samples[index],tone=colors[0]
 return <Panel className="crowd-panel" title="Evoluția publicului" action={<Select label="Interval de monitorizare" value={range} options={windows.map(m=>'Ultimele '+m+' min')} onChange={v=>select(+v)}/>}>
 {!samples.length?<p className="empty">Nicio zonă nu are date recente.</p>:<div className="chart-wrap">
  <div className="legend between wrap">
   <span className="video-legend"><i style={{background:tone}}/>Estimare demo · {STEP} s
    <Select label="Zonă monitorizată" value={area} options={['Total · '+monitor.covered.length+'/'+monitor.zones.length+' zone',...monitor.covered.map(z=>z.name)]} onChange={v=>pickArea(+v)}/>
   </span>
   <button className="link row" onClick={()=>open('method')}><Info size={14}/>Cum estimăm</button>
  </div>
  <div className="chart">
   {[4,3,2,1,0].map((v,i)=><div className="gridline" key={v} style={{top:i*25+'%'}}><span>{fmt(low+step*v)}</span></div>)}
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={'Public estimat în ultimele '+windows[range]+' minute, de la '+fmt(points[0])+' la '+fmt(points[last])+' persoane'}>
    <defs><linearGradient id={uid} x2="0" y2="1"><stop stopColor={tone} stopOpacity=".4"/><stop offset="1" stopColor={tone} stopOpacity=".02"/></linearGradient></defs>
    <path d={line+'V100H0Z'} fill={'url(#'+uid+')'}/>
    <path d={line} fill="none" stroke={tone} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
   </svg>
   <div className="xaxis">{[0,.25,.5,.75,1].map(f=>Math.round(last*f)).map(i=><span key={i} style={{left:x(i)+'%'}}>{clock(samples[i].t,true)}</span>)}</div>
   <div className="inspect" onPointerLeave={()=>inspect(null)} onPointerMove={e=>{const box=e.currentTarget.getBoundingClientRect();inspect(Math.min(last,Math.max(0,Math.round((e.clientX-box.left)/box.width*last))))}}>
    <div className="cursor-line" style={{left:x(index)+'%','--tone':tone}}>
     <span style={{top:y(sample.total)+'%'}}/><strong className={x(index)<20?'start':x(index)>80?'end':''}>{clock(sample.t)} · {count(sample.total)}</strong>
    </div>
   </div>
  </div>
 </div>}
 </Panel>
}
export function Method(){
 const {go,monitor}=useUI()
 return <>
  <Tag>Simulare video · {clock(monitor.at)}</Tag>
  <h3>Public prezent în zonele acoperite</h3>
  <p>Pentru camerele fixe, simulăm numărul de persoane la fiecare {STEP} secunde. În Monitorizare live, camerele și alertele folosesc același ceas.</p>
  <p>Bulele indică densitatea estimată în persoane pe metru pătrat. Împărțim numărul estimat de persoane la suprafața pietonală alocată zonei în GIS. În fila „Densitate”, fiecare poartă are propria estimare, raportată la suprafața culoarului de acces. Pe alei afișăm vârful local pe segmente de 6 m. O numărătoare comună pentru toate barurile nu poate indica densitatea la un anumit bar. O zonă fără semnal sau fără o suprafață cunoscută nu primește o valoare numerică.</p>
  <p>Galbenul începe la 1,5 pers./m², iar roșul la 3 pers./m². Pragurile sunt orientative pentru demonstrație.</p>
  <p>O singură dronă arată întregul festival în mod color sau termic. Detaliile aeriene ale zonelor sunt decupaje din același cadru. Numărătorile pe sectoare sunt simulate separat.</p>
  <p>Analizăm separat densitatea vizibilă în fiecare cadru AI. Verificăm aspectul fotografic și poziția reperelor dronei față de plan. În „Imagini AI” apar doar punctele cu un scor de încredere de cel puțin 70%. Zonele fără puncte rămân necunoscute.</p>
  <p>Punctele apar pe hartă după analiză și expiră la {frameInterval/60} de minute de la primirea imaginii. Sunt date simulate și nu modifică numărătorile sau alertele.</p>
  <p>Drona afișează cel mai recent cadru salvat până la ora curentă. Intervalul între fotografii este de {frameInterval/60} de minute de festival. Termoviziunea este simulată. Nu măsurăm temperaturi din imagini.</p>
  <p>Fiecare zonă e împărțită în sectoare distincte. Folosim mediana ultimelor trei valori recente de la o sursă sau media dacă sunt mai puține. Când două surse văd același sector, facem media estimărilor lor.</p>
  <p>Ignorăm observațiile mai vechi de {MAX_AGE} secunde. Dacă lipsește un sector, excludem zona din total și din tot intervalul afișat. Astfel, pierderea semnalului nu apare ca o plecare a publicului.</p>
  <p>Unghiul camerei, lumina și persoanele ascunse în mulțime pot afecta estimarea. Graficul nu măsoară vizitatorii unici.</p>
  <Button icon={Video} onClick={()=>go('camere')}>Vezi sursele video</Button>
 </>
}
