import React,{useMemo,useState} from 'react'
import {ArrowRight,BellRing,CalendarDays,Check,CheckCircle2,ChevronRight,Clock,CloudSun,Map,MapPin,Music2,Pencil,Train,Users,UserCheck,Video} from 'lucide-react'
import {Button,fmt,Photo,time,useUI,Wordmark} from './ui'
import {attendance,dailyHeadliners,isEvent,minutes,placed} from './lineup'
import {fingerprint,reviewSnapshot} from './configuration'
import {saveWeather} from './conditions'
import {WeatherEditor} from './weather-editor'
import {twinGeometry} from './twin-geometry'
import {loadLanes} from './lanes'
import {kind,title} from '../geo'

const quantity=(n,one,many)=>fmt(n)+' '+(n===1?one:(n%100>=20||n>0&&n%100===0?'de ':'')+many)

function Setting({icon:Icon,label,children,action,warning,changed,hint}){
 const Element=action?'button':'div'
 return <Element className="review-setting" title={hint} onClick={action||undefined}>
   <span className="review-icon"><Icon size={20} aria-hidden="true"/></span>
   <span className="review-detail"><strong>{label}{changed&&<em>Modificat</em>}</strong><span>{children}</span>{warning&&<small>{warning}</small>}</span>
   {action&&<ChevronRight size={18} aria-hidden="true"/>}
 </Element>
}

function ArtistPoster({artist}){
 const {slots,open}=useUI()
 const [failed,setFailed]=useState(null)
 const picture=artist.pop?.deezer?.picture
 const fallback=Number.isInteger(artist.photo)?artist.photo:[8,11,12][artist.day]
 return <button className="stage-poster" data-day={artist.day} onClick={()=>open('artist',artist)}>
   {picture&&picture!==failed?
    <img className="performer" src={picture} referrerPolicy="no-referrer" alt="" onError={()=>setFailed(picture)}/>:
    <Photo className="performer" i={fallback}/>}
   <span>Ziua {artist.day+1} · {(artist.s<3&&slots[artist.s])||'Fără scenă'}</span>
   <strong>{artist.name}</strong>
   <span>{time(artist.start)} – {time(artist.end)}</span>
 </button>
}

function Headliners(){
 const {go,shows}=useUI()
 const artists=useMemo(()=>dailyHeadliners(shows),[shows])
 return <section className="review-headliners">
   <div className="between">
     <h2>Capete de afiș</h2>
     <button className="link row" onClick={()=>go('program')}>Program complet <ArrowRight size={15}/></button>
   </div>
   {artists.length?<div className="review-posters" data-count={artists.length}>
     {artists.map(artist=><ArtistPoster key={artist.id} artist={artist}/>)}
   </div>:<p>Capetele de afiș apar după ce programezi primul concert.</p>}
 </section>
}

export function Dashboard(){
 const {go,can,open,notify,config,setConfig,event,plan,shows,slots,monitor,members,trains,forecasts,setForecasts}=useUI()
 const {details,confirmed}=config,edit=can('configurare')
 const [weatherDay,setWeatherDay]=useState(null)
 const lanes=useMemo(()=>loadLanes(plan,twinGeometry(plan)),[plan])
 const terrain=useMemo(()=>fingerprint(plan.features),[plan])
 const snapshot=useMemo(()=>reviewSnapshot({event,details,terrain,lanes,shows,trains,forecasts,members}),
   [event,details,terrain,lanes,shows,trains,forecasts,members])
 const changed=section=>!!confirmed&&confirmed[section]!==snapshot[section]
 const ready=!!confirmed&&!Object.keys(snapshot).some(changed)
 const stages=plan.features.filter(f=>kind(f)==='stage')
 const gates=plan.features.filter(f=>kind(f)==='exit')
 const start=minutes(event.open),end=minutes(event.close)
 const daily=attendance(event),peak=Math.max(...daily)
 const scheduled=shows.filter(placed),concerts=scheduled.filter(s=>!isEvent(s)).length
 const unplaced=shows.length-scheduled.length
 const missing=scheduled.filter(s=>s.s>=3||!slots[s.s]).length
 const outside=scheduled.filter(s=>s.start<start||s.end>end).length
 const temperatures=forecasts.flat().filter(w=>w.minute>=Math.floor(start/60)*60&&w.minute<end).map(w=>w.temp)
 const fixed=monitor.sources.filter(s=>!s.drone).length
 const admins=members.filter(m=>m.role==='admin').length
 const quick=(step,title)=>edit&&(()=>open('editSetup',{step,title}))
 const visit=page=>can(page)&&(()=>go(page))
 function confirm(){
   if(!edit)return
   setConfig(prev=>({...prev,confirmed:snapshot}))
   notify('Configurația a fost confirmată pentru această sesiune.')
 }
 function changeWeather(next){
   const days=forecasts.map((w,i)=>i===weatherDay?next:w)
   saveWeather(days)
   setForecasts(days)
   setWeatherDay(null)
   notify('Vremea simulată a fost actualizată.')
 }
 return <div className="festival-review">
  <div className="review-header">
    <h1>Configurația festivalului</h1>
    <div className="review-actions">
      <span className="review-status" data-ready={ready} role="status">
        {ready?<CheckCircle2 size={16}/>:<Clock size={16}/>}
        {ready?'Confirmată':confirmed?'Modificări neconfirmate':'De confirmat'}
      </span>
      {edit&&!ready?<Button variant="primary" icon={Check} onClick={confirm}>Confirmă configurația</Button>:
       can('simulare')?<Button variant="primary" onClick={visit('simulare')}>Deschide simularea <ArrowRight size={16}/></Button>:
       <Button variant="primary" onClick={visit('live')}>Monitorizare live <ArrowRight size={16}/></Button>}
    </div>
  </div>
  <div className="review-layout">
  <div className="review-plan">
  <section className="review-cover" aria-label="Datele festivalului">
    {changed('event')&&<small>Date modificate</small>}
    <h2>{event.name==='NIBIRU'?<Wordmark/>:event.name}</h2>
    <span><MapPin size={16}/>{event.place}</span>
    <span><CalendarDays size={16}/>{event.dates}</span>
    <span><Clock size={16}/>{event.open} – {event.close}</span>
    {edit&&<button aria-label="Editează datele festivalului" onClick={quick(0,'Datele festivalului')}><Pencil size={15}/>Editează</button>}
  </section>
  <section className="review-settings" aria-label="Setări curente">
    <Setting icon={Users} label="Participanți estimați" action={quick(1,'Participanți estimați')} changed={changed('attendance')}
      warning={peak>+event.total?'Estimarea zilnică depășește totalul de participanți unici.':null}>
      {fmt(+event.total)} unici · Vârf de {fmt(peak)} în ziua {daily.indexOf(peak)+1}
    </Setting>
    <Setting icon={Map} label="Teren GIS" action={visit('teren')} changed={changed('terrain')} hint={stages.slice(0,3).map(title).join(' · ')}
      warning={!stages.length?'Planul nu include scene.':!gates.length?'Planul nu include porți.':null}>
      {quantity(stages.length,'scenă','scene')} · {quantity(gates.length,'poartă','porți')} · {quantity(plan.features.length,'element','elemente')}
    </Setting>
    <Setting icon={Music2} label="Program artiști" action={visit('program')} changed={changed('program')}
      warning={!scheduled.length?'Programul este gol.':missing?quantity(missing,'moment','momente')+' fără scenă pe hartă':outside?quantity(outside,'moment','momente')+' în afara orelor festivalului':unplaced?quantity(unplaced,'moment neprogramat','momente neprogramate'):null}>
      {quantity(concerts,'concert','concerte')} · {quantity(scheduled.length-concerts,'moment special','momente speciale')}
    </Setting>
    <Setting icon={CloudSun} label="Vreme simulată" action={edit&&(()=>setWeatherDay(0))} changed={changed('weather')}>
      {Math.min(...temperatures)} – {Math.max(...temperatures)} °C · Prognoză pe {forecasts.length} zile
    </Setting>
    <Setting icon={Train} label="Acces și transport" changed={changed('access')} action={edit&&(()=>{setConfig(c=>({...c,step:4}));go('configurare')})}>
      {quantity(lanes.length,'traseu pietonal','trasee pietonale')} · {quantity(trains.length,'trecere de tren','treceri de tren')}
    </Setting>
    <Setting icon={Video} label="Camere și dronă" action={visit('camere')}>
      {quantity(fixed,'cameră fixă','camere fixe')} · {quantity(monitor.sources.length-fixed,'dronă','drone')}
    </Setting>
    <Setting icon={BellRing} label="Limite și alerte" action={quick(6,'Limite și alerte')} changed={changed('limits')}>
      Scene {details.stageLimit} · Zone de așteptare {details.queueLimit}
    </Setting>
    {can('echipa')&&<Setting icon={UserCheck} label="Echipă" action={visit('echipa')} changed={changed('team')}>
      {quantity(members.length,'membru','membri')} · {quantity(admins,'administrator','administratori')}
    </Setting>}
  </section>
  </div>
  <Headliners/>
  </div>
  {weatherDay!=null&&<WeatherEditor key={weatherDay} day={weatherDay} changeDay={setWeatherDay} forecast={forecasts[weatherDay]}
    minute={start} open={start} close={end} apply={changeWeather} cancel={()=>setWeatherDay(null)}/>}
 </div>
}
