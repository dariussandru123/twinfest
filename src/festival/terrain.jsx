import {Command,Stage as Music2,Gate as LogIn,Drinks as GlassWater} from '../signs'
import React,{useEffect,useState,useMemo} from 'react'
import {Play,Pause,Plus,Minus,Maximize,Footprints,RefreshCw} from 'lucide-react'
import {clock,snapshot,capacities} from './monitoring'
import {projectPlan} from './plan'
import {useUI,Button,IconButton,Head,Panel,Bar,colors,Tabs,Tag,fmt,Photo,time,Alerts,now} from './ui'
const zones=[[Music2,39200],[Music2,11200],[Music2,8640],[GlassWater,640],[LogIn,1240],[Footprints,1720]]
const mcolors={walkable:'#75748a',walkable_slow:'#28484d',railway:'#43534d',stage:'#ffa0d1',obstacle:'#929e91',bar:'#e59256',exit:'#70dec1',service:'#b7a876',venue:'#8874c1',medical:'#eb7461',toilet:'#539cbe'}
const BaseGraphic=React.memo(function BaseGraphic({polygons}){
 return <g>{polygons.map(({d,k,polygon},i)=><path key={i} d={d} fill={polygon?(mcolors[k]||'#39594e'):'none'} stroke={polygon?'#262637':'#6affe6'} strokeWidth={polygon?1:5} fillRule="evenodd" />)}</g>
})
const shade=v=>v==null?'#969bae':v>=100?colors[4]:v>=80?colors[2]:v>=60?colors[0]:colors[1]
function useTerrain(min,variant=-1){
 const {plan}=useUI()
 const {polygons,markers}=useMemo(()=>projectPlan(plan),[plan])
 const delta=(min-now)/60
 const values=zones.map(([I,count],i)=>{
 const cap=capacities[i]
 if(!markers[i])return null
 const ratio=Math.max(.08,Math.min(1.13,1+Math.sin(delta*1.76+i*.5)*.24-Math.sin(i*.5)*.24-Math.max(0,Math.abs(delta)-1)*.16))
 const factors=[[1,92/112,1.08,1,.95,.93],[1.2,134/112,1.2,1.2,1.2,1.2],[.86,101/112,1.23,1.24,.75,.9],[1,105/112,1,.91,.72,.96]]
 const factor=variant<0?1:(factors[variant]||factors[0])[i]
 const n=Math.round(count*ratio*factor)
 return {...markers[i],index:i,I,n,cap,v:Math.round(n/cap*100)}
 }).filter(Boolean)
 return {values,polygons}
}
function Terrain({values,polygons,mode=0}){
 const {zone,setZone,plan}=useUI(),[zoom,change]=useState(1)
 const selected=values.find(f=>f.index===zone),cx=selected?.x??366,cy=selected?.y??264
 const [w,h]=[740/zoom,530/zoom],left=Math.min(740-w,Math.max(0,cx-w/2)),top=Math.min(530-h,Math.max(0,cy-h/2))
 return <div className="terrain">
 <div className="svg-map"><svg viewBox={[left,top,w,h].join(' ')} className="land" preserveAspectRatio="none" aria-label={'Plan '+plan.name}>
 <defs>
 <pattern id="grid" width="31" height="31" patternUnits="userSpaceOnUse"><path d="M31 0H0V31" fill="none" stroke="#343245" strokeWidth="1.1"/></pattern>
 {values.map(({v},i)=><radialGradient id={'heat'+i} key={i}><stop stopColor={shade(v)} stopOpacity=".93"/><stop offset=".33" stopColor={shade(v)} stopOpacity=".62"/><stop offset=".71" stopColor={v>80?'#ff7850':'#3d96a8'} stopOpacity=".28"/><stop offset="1" stopColor={shade(v)} stopOpacity="0"/></radialGradient>)}
 </defs>
 <rect width="740" height="530" fill="url(#grid)"/><BaseGraphic polygons={polygons}/>
 {mode===0&&values.map(({x,y,v},i)=>v!==null&&<circle cx={x} cy={y} r={Math.max(28,(i<3?1.12:.72)*v)} key={i} fill={'url(#heat'+i+')'}/>)}
 {mode===1&&<g fill="none" strokeLinecap="round" strokeWidth="3" strokeDasharray="3 8" className="routes">
 {values.slice(1).map(({x,y,index},i)=>{
 const a=values[i]
 return <path key={index} stroke={colors[i%3]} d={'M'+a.x+' '+a.y+' Q'+(a.x+x)/2+' '+(a.y+y-60)/2+' '+x+' '+y}/>
 })}</g>}
 {values.map(({x,y,v,index:i})=><g key={i} transform={'translate('+x+' '+y+')'}><circle r={zone===i?18:10} fill={shade(v)} opacity=".22"/><circle r={zone===i?7:4} fill={shade(v)} stroke="#fff" strokeWidth="1.6"/></g>)}
 </svg>
 {values.map(({name,x,y,v,I,index:i},pos)=>{
 const below=values.some((other,j)=>j!==pos&&(other.y<y||(other.y===y&&j<pos))&&Math.abs(other.x-x)*zoom<165&&(y-other.y)*zoom<70)
 return <button key={i} title={name} onClick={()=>setZone(zone===i?-1:i)} className={'map-label'+(below?' below':'')+(i===zone?' focus':'')} style={{left:(x-left)/w*100+'%',top:(y-top)/h*100+'%','--tone':shade(v)}}><I size={13}/><span>{name}</span>{v==null?<b>Fără semnal</b>:mode!==2&&<b>{v}%</b>}</button>
 })}
 </div>
 <div className="zoom"><IconButton label="Apropie" icon={Plus} onClick={()=>change(Math.min(2.5,zoom+.3))}/><IconButton label="Depărtează" icon={Minus} onClick={()=>change(Math.max(1,zoom-.3))}/><IconButton label="Încadrează" icon={Maximize} onClick={()=>{change(1);setZone(-1)}}/></div>
 <div className="map-key">{mode!==2&&values.length?['< 60%','60–79%','80–99%','≥ 100%'].map((l,i)=><span key={l}><i style={{background:colors[[1,0,2,4][i]]}}/>{l}</span>):plan.name}</div>
 </div>
}
function ZoneList({values}){
 const {zone,setZone}=useUI()
 return <div className="zones">{values.map(({name,I,n,v,cap,index:i})=><button key={i} className={zone===i?'focus':''} onClick={()=>setZone(zone===i?-1:i)}>
 <div className="between"><strong className="row"><I size={15}/>{name}</strong><b style={{color:shade(v)}}>{v}%</b></div>
 <Bar c={shade(v)} val={v}/>{zone===i&&<p>{fmt(n)} persoane · {fmt(cap)} locuri</p>}</button>)}</div>
}
export function Simulation(){
 const {go,scenario,setScenario,zone,can}=useUI(),[min,seek]=useState(now),[play,setPlay]=useState(false),[mode,choose]=useState(0),[opt,compare]=useState(zone===-2?1:0)
 const [variant]=useState(zone===-2?scenario:0)
 const label=['Plan optimizat','Public +20%','Ploaie','Acces eșalonat'][variant]||'Scenariu'
 const {values,polygons}=useTerrain(min,opt?variant:-1)
 useEffect(()=>{if(!play)return;const id=setInterval(()=>seek(m=>m+5),500);return()=>clearInterval(id)},[play])
 useEffect(()=>{if(min>=1620){setPlay(false);seek(1620)}},[min])
 return <><Head title="Simularea publicului" sub="Ziua 2 · Distribuție estimată pe zone"><Tabs values={['Plan inițial',label]} value={opt} onChange={compare}/><Button variant="primary" icon={Command} onClick={()=>{setScenario(0);go('scenarii')}}>Optimizează cu AI</Button></Head>
 <div className="map-grid"><div className="panel map-panel"><div className="map-header between wrap"><Tabs values={['Densitate','Fluxuri','Plan']} value={mode} onChange={choose}/><Tag>Estimare</Tag></div>
 <Terrain values={values} polygons={polygons} mode={mode}/><div className="transport"><div className="row"><IconButton icon={play?Pause:Play} label={play?'Pauză':'Redă'} onClick={()=>{if(min>=1620)seek(1080);setPlay(!play)}}/><strong>{time(min)}</strong><input aria-label="Ora simulării" type="range" min={1080} max={1620} step={5} value={min} onChange={e=>{setPlay(false);seek(+e.target.value)}}/><IconButton icon={RefreshCw} label="Înapoi la 22:30" onClick={()=>{setPlay(false);seek(now)}}/></div><div className="ticks">{['18:00','21:00','00:00','03:00'].map(t=><span key={t}>{t}</span>)}</div></div></div>
 <Panel title="Ocuparea zonelor" action={<Tag>{time(min)}</Tag>}><ZoneList values={values}/><div className="summary"><strong>{!values.length?'Lipsesc zonele de analizat':values.some(r=>r.v>=100)?'Capacitate atinsă sau depășită':'Sub limita configurată'}</strong><p>{values.filter(r=>r.v>=100).map(r=>r.name).join(' · ')||'Zone cu date demonstrative la ora selectată · '+values.length}</p></div>{can('teren')&&<button className="link" style={{marginTop:16}} onClick={()=>go('teren')}>Deschide Teren GIS</button>}</Panel>
 </div></>
}
export function Live(){
 const {go,open,active,zone,event,plan,monitor}=useUI()
 const [offset,pick]=useState(0),[mode,choose]=useState(0)
 const {polygons,markers}=useMemo(()=>projectPlan(plan),[plan])
 const obs=offset?snapshot(monitor.at-[0,300,900][offset],monitor.slots):monitor
 const values=obs.zones.map(z=>({...z,...markers[z.index],I:zones[z.index][0]}))
 const selected=values.find(v=>v.index===zone)
 const label=selected?selected.name+' · '+(selected.n===null?'Fără semnal':'≈ '+fmt(selected.n)+' persoane'):'Selectează o zonă de pe hartă'
 return <>
  <Head title={<span className="row"><i className="online"/>Dispecerat {event.name}</span>} sub={'Estimare video simulată · '+obs.covered.length+' din '+obs.zones.length+' zone acoperite'}>
   <Tabs values={['Acum','Acum 5 min','Acum 15 min']} value={offset} onChange={pick}/>
  </Head>
  <div className="map-grid">
   <div className="panel map-panel">
    <div className="map-header between wrap"><Tabs values={['Densitate','Plan']} value={mode} onChange={choose}/><Tag c={offset?colors[0]:colors[1]}>{offset?'Istoric ':'Acum '}{clock(obs.at)}</Tag></div>
    <Terrain values={values} polygons={polygons} mode={mode?2:0}/>
    <div className="between map-footer wrap"><span>{label}</span>
     <button className="link" onClick={()=>selected?open('camera',{zone:selected.index}):go('camere')}>{selected?'Ultimul cadru':'Vezi camerele'}</button>
    </div>
   </div>
   <div className="stack">
    <Panel title={'Alerte active · '+active.length} action={<button className="link" onClick={()=>go('alerte')}>Vezi toate</button>}><Alerts compact data={active}/></Panel>
    <Panel title="Public la scene" sub={'Estimare video · '+clock(obs.at)}>
     <div className="stack pad-y">
      {!values.some(v=>v.index<3)&&<p>Planul salvat nu include scene.</p>}
      {values.filter(v=>v.index<3).map(r=><button className="between" key={r.index} onClick={()=>open('camera',{zone:r.index})}>
       <strong>{r.name}</strong><span>{r.n===null?'—':'≈ '+fmt(r.n)}</span><Tag c={shade(r.v)}>{r.n===null?'Fără semnal':r.v+'%'}</Tag>
      </button>)}
     </div>
    </Panel>
   </div>
  </div>
  <Panel title="Camere" sub="Cele mai recente cadre simulate" action={<button className="link" onClick={()=>go('camere')}>Toate sursele</button>}>
   <div className="frames">{monitor.zones.slice(0,3).map(z=><button className="camera-view" key={z.index} onClick={()=>open('camera',{zone:z.index})}>
    <Photo i={z.img}/><span className="live">{z.name}</span><span className="cam-time">{clock(z.sources[0].t)}</span>
   </button>)}</div>
  </Panel>
 </>
}
