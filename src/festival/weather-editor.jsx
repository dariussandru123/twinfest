import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Cloud,CloudLightning,CloudRain,Minus,Moon,Plus,RotateCcw,Sun,ThermometerSun,X} from 'lucide-react'
import {dayNames,time,useUI} from './ui'
import {weatherComparison} from './forecast'
import {initialWeather,weatherPresets,weatherPreset,weatherLevel,weatherRange,extremeHeat} from './conditions'
import './weather-editor.css'

const weatherIcons={cloudy:Cloud,storm:CloudLightning,rain:CloudRain,heat:ThermometerSun,clear:Sun}
export function WeatherSymbol({frame,size=21}){
  const Icon=frame.weather.kind==='clear'&&frame.minute>=1260?Moon:weatherIcons[frame.weather.kind]??Sun
  return <Icon size={size}/>
}

const label=minute=>time(minute)+(minute>=1440?' (+1)':'')
function difference(value){
  const n=Math.round(value*10)/10
  return (n>0?'+':'')+n.toLocaleString('ro-RO')+'%'
}

export function WeatherEditor({day,changeDay,forecast,minute,open,close,apply,cancel,program,variant}){
  const {event,shows,trains,slots}=useUI()
  const dialog=useRef()
  const hours=[open,...forecast.map(w=>w.minute).filter(t=>t>open&&t<close),close]
  const current=hours.findLastIndex(t=>t<=minute&&t<close)
  const [from,setFrom]=useState(hours[current])
  const [until,setUntil]=useState(hours[current+1])
  const at=t=>forecast.findLast(w=>w.minute<=t)??forecast[0]
  const [kind,setKind]=useState(at(from).kind)
  const [temp,setTemp]=useState(String(at(from).temp))
  const valid=temp.trim()!==''&&Number.isInteger(+temp)&&+temp>=-50&&+temp<=55
  const level=weatherLevel({kind,temp:+temp})
  const selected=kind==='heat'?level:kind
  const whole=from===open&&until===close
  const draft=useMemo(()=>valid?weatherRange(forecast,from,until,close,kind,+temp):null,
    [valid,forecast,from,until,close,kind,temp])
  const impact=useMemo(()=>draft&&weatherComparison(
    {event,shows:program??shows,trains,slots,day,weather:draft,variant:variant===2?-1:variant},
    weatherRange(forecast,from,until,close,'clear',25),from,until
  ),[draft,event,program,shows,trains,slots,day,variant,forecast,from,until,close])
  useEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  function start(t){
    setFrom(t)
    setUntil(hours[hours.indexOf(t)+1])
    setKind(at(t).kind)
    setTemp(String(at(t).temp))
  }
  function choose(key){
    const preset=weatherPreset(key,from)
    setKind(preset.kind)
    setTemp(String(preset.temp))
  }
  function submit(e){
    e.preventDefault()
    if(draft)apply(draft)
  }
  return <dialog className="weather-editor" aria-labelledby="weather-heading" ref={dialog}
    onCancel={cancel} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current)cancel()}}>
    <form onSubmit={submit}>
      <div className="weather-heading">
        <div><h2 id="weather-heading">Vreme simulată</h2>{!changeDay&&<p>{dayNames[day]}</p>}</div>
        <button type="button" aria-label="Închide setările meteo" onClick={cancel}><X size={19}/></button>
      </div>
      {changeDay&&<select aria-label="Ziua festivalului" value={day} onChange={e=>changeDay(+e.target.value)}>
        {dayNames.map((name,i)=><option key={i} value={i}>Ziua {i+1}</option>)}
      </select>}
      <div className="weather-period">
        <label>De la<select value={from} onChange={e=>start(+e.target.value)}>
          {hours.slice(0,-1).map(t=><option key={t} value={t}>{label(t)}</option>)}
        </select></label>
        <label>Până la<select value={until} onChange={e=>setUntil(+e.target.value)}>
          {hours.filter(t=>t>from).map(t=><option key={t} value={t}>{label(t)}</option>)}
        </select></label>
        <button type="button" aria-pressed={whole} onClick={()=>{
          if(whole)start(hours[current])
          else{setFrom(open);setUntil(close)}
        }}>Toată ziua</button>
      </div>
      <div className="weather-kinds" role="group" aria-label="Condiții meteo">
        {Object.entries(weatherPresets).map(([key,name])=><button type="button" key={key} aria-pressed={selected===key} onClick={()=>choose(key)}>
          <WeatherSymbol frame={{minute:from,weather:weatherPreset(key,from)}} size={20}/>
          <span>{name}</span>
        </button>)}
      </div>
      <div className="weather-temp">
        <label htmlFor="forecast-temp">Temperatură <span>°C</span></label>
        <div>
          <button type="button" aria-label="Scade temperatura" disabled={+temp<=-50} onClick={()=>setTemp(String(+temp-1))}><Minus size={16}/></button>
          <input id="forecast-temp" type="number" step="1" min="-50" max="55" value={temp} required onChange={e=>setTemp(e.target.value)}/>
          <button type="button" aria-label="Crește temperatura" disabled={+temp>=55} onClick={()=>setTemp(String(+temp+1))}><Plus size={16}/></button>
        </div>
      </div>
      {impact&&<div className="weather-effect" aria-live="polite">
        <p>Public mediu estimat față de cer senin la 25 °C</p>
        <div>
          {impact.site!=null&&<span>În festival <strong>{difference(impact.site)}</strong></span>}
          {impact.stages!=null&&<span>La scene <strong>{difference(impact.stages)}</strong></span>}
        </div>
        <p>{level==='storm'?'Sosirile întârzie, iar o parte din public pleacă mai devreme.':
          level==='extreme'?'Mai puțini spectatori la scene și mai multe opriri la baruri.':
          kind==='heat'||+temp>=32?'De la '+extremeHeat+' °C simulăm caniculă extremă.':
          kind==='rain'?'Ploaia ușoară întârzie puțin sosirile.':
          'Vremea are un efect redus asupra prezenței.'}</p>
      </div>}
      {!valid&&<p role="alert">Introdu un număr întreg între −50 și 55 °C.</p>}
      <div className="weather-actions">
        <button type="button" title="Restabilește prognoza inițială pentru întreaga zi" onClick={()=>apply(initialWeather()[day])}>
          <RotateCcw size={14}/> Prognoza inițială
        </button>
        <button className="btn primary" type="submit" disabled={!valid}>Aplică</button>
      </div>
    </form>
  </dialog>
}
