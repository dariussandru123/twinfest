import React,{useEffect,useMemo,useRef,useState} from 'react'
import {UsersRound,Footprints,DoorOpen,Martini,AudioLines,PanelRightOpen,PanelRightClose,X,TrainFront,Shuffle,ArrowDownLeft,ArrowUpRight,AlertTriangle,ChevronRight,ChevronDown,Check,Clock3,Maximize2,Minimize2,CloudLightning,Cloud,Sun,ThermometerSun,Moon,CloudRain} from 'lucide-react'
import {Wordmark,useUI,fmt,time,dayNames,colors} from './ui'
import {estimateWait} from './locations'
import {displayZones} from './simulation-events'
import {Scenarios} from '../signs'
import {isEvent,planningScore} from './lineup'
import {weatherNames} from './conditions'
import {closedAt,overlaps,queueSize,railFocus} from './trains.js'

export const tone=v=>v>=100?colors[4]:v>=80?colors[2]:colors[3]
export function WeatherSymbol({frame,size=21}){
 const Icon={cloudy:Cloud,storm:CloudLightning,rain:CloudRain,heat:ThermometerSun,clear:frame.minute>=1260?Moon:Sun}[frame.weather.kind]
 return <Icon size={size} aria-hidden="true"/>
}
function RailMenu({frame,result,jump}){
  const [open,setOpen]=useState(false)
  const menu=useRef()
  const t=frame.minute
  const rows=result.trains.filter(r=>r.end>t&&overlaps(r,result.open,result.close))
  const blocked=closedAt(result.barriers,t)
  const waiting=queueSize(result,frame.instant??t)
  const next=rows[0]
  useEffect(()=>{
    if(!open)return
    const outside=e=>{if(!menu.current?.contains(e.target))setOpen(false)}
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();setOpen(false)}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',escape)
    }
  },[open])
  return <div ref={menu} className="hud-rail" data-blocked={!!blocked}>
    <button className="hud-trigger" aria-expanded={open} aria-label="Orarul trenurilor" title="Orarul trenurilor" onClick={()=>setOpen(!open)}>
      {blocked?<AlertTriangle size={17}/>:<TrainFront size={17}/>}
      <span>{blocked?'Barieră până la':'Tren'}</span><b>{blocked?time(blocked.end):next?.time??'—'}</b><ChevronDown size={13}/>
    </button>
    {open&&<div className="hud-schedule">
      <header><strong>Treceri feroviare</strong><button aria-label="Închide orarul" onClick={()=>setOpen(false)}><X size={15}/></button></header>
      {waiting>0&&<p>{fmt(waiting)} în așteptare la barieră</p>}
      {rows.length?<><small>Ora trecerii <span>Barieră coborâtă</span></small>
        {rows.map(r=><button key={r.id} data-active={r.start<=t} onClick={()=>{jump(Math.max(t,r.start),railFocus);setOpen(false)}}>
          <b>{r.time}</b><span>{r.name}</span><time>{time(r.start)}–{time(r.end)}</time>
        </button>)}</>:<p>Nu mai sunt treceri programate.</p>}
    </div>}
  </div>
}

export function SimHeader({result,jump,frame,simDay,startDay,shuffle,full,expand,clock,compareOpen,toggleComparison,panel,setPanel}){
 const {event}=useUI()
 const Icon=full?Minimize2:Maximize2
 const label=full?'Ieși din ecran complet':'Ecran complet'
 const {kind,temp}=frame.weather
 const sec=useRef()
 useEffect(()=>{
  const c=clock.current
  c.seconds=t=>{
   const text=String(Math.floor(60*(t-Math.floor(t)))).padStart(2,'0')
   if(sec.current&&sec.current.textContent!==text)sec.current.textContent=text
  }
  c.seconds(c.minute)
  return ()=>{c.seconds=null}
 },[clock,full])
 if(full)return <div className="sim-hud">
  <div className="hud-brand">{event?.name==='NIBIRU'?<Wordmark/>:<strong>{event?.name??'Festival Twin'}</strong>}</div>
  <label className="hud-day">
    <span>{dayNames[simDay]}</span><ChevronDown size={14}/>
    <select value={simDay} onChange={e=>startDay(+e.target.value)} aria-label="Ziua festivalului">
      {dayNames.map((day,i)=><option key={day} value={i}>{day}</option>)}
    </select>
  </label>
  <button className="hud-people" aria-pressed={panel} title="Ocuparea zonelor" onClick={()=>setPanel(!panel)}>
    <UsersRound size={17}/><b>{fmt(frame.total)}</b><span>în festival</span>
  </button>
  <button className="hud-weather" aria-label="Meteo aleatoriu" title="Meteo aleatoriu" onClick={shuffle}>
    <WeatherSymbol frame={frame} size={19}/><b>{temp}°C</b><span>{weatherNames[kind]}</span><Shuffle size={13}/>
  </button>
  <RailMenu {...{frame,result,jump}}/>
  <time className="sim-now">{time(frame.minute)}<span>:<span ref={sec}>00</span></span>{frame.minute>=1440&&<sup>+1</sup>}</time>
  <div className="hud-actions">
    <button className="hud-action" aria-label="Compară scenarii" title="Compară scenarii" aria-expanded={!!compareOpen} onClick={toggleComparison}><Scenarios size={17}/></button>
    {!compareOpen&&<button className="hud-action sim-panel-toggle" aria-pressed={panel} aria-label={panel?'Ascunde panoul':'Arată panoul'} title={panel?'Ascunde panoul':'Arată panoul'} onClick={()=>setPanel(!panel)}>
      {panel?<PanelRightClose size={18}/>:<PanelRightOpen size={18}/>}
    </button>}
    <button className="hud-action sim-expand" aria-label={label} title={label} onClick={expand}><Icon size={18}/></button>
  </div>
 </div>
 return <div className="sim-title">
  <h1>Simulare</h1>
  <div className="sim-days" role="group" aria-label="Ziua festivalului">
   {dayNames.map((d,i)=><button key={d} title={d} aria-pressed={i===simDay} onClick={()=>startDay(i)}>
    <span>{d.split(',')[0]}</span> {d.split(', ')[1].split(' ')[0]}<em> iul.</em>
   </button>)}
  </div>
  <button className="sim-scenarios" onClick={toggleComparison} aria-expanded={!!compareOpen}
    aria-controls={compareOpen?'sim-scenarios':undefined} title="Compară scenarii" aria-label="Compară scenarii">
   <Scenarios size={17}/><span>Scenarii</span>
  </button>
  <div className="sim-conditions">
   <WeatherSymbol frame={frame} size={19}/><strong>{temp}°C</strong><span>{weatherNames[kind]}</span>
   <button onClick={shuffle} title="Meteo aleatoriu" aria-label="Meteo aleatoriu"><Shuffle size={16}/></button>
  </div>
  <time className="sim-now">{time(frame.minute)}<span>:<span ref={sec}>00</span></span>{frame.minute>=1440&&<sup>+1</sup>}</time>
  {!compareOpen&&<button className="sim-expand sim-panel-toggle" aria-pressed={panel} title={panel?'Ascunde panoul':'Arată panoul'} aria-label={panel?'Ascunde panoul':'Arată panoul'} onClick={()=>setPanel(!panel)}>
   {panel?<PanelRightClose size={18}/>:<PanelRightOpen size={18}/>}
  </button>}
  <button className="sim-expand" aria-label={label} title={label} onClick={expand}><Icon size={18}/></button>
 </div>
}
function zoneNote(z,frame){
 if(z.density!=null)return z.density.toFixed(2).replace('.',',')+' pers./m² la vârf'
 if(z.index<3){
  if(!z.show)return z.n?'Public în zona scenei':'Fără spectacol'
  const phase=z.show.start>frame.minute?time(z.show.start):isEvent(z.show)?'Moment artistic':'Live'
  return phase+' · '+z.show.name
 }
 return z.gate!=null||z.index===4?'Intrări și ieșiri':z.index===5?'Circulație pietonală':'Zona de servire'
}
function Schedule({result,frame,jump,onFocus,focus,full}){
 const {go,can,setConfig}=useUI()
 const {trains,barriers,open,close}=result
 const t=frame.minute
 const block=closedAt(barriers,t),waiting=queueSize(result,frame.instant??t)
 const [more,setMore]=useState(false)
 const upcoming=trains.filter(r=>r.end>t&&overlaps(r,open,close))
 const next=upcoming.find(r=>r.minute>=t)
 const ref=useRef()
 useEffect(()=>{
  const el=ref.current,active=el?.querySelector('[data-next=true]')
  if(active)el.scrollTop=Math.max(0,active.offsetTop-4)
 },[next,more])
 return <section className="sim-rail" data-expanded={more} data-blocked={!!block}>
  <div className="sim-rail-heading">
   <button onClick={()=>onFocus(railFocus)} aria-pressed={focus===railFocus} title="Localizează trecerea la nivel">
    {block?<AlertTriangle size={17}/>:<TrainFront size={17}/>}
    <strong>{block?'Barieră coborâtă':'Trenuri'}</strong>
    <span>{block?'până la '+time(block.end):next?'Următorul la '+next.time:'Fără treceri'}</span>
   </button>
   <button className="rail-toggle" onClick={()=>setMore(!more)} aria-expanded={more} aria-label="Orarul trenurilor"><ChevronDown size={16}/></button>
  </div>
  {waiting>0&&<p>{fmt(waiting)} persoane în așteptare la barieră</p>}
  <div className="sim-trains" ref={ref}>
   {upcoming.map(r=>{
    return <button key={r.id} data-next={next===r} data-active={r.start<=t&&t<r.end}
     title={r.name+' · Barieră coborâtă între '+time(r.start)+' și '+time(r.end)}
     onClick={()=>{jump(Math.max(open,r.start),railFocus);setMore(false)}}>
     <time>{r.time}{r.minute>=1440&&<sup>+1</sup>}</time>
     <span>{r.name}</span><small>{time(r.start)}–{time(r.end)}</small>
    </button>
   })}
   {!upcoming.length&&<p>{trains.length?'Nu mai sunt treceri programate.':'Nu sunt trenuri programate în această zi.'}</p>}
   {can('configurare')&&!full&&<button className="link" onClick={()=>{setConfig(c=>({...c,step:4}));go('configurare')}}>Editează orarul <ChevronRight size={14}/></button>}
  </div>
 </section>
}

function ZoneIcon({z}){
 const Icon=z.index<3?AudioLines:z.index===3?Martini:z.index===5?Footprints:DoorOpen
 return <Icon className="sim-zone-symbol" size={15}/>
}

export function Occupancy({frame,result,focus,onFocus,jump,full,close,twin}){
 const {total,entering,leaving}=frame
 const zones=displayZones(frame)
 const other=total-zones.reduce((sum,z)=>sum+z.n,0)
 const selected=zones.find(z=>z.index===focus)
 const busiest=useMemo(()=>{
  let top
  for(const p of twin.places){
   if(p.kind!=='bar')continue
   const stats=estimateWait(p,twin.visits,frame.instant??frame.minute)
   if(stats.here>(top?.here??0))top={...stats,name:p.name}
  }
  return top
 },[twin.places,twin.visits,frame.minute,frame.instant])
 return <aside className="sim-occupancy">
  <button className="sim-panel-close" title="Închide panoul" aria-label="Închide panoul" onClick={close}><X size={16}/></button>
  <div className="sim-total">
   <div><span>În festival</span><strong>{fmt(total)}</strong><small>din {fmt(result.attendance)} estimați</small></div>
   <div className="sim-flow"><span><ArrowDownLeft size={15}/>{fmt(entering)} intrări</span><span><ArrowUpRight size={15}/>{fmt(leaving)} ieșiri</span><small>în 5 min</small></div>
  </div>
  <div className="sim-areas">
   <div className="sim-subtitle"><h3>Ocupare</h3><span>Persoane</span><span>Nivel</span></div>
   <div className="sim-zones">
    {zones.map(z=><button key={z.index} aria-pressed={z.index===focus} onClick={()=>onFocus(z.index)}
     title={z.name+' · '+(z.density!=null?zoneNote(z,frame):fmt(z.n)+' persoane din '+fmt(z.cap))} data-density={z.density!=null} data-level={z.v>=100?'red':z.v>=80?'amber':'normal'}>
     <div><ZoneIcon z={z}/><strong>{z.name}</strong><small>{z.index===3&&busiest?busiest.name+' · '+busiest.wait+' min':zoneNote(z,frame)}</small></div>
     <span>{fmt(z.n)}</span><b>{z.v}%</b>
     <i><i style={{width:Math.min(100,z.v)+'%'}}/></i>
    </button>)}
    {!zones.length&&<p>Lipsesc zonele de analizat. Adaugă scene sau porți pe teren.</p>}
   </div>
   <small className="sim-other">{selected?.density!=null?zoneNote(selected,frame):selected?selected.name+' · '+fmt(selected.cap)+' locuri'+(selected.show?' · Popularitate '+(planningScore(selected.show)??50)+'/100':''):fmt(other)+' în spațiile comune'}</small>
  </div>
  {!full&&<Schedule {...{frame,result,jump,onFocus,focus,full}}/>}
 </aside>
}

export function History({timeline,frame,jump}){
 const [all,setAll]=useState(false)
 const events=useMemo(()=>[...timeline.values()].flat().sort((a,b)=>a.minute-b.minute),[timeline])
 const list=events.filter(e=>e.minute>frame.minute)
 return <section className="sim-log">
  <h3>Urmează în simulare</h3>
  <p>{list.length?'Selectează un eveniment pentru a vedea momentul pe hartă.':'Programul de astăzi s-a încheiat.'}</p>
  <div className="sim-list">{list.slice(0,all?list.length:5).map(e=>{
   const Icon=['busy','rail','weather'].includes(e.kind)?AlertTriangle:e.kind==='clear'?Check:Clock3
   return <button key={e.key} data-event={e.kind} onClick={()=>jump(e.minute,e.zone,e)}>
    <time>{time(e.minute)}</time><Icon size={16}/><div><strong>{e.title}</strong><small>{e.text}</small></div><ChevronRight size={15}/>
   </button>
  })}</div>
  {list.length>5&&<button className="link" onClick={()=>setAll(!all)}>{all?'Restrânge lista':'Vezi toate notificările'}</button>}
 </section>
}
