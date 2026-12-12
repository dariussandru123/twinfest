import {Stage as Music2,Gate as LogIn,Drinks as GlassWater,Drone} from '../signs'
import React,{useState,useMemo,useRef,useEffect} from 'react'
import {Plus,Minus,Maximize,Footprints} from 'lucide-react'
import {clock} from './monitoring'
import {LiveImage,LiveBar,LiveStats} from './live-panels'
import {TwinMap} from './twin-map'
import {liveTime} from './live-feed'
import {projectPlan} from './plan'
import {densityColors,densityLabels} from '../photo-layer'
import {useUI,Button,IconButton,Head,Panel,colors,Tabs,Tag,fmt,Alerts} from './ui'
const zoneIcons=[Music2,Music2,Music2,GlassWater,LogIn,Footprints]
const mcolors={walkable:'#75748a',walkable_slow:'#28484d',railway:'#43534d',stage:'#ffa0d1',obstacle:'#929e91',bar:'#e59256',exit:'#70dec1',service:'#b7a876',venue:'#8874c1',medical:'#eb7461',toilet:'#539cbe'}
const BaseGraphic=React.memo(function BaseGraphic({polygons}){
 return <g>{polygons.map(({d,k,polygon},i)=><path key={i} d={d} fill={polygon?(mcolors[k]||'#39594e'):'none'} stroke={polygon?'#262637':'#6affe6'} strokeWidth={polygon?1:5} fillRule="evenodd" />)}</g>
})
const shade=v=>v==null?'#969bae':v>=100?colors[4]:v>=80?colors[2]:v>=60?colors[0]:colors[1]
function PhotoPoints({points,project}){
 return <g aria-label="Densitate simulată din imagini">{points.map(({source,id,point,level,at,confidence})=>{
  if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||!densityColors[level])return null
  const [x,y]=project(point)
  return <g key={source+'-'+id} transform={'translate('+x+' '+y+')'} fill={densityColors[level]}>
   <title>{source+' · '+clock(at)+' · '+densityLabels[level]+' · încredere '+Math.round(confidence*100)+'%'}</title>
   <circle r="11" opacity=".32"/>
   <circle r="4.5" stroke="#171622" strokeWidth="1.2"/>
  </g>
 })}</g>
}
function Terrain({values,polygons,mode,photos,project}){
 const {zone,setZone,plan,active,pin,setPin}=useUI(),[zoom,change]=useState(pin?2.2:1)
 const alarms=new Set(active.filter(a=>Number.isInteger(a.zone)&&!a.thermal).map(a=>a.zone))
 // A pinned place (the person in the bushes) is shown zoomed in until a zone is chosen or the view is reset.
 const spot=pin&&project(pin.point)
 useEffect(()=>{if(pin)change(2.2)},[pin])
 const selected=values.find(f=>f.index===zone),cx=selected?.x??spot?.[0]??366,cy=selected?.y??spot?.[1]??264
 const [w,h]=[740/zoom,530/zoom],left=Math.min(740-w,Math.max(0,cx-w/2)),top=Math.min(530-h,Math.max(0,cy-h/2))
 return <div className="terrain">
 <div className="svg-map"><svg viewBox={[left,top,w,h].join(' ')} className="land" preserveAspectRatio="none" aria-label={'Plan '+plan.name}>
 <defs>
 <pattern id="grid" width="31" height="31" patternUnits="userSpaceOnUse"><path d="M31 0H0V31" fill="none" stroke="#343245" strokeWidth="1.1"/></pattern>
 {values.map(({v},i)=><radialGradient id={'heat'+i} key={i}><stop stopColor={shade(v)} stopOpacity=".93"/><stop offset=".33" stopColor={shade(v)} stopOpacity=".62"/><stop offset=".71" stopColor={v>80?'#ff7850':'#3d96a8'} stopOpacity=".28"/><stop offset="1" stopColor={shade(v)} stopOpacity="0"/></radialGradient>)}
 </defs>
 <rect width="740" height="530" fill="url(#grid)"/><BaseGraphic polygons={polygons}/>
 {mode===0&&values.map(({x,y,v},i)=>v!==null&&<circle cx={x} cy={y} r={Math.max(28,(i<3?1.12:.72)*v)} key={i} fill={'url(#heat'+i+')'}/>)}
 {mode===1?photos&&<PhotoPoints points={photos.points} project={project}/>:values.map(({x,y,v,index:i})=><g key={i} transform={'translate('+x+' '+y+')'}><circle r={zone===i?18:10} fill={shade(v)} opacity=".22"/><circle r={zone===i?7:4} fill={shade(v)} stroke="#fff" strokeWidth="1.6"/></g>)}
 {values.filter(v=>alarms.has(v.index)).map(({x,y,index:i})=><circle key={'alarm'+i} className="alarm-ring" cx={x} cy={y} r="22"/>)}
 {spot&&<g aria-label={pin.label}><circle className="alarm-ring" cx={spot[0]} cy={spot[1]} r="14"/><circle cx={spot[0]} cy={spot[1]} r="5" fill="#ff4b3e" stroke="#fff" strokeWidth="1.6"/></g>}
 </svg>
 {values.map(({name,x,y,v,I,index:i},pos)=>{
 const below=values.some((other,j)=>j!==pos&&(other.y<y||(other.y===y&&j<pos))&&Math.abs(other.x-x)*zoom<165&&(y-other.y)*zoom<70)
 return <button key={i} title={name} onClick={()=>{setPin(null);setZone(zone===i?-1:i)}} className={'map-label'+(below?' below':'')+(i===zone?' focus':'')} style={{left:(x-left)/w*100+'%',top:(y-top)/h*100+'%','--tone':mode===1?'currentColor':shade(v)}}><I size={13}/><span>{name}</span>{mode===0&&<b>{v==null?'Fără semnal':v+'%'}</b>}</button>
 })}
 {spot&&<span className="map-label focus pin-label" style={{left:(spot[0]-left)/w*100+'%',top:(spot[1]-top)/h*100+'%','--tone':colors[4]}}><span>{pin.label}</span></span>}
 </div>
 <div className="zoom"><IconButton label="Apropie" icon={Plus} onClick={()=>change(Math.min(2.5,zoom+.3))}/><IconButton label="Depărtează" icon={Minus} onClick={()=>change(Math.max(1,zoom-.3))}/><IconButton label="Încadrează" icon={Maximize} onClick={()=>{change(1);setZone(-1);setPin(null)}}/></div>
 <div className="map-key">{mode===1?densityLabels.map((label,i)=><span key={label}><i style={{background:densityColors[i]}}/>{label}</span>):
   mode===0&&values.length?['< 60%','60–79%','80–99%','≥ 100%'].map((l,i)=><span key={l}><i style={{background:colors[[1,0,2,4][i]]}}/>{l}</span>):plan.name}</div>
 </div>
}

// Paint between minute samples without driving React at the canvas frame rate.
// Map inspection never takes ownership of the broadcast clock.
function LiveMap(){
 const {monitor,liveTwin,liveStart,zone,setZone}=useUI()
 const {result}=monitor.model,{frame,ended}=monitor.live
 const [minimal,setMinimal]=useState(false)
 const clock=useRef({minute:frame.minute})
 useEffect(()=>{
  const c=clock.current
  c.minute=frame.minute
  c.draw?.(c.minute)
  if(ended||liveStart==null)return
  let id,last=0
  function paint(stamp){
   if(stamp-last>=40){
    last=stamp
    c.minute=Math.max(c.minute,liveTime(result,liveStart,Date.now()))
    c.draw?.(c.minute)
   }
   id=requestAnimationFrame(paint)
  }
  id=requestAnimationFrame(paint)
  return ()=>cancelAnimationFrame(id)
 },[result,liveStart,ended])
 return <div className="sim-console live-map">
  <TwinMap {...{result,frame,clock,minimal,setMinimal}} twin={liveTwin} focus={zone??-1}
    playing eventGroup={[]} onFocus={i=>setZone(i===zone?-1:i)}/>
 </div>
}

export function Live(){
 const {go,open,active,zone,plan,monitor,photoData:photos,liveTwin,liveImages,pin,setPin}=useUI()
 const [chosen,choose]=useState(null)
 const {polygons,markers,project}=useMemo(()=>projectPlan(plan),[plan])
 const mode=pin?2:chosen??(photos?1:0)
 const values=monitor.zones.map(z=>({...z,...markers[z.index],I:zoneIcons[z.index]}))
 const selected=values.find(v=>v.index===(zone===8?4:zone))
 const {rain=0,wind=0,warning}=monitor.conditions||{}
 const weather=warning?'Avertizare furtună · vânt '+wind+' km/h':rain>=1?'Ploaie '+String(rain).replace('.',',')+' mm/h':wind>=40?'Vânt '+wind+' km/h':null
 const label=pin?pin.label+' · '+pin.place:mode===1
   ? photos?'Densitate simulată · '+fmt(photos.points.length)+(photos.points.length===1?' punct':' puncte')+' · ultimul cadru la '+clock(photos.at):'Nicio imagine validată pentru acest interval.'
   : selected?selected.name+' · '+(selected.n===null?'Fără semnal':'≈ '+fmt(selected.n)+' persoane'):monitor.covered.length+' din '+monitor.zones.length+' zone acoperite'
 return <>
  <Head title="Monitorizare live">
   {weather&&<Tag c={colors[monitor.conditions.warning?4:2]}>{weather}</Tag>}
   <Button icon={Drone} onClick={()=>open('camera',{id:monitor.drone.id,mode:'thermal'})}>Dronă · Termoviziune</Button>
  </Head>
  <LiveBar/>
  <div className="map-grid live-grid">
   <section className="panel map-panel">
    <div className="map-header between wrap"><Tabs values={['Ocupare','Imagini AI','Plan']} value={mode} onChange={next=>{setPin(null);choose(next)}}/>
     <button className="link" onClick={()=>selected?open('camera',{zone:selected.index}):go('camere')}>{selected?'Vezi zona':'Toate camerele'}</button>
    </div>
    {mode===0&&!monitor.live?.demo&&liveTwin?.geometry?<LiveMap/>:<Terrain {...{values,polygons,mode,photos,project}}/>}
    <div className="between map-footer wrap"><span>{label}</span>
     <button className="link" onClick={()=>open('method')}>Cum estimăm</button>
    </div>
   </section>
   <div className="stack watch-column">
    <section className="panel live-watch">
     {liveImages?.registered&&<button className="camera-view" onClick={()=>go('camere')} aria-label="Vezi transmisiunea dronei">
       <LiveImage mode={liveImages.mode}/>
     </button>}
     <LiveStats/>
    </section>
    <Panel title={'Alerte active · '+active.length} action={<button className="link" onClick={()=>go('alerte')}>Vezi toate</button>}>
     {active.length?<Alerts compact data={active}/>:<p className="all-clear">Nicio alertă activă</p>}
    </Panel>
   </div>
  </div>
 </>
}
