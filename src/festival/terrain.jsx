import React,{useEffect,useMemo,useRef,useState} from 'react'
import {AlertTriangle,ArrowUpRight,CheckCircle2,ChevronRight,Focus,Info,Maximize2,Minus,Plus,Video,VideoOff,X,Pause,Play,RotateCcw,ChevronDown} from 'lucide-react'
import {clock} from './monitoring'
import {LiveImage} from './live-panels'
import {LIVE_RATES,liveTime} from './live-feed'
import {projectPlan} from './plan'
import {densityColors,densityLabels} from '../photo-layer'
import {Site,MapTarget,markerTone} from './alert-map'
import {alertPosition,densityBand,densityText,mapReadings,cameraMarker,viewport,placeLabels} from './live-map'
import {useUI,IconButton,Head,Photo,fmt,time,alertTime} from './ui'

const home=[370,249]
function PhotoPoints({points,project}){
 return <g aria-label="Densitate simulată din imagini">{points.map(({source,id,point,level,at,confidence})=>{
  if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||!densityColors[level])return null
  const [x,y]=project(point)
  return <g key={source+'-'+id} transform={'translate('+x+' '+y+')'} fill={densityColors[level]}>
   <title>{source+' · '+clock(at)+' · '+densityLabels[level]+' · încredere '+Math.round(confidence*100)+'%'}</title>
   <circle r="10" opacity=".32"/><circle r="4" stroke="#171622" strokeWidth="1.2"/>
  </g>
 })}</g>
}

function OperationsMap({projection,zones,hot,rail,selected,select}){
 const {plan,open,active,pin,setPin,photoData,issues,status}=useUI()
 const incident=pin&&!pin.remote?issues?.find(a=>a.id===pin.id):null
 const current=incident&&status?.[incident.id]
 const flight=useRef(null)
 const box=useRef(null),drag=useRef(null)
 const [[width,height],resize]=useState([760,570])
 const [zoom,scale]=useState(1),[center,move]=useState(home),[showAI,show]=useState(true)
 useEffect(()=>{
  const observer=new ResizeObserver(([{contentRect:r}])=>{if(r.width&&r.height)resize([r.width,r.height])})
  observer.observe(box.current)
  return ()=>observer.disconnect()
 },[])
 // Animate only on a deliberate locate, never on a new sensor reading.
 useEffect(()=>{
  if(!pin){move(home);scale(1);return}
  const target=pin.pos??home,to=pin.pos?2.45:1
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   move(target);scale(to);return
  }
  const start=performance.now()
  function fly(now){
   const t=Math.max(0,Math.min(1,(now-start)/930)),k=t*t*(3-2*t)
   move(center.map((v,i)=>v+(target[i]-v)*k))
   scale(zoom+(to-zoom)*k)
   if(t<1)flight.current=requestAnimationFrame(fly)
  }
  flight.current=requestAnimationFrame(fly)
  return ()=>cancelAnimationFrame(flight.current)
 },[pin,projection])
 useEffect(()=>{
  if(!pin&&selected&&zoom>1)move(selected.pos)
 },[selected?.index])
 const view=viewport(width,height,zoom,center)
 function reset(){setPin(null);scale(1);move(home)}
 function magnify(step){
  cancelAnimationFrame(flight.current)
  const next=Math.min(4,Math.max(1,zoom*step))
  if(next===1)move(home)
  else if(zoom===1&&selected)move(selected.pos)
  scale(next)
 }
 function down(e){
  if(e.button!==0||zoom===1||e.target.closest('button'))return
  cancelAnimationFrame(flight.current)
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={x:e.clientX,y:e.clientY,center}
 }
 function pan(e){
  const d=drag.current
  if(!d||!e.currentTarget.hasPointerCapture(e.pointerId))return
  move([Math.max(0,Math.min(740,d.center[0]-(e.clientX-d.x)/view.scale)),
    Math.max(0,Math.min(530,d.center[1]-(e.clientY-d.y)/view.scale))])
 }
 const items=[],grouped=new Map(),general=[]
 for(const alert of active){
  if(incident?.id===alert.id)continue
  const pos=alertPosition(alert,zones,rail,projection)
  if(!pos){general.push(alert);continue}
  const key=pos.join(',')
  if(!grouped.has(key))grouped.set(key,{pos,alerts:[]})
  grouped.get(key).alerts.push(alert)
 }
 const target=pin?.pos&&view.screen(pin.pos)
 if(target)items.push({id:'pin',pos:pin.pos,pin,width:32,height:32})
 for(const {pos,alerts} of grouped.values())items.push({id:'a'+alerts[0].id,pos,alerts,width:alerts.length>1?58:32,height:32})
 for(const z of zones)if(z.peakPos)items.push({id:'peak'+z.index,pos:z.peakPos,lane:{name:z.name,peak:z.density},band:densityBand(z.density),width:94,height:30})
 for(const z of zones)items.push(cameraMarker(z,width))
 for(const lane of hot)items.push({id:'l'+lane.id,pos:lane.pos,lane,band:densityBand(lane.peak),width:94,height:30,optional:true})
 const labels=placeLabels(items,view,width,height)
 const photos=showAI&&photoData
 return <section className="ops-map" aria-label="Hartă GIS 2D">
  {general.length>0&&<div className="ops-general">{general.map(a=><button key={a.id} data-review={a.review} data-recovery={!!a.recovery} onClick={()=>open('alert',a.id)}><AlertTriangle size={15}/>{a.recovery?.title??a.title}{a.review&&' · De verificat'}</button>)}</div>}
  <div ref={box} className="ops-viewport" data-zoomed={zoom>1} onPointerDown={down} onPointerMove={pan} onLostPointerCapture={()=>{drag.current=null}}>
   <svg className="ops-plan" viewBox={view.box} aria-label={'Plan '+plan.name} role="img">
    <Site polygons={projection.polygons}/>
    {photos&&<PhotoPoints points={photos.points} project={projection.project}/>}
   </svg>
   <svg className="ops-lines" viewBox={'0 0 '+width+' '+height} aria-hidden="true">
    {labels.map(({id,x,y,w,h,px,py,alerts,z,band})=>{
     const tone=alerts?.every(a=>a.recovery)?'#8adfcd':alerts?.every(a=>a.review||a.recovery)?'#ffca66':alerts||band==='high'?'#ff756b':band?'#ffc55d':z&&z.index===selected?.index?'#ffa0d1':'#cbd7e4'
     return <g key={id}><line x1={px} y1={py} x2={x+w/2} y2={y+h/2} stroke={tone} strokeWidth="1.4"/>
      <circle cx={px} cy={py} r={alerts?5:3.6} stroke="#17202d" strokeWidth="1.4" fill={tone}/></g>
    })}
   </svg>
   {labels.map(({id,x,y,w,h,z,band,alerts,lane})=>{
    const style={left:x,top:y,width:w,height:h}
    if(alerts){
     const first=alerts[0],recovered=alerts.every(a=>a.recovery)
     const label=alerts.map(a=>(a.recovery?.title??a.title)+' · '+a.site+(a.review?' · De verificat':'')).join(', ')
     return <button key={id} style={style} className="ops-incident" title={label} aria-label={label} data-review={!recovered&&alerts.every(a=>a.review||a.recovery)} data-recovery={recovered}
       onClick={()=>alerts.length===1?open('alert',first.id):open('notifications')}>{recovered?<CheckCircle2 size={17}/>:<AlertTriangle size={17}/>}{alerts.length>1&&alerts.length}</button>
    }
    if(lane)return <span key={id} style={style} className="ops-density" data-band={band} title={lane.name+' · densitate la vârf'}>{densityText(lane.peak)}</span>
    const label=z.name+' · '+(z.n==null?'Fără semnal':fmt(z.n)+' persoane'+(z.density!=null?' · '+densityText(z.density)+(z.peak?' la vârf':''):''))
    return <button key={id} style={style} className="ops-marker" data-band={band} data-lost={z.n==null} aria-pressed={z.index===selected?.index}
      onClick={()=>select(z.index)} title={label} aria-label={'Camere · '+label}>
      <span>{z.n==null?<VideoOff size={14}/>:<Video size={14}/>}<strong>{z.name}</strong></span>
      {band&&<b className="ops-density" data-band={band}>{densityText(z.density)}</b>}
    </button>
   })}
   <div className="ops-compass"><span>▲</span> N <i/> GIS 2D</div>
   <div className="ops-tools">
    <IconButton icon={Plus} label="Apropie" disabled={zoom>=4} onClick={()=>magnify(1.4)}/>
    <IconButton icon={Minus} label="Depărtează" disabled={zoom<=1} onClick={()=>magnify(1/1.4)}/>
    <IconButton icon={Focus} label="Încadrează terenul" onClick={reset}/>
   </div>
   {target&&<MapTarget key={pin.locatedAt} x={target[0]} y={target[1]} tone={markerTone(incident?.level??pin.level,incident?incident.recovery||current?.state==='Rezolvată':pin.recovery||pin.clear)}/>}
   {target&&incident&&<button className="ops-target-open" style={{left:target[0],top:target[1]}} aria-label={'Deschide alerta · '+incident.title} onClick={()=>open('alert',incident.id)}/>}
   {pin&&<div className="ops-location" key={pin.locatedAt} role="status">
    <button className="location-details" disabled={!incident} onClick={()=>open('alert',incident.id)}>
     <strong>{incident?.recovery?.title??incident?.title??pin.label}</strong>
     <span>{pin.place} · {current?.team||pin.team}{pin.remote&&pin.exercise&&' · Exercițiu'}{current?.state&&' · '+current.state}</span>
    </button>
    <IconButton label="Revino la vedere generală" icon={X} onClick={reset}/>
   </div>}
  </div>
  <div className="ops-key">
   <span><Video size={15}/>Camere</span><span><AlertTriangle size={15}/>Alertă</span>
   <span><i/>1,5–2,9</span><span><i/>≥ 3 pers./m²</span>
   {active.some(a=>a.review)&&<span><AlertTriangle size={15} color="#ffca66"/>De verificat</span>}
   {photoData&&<button aria-pressed={showAI} onClick={()=>show(!showAI)}>Imagini AI</button>}
   <IconButton icon={Info} label="Cum estimăm densitatea" onClick={()=>open('method')}/>
  </div>
  {photos&&<div className="ops-analysis">Densitate simulată · {photos.points.length}{photos.points.length===1?' punct':' puncte'} · {clock(photos.at)}</div>}
 </section>
}

function CameraPanel({zones,selected,select}){
 const {monitor,liveImages,open,go}=useUI()
 const mode=liveImages?.mode??'rgb',drone=monitor.drone
 const source=selected?.sources.find(s=>!s.online)??selected?.sources[0]??drone
 const preview=selected?selected.name:'Dronă 01'
 const views=liveImages?.registered?[null,...zones.filter(z=>z.index<3)]:zones.slice(0,4)
 return <section className="ops-camera" aria-label="Camere live">
  <div className="ops-section"><h3>Camere</h3><button className="link" onClick={()=>go('camere')}>Vezi toate <ArrowUpRight size={15}/></button></div>
  <button className="camera-view ops-focus" aria-label={'Deschide camera · '+preview} onClick={()=>open('camera',{zone:selected?.index,id:source.id,mode})}>
   {liveImages?.registered?<LiveImage zone={selected?.index} mode={mode} online={source.online} label={preview}/>:
    <>{selected&&source.online?<><Photo i={selected.img}/><span className="frame-caption">Imagine exemplu</span></>:
     <span className="signal-loss">{selected?'Fără semnal':'Nicio imagine disponibilă'}</span>}<span className="live">{preview}</span></>}
   <Maximize2 size={16}/>
  </button>
  <div className="ops-thumbs">{views.map(z=>{
   const name=z?.name??'Dronă',i=z?.index??-1
   return <button key={i} className="camera-view" aria-label={'Vezi '+name} aria-pressed={i===(selected?.index??-1)} title={name} onClick={()=>select(i)}>
    {liveImages?.registered?<LiveImage compact zone={z?.index} online={z?.n!==null} mode={mode}/>:z.n==null?<VideoOff size={16}/>:<Photo i={z.img}/>}
    <span>{name}</span>
   </button>
  })}</div>
  <div className="ops-reading">
   {selected?<span>{selected.n==null?'Fără semnal':fmt(selected.n)+' pers.'+(selected.density==null?'':' · '+densityText(selected.density))}</span>:<span>{monitor.online}/{monitor.sources.length} surse online</span>}
   {liveImages?.registered&&<button aria-pressed={mode==='thermal'} onClick={()=>liveImages.choose(mode==='thermal'?'rgb':'thermal')}>Termoviziune</button>}
  </div>
 </section>
}

// At 1× a full minute can pass between map updates. Only this readout
// ticks with the seconds, so the GIS layers need no extra renders.
function LiveSeconds({playback,minute}){
 const {anchor}=playback
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{
  if(!anchor||anchor.paused)return
  const timer=setInterval(()=>setNow(Date.now()),1000/anchor.rate)
  return ()=>clearInterval(timer)
 },[anchor])
 const elapsed=liveTime(playback,anchor,now)-minute
 return <span>:{String(Math.max(0,Math.min(59,Math.floor(elapsed*60+1e-8)))).padStart(2,'0')}</span>
}

function LivePlayer(){
 const {monitor,playback}=useUI()
 const {minute,demo,rate,paused,ended}=monitor.live??{}
 if(demo||!playback)return <div className="ops-time" aria-label="Starea transmisiunii">
  <i/>{clock(monitor.at,!demo)}<small>{demo?'Exercițiu · 1×':'Simulat'}</small>
 </div>
 const {open,close,toggle,setRate}=playback
 const progress=(minute-open)/Math.max(1,close-open)
 const Icon=ended?RotateCcw:paused?Play:Pause
 const action=ended?'Reia ziua':paused?'Pornește':'Pauză'
 const current=time(minute)+(minute>=1440?' +1':'')
 return <div className="ops-player" role="group" aria-label="Timelapse" data-stopped={paused||ended}>
  <div className="ops-time" aria-label="Starea transmisiunii"><i/><div>
   <strong>{time(minute)}{rate<=10&&!ended&&<LiveSeconds {...{playback,minute}}/>}{minute>=1440&&<sup>+1</sup>}</strong>
   <small>{ended?'Încheiat':paused?'În pauză':'Timelapse'}</small>
  </div></div>
  <div className="ops-progress" role="progressbar" aria-label="Progresul zilei de festival"
    aria-valuemin={open} aria-valuemax={close} aria-valuenow={minute} aria-valuetext={current}>
   <div><i style={{width:progress*100+'%'}}/></div>
   <time>{time(open)}</time><time>{time(close)}{close>=1440&&' +1'}</time>
  </div>
  <button type="button" className="ops-toggle" onClick={toggle} title={ended?'Reia de la '+time(open):paused?'Continuă de la '+current:'Pune redarea în pauză'}>
   <Icon size={15} aria-hidden="true" fill={ended?'none':'currentColor'}/>{action}
  </button>
  <label className="ops-rate">
   <select aria-label="Viteza redării" title="Multiplicator de timp" value={rate} onChange={e=>setRate(Number(e.target.value))}>
    {LIVE_RATES.map(n=><option key={n} value={n}>{n}×</option>)}
   </select>
   <ChevronDown size={14} aria-hidden="true"/>
  </label>
 </div>
}

export function Live(){
 const {open,active,status={},zone,setZone,plan,monitor,liveImages,liveGeometry,liveLayout,setPin,go}=useUI()
 const projection=useMemo(()=>projectPlan(plan),[plan])
 const {zones,hot,rail}=mapReadings(monitor,liveLayout,liveGeometry,projection)
 const selected=zones.find(z=>z.index===(zone===8?4:zone))??(liveImages?.registered?null:zones[0])
 function select(index){setPin(null);setZone(index)}
 return <div className="ops">
  <Head title="Monitorizare live"><LivePlayer/></Head>
  <div className="ops-layout">
   <OperationsMap {...{projection,zones,hot,rail,selected,select}}/>
   <div className="ops-side">
    <CameraPanel {...{zones,selected,select}}/>
    {!zones.some(z=>z.index<3)&&<p>Planul salvat nu include scene.</p>}
    <section className="ops-alerts">
     <div className="ops-section"><h3>Alerte active <b>{active.length}</b></h3><button className="link" onClick={()=>go('alerte')}>Vezi toate <ArrowUpRight size={15}/></button></div>
     {active.length?<div className="ops-list">{active.map(a=>{
      const Icon=a.recovery?CheckCircle2:a.icon??AlertTriangle
      const assigned=status[a.id]?.state==='În lucru'
      return <button key={a.id} onClick={()=>open('alert',a.id)}>
       <Icon size={19} style={{color:a.recovery?'var(--green)':a.review?'var(--warning,#985400)':a.color}}/>
       <span><strong>{a.recovery?.title??a.title}</strong><small>{a.site} · {a.when}{a.exercise&&' · Exercițiu'}</small>
        {a.recovery&&<small className="alert-recovery">Se închide automat la {alertTime(a.recovery.due)}</small>}
        {(assigned||a.review)&&<small className="ops-followup">{assigned&&'În lucru · '+status[a.id].team}{assigned&&a.review&&' · '}{a.review&&'De verificat'}</small>}
       </span><ChevronRight size={16}/>
      </button>
     })}</div>:<p><CheckCircle2 size={17}/>Nicio alertă activă</p>}
    </section>
   </div>
  </div>
 </div>
}
