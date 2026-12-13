import React,{useEffect,useId,useMemo,useRef,useState} from 'react'
import {Play,Pause,RotateCcw,ChevronRight,X} from 'lucide-react'
import {WeatherSymbol,WeatherEditor} from './weather-editor'
import {SimHeader,History,Occupancy,tone} from './simulation-panel'
import {playbackEvents,pauseSeconds,toastSeconds,displayZones} from './simulation-events'
import {preparedEvents} from './prepared-crowd'
import {railFocus,overlaps} from './trains.js'
import {Atlas} from '../signs'
import {useUI,Button,IconButton,Tabs,dayNames,fmt,time} from './ui'
import {randomWeather,saveWeather,weatherLabel} from './conditions'
import {useForecast,pressureWindows,frameIndex} from './use-forecast'
import {TwinMap,useTwin} from './twin-map'
import {ScenarioPanel} from './scenario-panel'


function WeatherStrip({frames,frame,jump}){
  // Sample the effective forecast, including scenario overrides.
  const strip=useRef()
  const hour=Math.floor(frame.minute/60)
  const hours=frames.filter((f,i)=>!i||Math.floor(f.minute/60)!==Math.floor(frames[i-1].minute/60))
  useEffect(()=>{
    const node=strip.current,chosen=node.querySelector('[aria-pressed=true]')
    if(chosen)node.scrollLeft=chosen.offsetLeft+(chosen.offsetWidth-node.clientWidth)/2
  },[hour,frames])
  return <section className="sim-hours" ref={strip} aria-label="Prognoza pe ore">
    {hours.map(f=><button key={f.minute} onClick={()=>jump(f.minute)}
      title={time(f.minute)+' · '+weatherLabel(f.weather)+' · '+f.weather.temp+'°C'}
      aria-label={time(f.minute)+' · '+weatherLabel(f.weather)+' · '+f.weather.temp+'°C'}
      aria-pressed={Math.floor(f.minute/60)===hour}
      data-wet={['rain','storm'].includes(f.weather.kind)}>
      <time>{time(f.minute)}</time><WeatherSymbol frame={f} size={18}/><strong>{f.weather.temp}°</strong>
    </button>)}
  </section>
}

function Player({result,frame,playing,hold,toggle,speed,setSpeed,jump,focus,restart,timeline}){
  const stops=useMemo(()=>[...timeline.values()].flat().filter(e=>e.pause).sort((a,b)=>a.minute-b.minute),[timeline])
  const chartFill=useId()
  const next=stops.find(e=>e.minute>frame.minute)
  const {frames,open,close}=result
  const zone=displayZones(frame).find(z=>z.index===focus)
  const [hover,setHover]=useState(null)
  const {points,peak,windows,ticks}=useMemo(()=>{
    const points=frames.map(f=>zone?displayZones(f).find(z=>z.index===focus)?.n??0:f.total)
    const peak=Math.max(...points,1)
    const ticks=[open]
    const stride=[30,60,120,180,240,300].find(s=>s>=(close-open)/7)
    for(let i=Math.ceil(open/stride)*stride;i<close-stride*.6;i+=stride)if(i-open>=stride*.6)ticks.push(i)
    ticks.push(close)
    // Plot the worst occupancy per interval. A peak in a ten-minute
    // changeover must not mark the entire concert as over capacity.
    const windows=[]
    frames.slice(0,-1).forEach((f,i)=>{
      const v=Math.max(0,...displayZones(f).filter(z=>!zone||z.index===focus).map(z=>z.v))
      if(v<80)return
      const color=tone(v),last=windows.at(-1),end=frames[i+1].minute
      if(last?.color===color&&last.end===f.minute)last.end=end
      else windows.push({start:f.minute,end,color})
    })
    return {points,peak,windows,ticks}
  },[frames,focus])
  const position=t=>(t-open)/(close-open)*100
  const line=points.map((n,i)=>position(frames[i].minute)+','+(34-32*n/peak)).join(' ')
  const over=hover==null?null:result.counts[hover-open]
  return <div className="sim-player">
    <div className="sim-scrub">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={chartFill} x2="0" y2="100%">
            <stop stopColor="var(--pink)" stopOpacity=".4"/>
            <stop offset="1" stopColor="var(--pink)" stopOpacity=".07"/>
          </linearGradient>
        </defs>
        <polygon points={'0,34 '+line+' 100,34'} fill={'url(#'+chartFill+')'}/>
        <polyline points={line} fill="none" vectorEffect="non-scaling-stroke" stroke="var(--accent)" strokeWidth="1.5"/>
        <rect y="36" height="4" width="100" fill="var(--line)"/>
        {windows.map(({start,end,color},i)=><rect key={i} x={position(start)} y="36" height="4" width={position(end)-position(start)} fill={color}/>)}
      </svg>
      {ticks.map((t,i)=><time className={i===0?'first':i===ticks.length-1?'last':''} key={t} style={{left:position(t)+'%'}}>{time(t)}</time>)}
      {result.trains.filter(t=>t.end>frame.minute&&overlaps(t,open,close)).map(t=><i className="sim-rail-tick" key={t.id} style={{left:position(Math.max(open,t.start))+'%',width:(Math.min(close,t.end)-Math.max(open,t.start))*100/(close-open)+'%'}}/>)}
      <i className="sim-needle" style={{left:position(frame.minute)+'%'}}/>
      <input type="range" min={open} step={1} max={close} aria-label="Ora simulării" aria-valuetext={time(frame.minute)} value={frame.minute}
        onChange={e=>jump(+e.target.value)}
        onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.round(open+(close-open)*Math.max(0,Math.min(1,(e.clientX-r.left-8)/(r.width-16)))))}}
        onPointerLeave={()=>setHover(null)} onPointerUp={()=>setHover(null)}/>
      {over&&<span className="sim-tip" style={{'--hover-at':position(over.minute)+'%'}}>{time(over.minute)} · {fmt(zone?displayZones(over).find(z=>z.index===focus)?.n??0:over.total)} pers.</span>}
    </div>
    <div className="sim-scope">{zone?zone.name:'Public total'}<small>{hold?'Pauză automată':playing?'În redare':'În pauză'}</small></div>
    <div className="sim-controls">
      <IconButton icon={RotateCcw} label={'Reia festivalul din prima zi, ora '+time(open)} onClick={restart}/>
      <IconButton className="iconbtn sim-play" icon={playing?Pause:Play} label={hold?'Rămâi în pauză':playing?'Pauză':'Redă'} onClick={toggle}/>
      <select aria-label="Viteza redării" title={speed<.5?'Un minut de festival în '+.5/speed+' secunde':speed===.5?'Un minut de festival pe secundă':2*speed+' minute de festival pe secundă'} value={speed} onChange={e=>setSpeed(+e.target.value)}>
        {[.1,.25,.5,1,2,4,8].map(v=><option key={v} value={v}>{v.toLocaleString('ro-RO')}×</option>)}
      </select>
    </div>
    {next&&<button className="sim-next" title={next.title} onClick={()=>jump(next.minute,next.zone,next)}>
      <span><small>Urmează la {time(next.minute)}</small><strong>{next.title}</strong></span>
      <ChevronRight size={16}/>
    </button>}
  </div>
}

function cause(window,result){
  const {zone,peak}=window
  const frame=result.frames[frameIndex(result.frames,peak)]
  if(zone.show)return zone.show.name
  if(zone.index===4)return frame.entering>=frame.leaving?'Val de sosiri':'Val de plecări'
  if(zone.index===5){
    const flow=[...frame.flows].sort((a,b)=>b.n-a.n)[0]
    const name=i=>frame.zones.find(z=>z.index===i)?.name
    if(flow)return name(flow.from)+' → '+name(flow.to)
  }
  return weatherLabel(frame.weather)+' · '+frame.weather.temp+'°C'
}

function DailyPeaks({result,jump,minute}){
  const periods=useMemo(()=>pressureWindows(result.frames),[result.frames])
  const [all,setAll]=useState(false)
  const upcoming=periods.filter(w=>w.peak>minute)
  const list=all?upcoming:[...upcoming].sort((a,b)=>b.zone.v-a.zone.v).slice(0,5).sort((a,b)=>a.start-b.start)
  return <section className="sim-peaks">
    <h3>Vârfuri de aglomerație</h3>
    <p>{!upcoming.length?'Nu mai sunt vârfuri prognozate astăzi.':'Selectează un vârf pentru a vedea zona pe hartă.'}</p>
    <div className="sim-list">{list.map(w=><button key={w.start+'-'+w.zone.index} onClick={()=>jump(w.peak,w.zone.index)}>
      <time>{time(w.start)} – {time(w.end)}</time><div><strong>{w.zone.name}</strong><small>{cause(w,result)}</small></div>
      <span><b style={{color:tone(w.zone.v)}}>{w.zone.v}%</b><small>la {time(w.peak)}</small></span><ChevronRight size={16}/>
    </button>)}</div>
    {upcoming.length>5&&<button className="link" onClick={()=>setAll(!all)}>{all?'Doar cele mai aglomerate 5 intervale':'Vezi toate cele '+upcoming.length+' intervale'}</button>}
  </section>
}
export function Simulation({onBackground,requestedZone}){
  const {go,can,zone:activeZone,setZone,simDay,setSimDay,simMinute,setSimMinute,forecasts,setForecasts,compareOpen,setCompareOpen,shows}=useUI()
  const zone=requestedZone??activeZone
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(.5),map=useRef()
  const [preview,setPreview]=useState(null),[alternate,setAlternate]=useState(false)
  const [full,setFull]=useState(false),[panel,setPanel]=useState(true)
  const [editingWeather,setEditingWeather]=useState(false)
  const [minimal,setMinimal]=useState(false)
  const [fullPanel,setFullPanel]=useState(false)
  const panelOpen=(full?fullPanel:panel)&&!minimal
  function changePanel(open){
    if(open)setMinimal(false)
    if(full)setFullPanel(open)
    else setPanel(open)
  }
  const [hold,setHold]=useState(null),[messages,showMessages]=useState(null)
  const variant=alternate&&preview?preview.id:-1
  const [program,setProgram]=useState(null)
  const demand=useForecast(variant,program)
  const twin=useTwin(demand)
  const {open,close}=demand
  const {counts,timeline}=useMemo(()=>preparedEvents(demand,twin.motion),[demand,twin.motion])
  const result=useMemo(()=>({...demand,counts,frames:demand.frames.map(f=>counts[f.minute-open])}),[counts,demand,open])
  const [instant,setInstant]=useState(null),[replay,restartView]=useState(0)
  const current=Math.max(open,Math.min(close,simMinute??open))
  const frame=useMemo(()=>{
    const estimate=counts[current-open]
    if(!twin.motion||instant==null||Math.floor(instant)!==current||instant===current)return estimate
    return {...twin.motion.countFrame({...estimate,minute:instant}),minute:current,instant}
  },[counts,current,twin.motion,open,instant])
  const clock=useRef({minute:frame.minute,draw:null})
  const focus=zone===railFocus&&twin.geometry.rail||displayZones(frame).some(z=>z.index===zone)?zone:-1
  const toggleZone=i=>setZone(i===focus?-1:i)
  const lastDay=simDay===dayNames.length-1
  const opening=useRef(true)

  useEffect(()=>{
    function changed(){setFull(document.fullscreenElement===map.current)}
    function escape(e){if(e.key==='Escape'&&!e.defaultPrevented&&!document.fullscreenElement)setFull(false)}
    document.addEventListener('fullscreenchange',changed)
    window.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('fullscreenchange',changed)
      window.removeEventListener('keydown',escape)
    }
  },[])
  async function expand(){
    if(full){
      if(document.fullscreenElement===map.current)await document.exitFullscreen().catch(()=>{})
      setFull(false)
    }else{
      setFull(true)
      try{await map.current.requestFullscreen?.()}catch{/* CSS fallback for embedded browsers. */}
    }
  }
  useEffect(()=>{
    if(messages?.length===0)return
    // Minor notices expire in real time even when a different event pauses playback.
    const expiry=messages?.[0]?.expiresAt&&Math.min(...messages.map(n=>n.expiresAt))
    const id=setTimeout(()=>{
      if(!expiry)showMessages([])
      else showMessages(list=>list?.filter(n=>n.expiresAt>Date.now())??[])
    },expiry?Math.max(0,expiry-Date.now()):toastSeconds*1000)
    return ()=>clearTimeout(id)
  },[messages,simDay,replay])
  useEffect(()=>{
    if(!hold||editingWeather)return
    const id=setTimeout(()=>{
      if(hold.seconds<=1){resume();return}
      setHold({...hold,seconds:hold.seconds-1})
    },1000)
    return ()=>clearTimeout(id)
  },[hold,editingWeather])
  useEffect(()=>{
    if(!playing||hold||editingWeather)return
    let id,previous,closedAt
    const c=clock.current
    function tick(now){
      const elapsed=previous==null?0:Math.min(120,now-previous)
      previous=now
      const target=Math.min(close,c.minute+elapsed*speed/500)
      const {stop:events,notices}=playbackEvents(timeline,opening.current&&c.minute===open?open-1:c.minute,target)
      if(notices.length){
        const now=Date.now()
        const hints=notices.filter(n=>n.pause===false).map(n=>({...n,expiresAt:now+toastSeconds*1000}))
        showMessages(old=>[...hints,...(old??[]).filter(n=>n.expiresAt>now)].slice(0,2))
      }
      opening.current=false
      const minute=events?.[0].minute??target
      const changed=Math.floor(minute)!==Math.floor(c.minute)
      // Refresh local density between minute ticks at slow playback speeds.
      const subdivisions=minute<open+15||zone===railFocus?5:speed<=.5?4:speed<=1?2:1
      if(events||subdivisions>1&&Math.floor(minute*subdivisions)!==Math.floor(c.minute*subdivisions))setInstant(minute)
      c.minute=minute
      c.draw?.(minute)
      c.seconds?.(minute)
      if(changed)setSimMinute(Math.floor(minute))
      if(events){
        setHold({events:events.filter(n=>n.pause!==false),seconds:pauseSeconds})
        return
      }
      if(minute===close){
        if(lastDay){setPlaying(false);return}
        closedAt??=now
        if(now-closedAt>=400){
          c.minute=open
          opening.current=true
          setInstant(null)
          showMessages(null)
          setSimMinute(open)
          setSimDay(simDay+1)
          setZone(-1)
          return
        }
      }
      id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[playing,hold,editingWeather,speed,simDay,open,close,lastDay,timeline,zone])
  function move(minute){
    setInstant(null)
    setHold(null)
    showMessages(null)
    clock.current.minute=minute
    clock.current.draw?.(minute)
    clock.current.seconds?.(minute)
    setSimMinute(minute)
  }
  function startDay(day,play=false){
    opening.current=true
    restartView(i=>i+1)
    move(open)
    setSimDay(day);setZone(-1)
    setProgram(play?shows:null)
    setPlaying(play)
  }
  function pause(){
    if(hold)showMessages([])
    setHold(null)
    setPlaying(false)
    setInstant(clock.current.minute)
  }
  function toggle(){
    if(playing){pause();return}
    if(frame.minute===close){startDay(lastDay?0:simDay+1,true);return}
    if(!program)setProgram(shows)
    // A selected event belongs to the manual preview, not the next playback tick.
    showMessages(old=>old?.filter(n=>!n.pause)??old)
    setPlaying(true)
  }
  function jump(minute,i=focus,event){
    opening.current=false
    move(Math.max(open,Math.min(close,minute)))
    showMessages(event?[event]:timeline.get(minute)??[])
    setPlaying(false);setZone(i)
  }
  function visit(minute,i,event){
    jump(minute,i,event)
    map.current.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function applyWeather(next){
    setEditingWeather(false)
    pause()
    showMessages([])
    if(variant===2)setAlternate(false)
    const days=forecasts.map((w,i)=>i===simDay?next:w)
    saveWeather(days)
    setForecasts(days)
  }
  function shuffle(){
    applyWeather(randomWeather(forecasts[simDay],frame.minute))
  }
  useEffect(()=>{
    if(!compareOpen)return
    pause()
    if(!full)map.current?.scrollIntoView({block:'nearest'})
  },[compareOpen])
  function showVariant(choice,change){
    setPreview(choice)
    setAlternate(true)
    setCompareOpen(false)
    jump(change?.minute??frame.minute,change?.zone.index??-1)
  }
  function switchPlan(i){
    pause()
    showMessages([])
    setAlternate(!!i)
  }
  function resume(){
    showMessages(old=>(old??[]).filter(n=>n.expiresAt>Date.now()))
    setHold(null)
  }
  function dismiss(key){
    showMessages(old=>(old??[]).filter(n=>n.key!==key))
  }
  const events=messages??timeline.get(current)
  return <div className="simulation">
    {!result.acts.length&&<p>Nu sunt spectacole programate în această zi.</p>}
    <div className="sim-console" ref={map} data-full={full}>
      <SimHeader {...{result,frame,simDay,startDay,shuffle,full,expand,clock,compareOpen,jump}} panel={panelOpen} setPanel={changePanel} editWeather={()=>setEditingWeather(true)}/>
      {editingWeather&&<WeatherEditor program={program} variant={variant} day={simDay} forecast={forecasts[simDay]} minute={frame.minute} open={open} close={close} apply={applyWeather} cancel={()=>setEditingWeather(false)}/>}
      {preview&&<div className="sim-comparison">
        <Tabs value={Number(alternate)} values={['Plan inițial',preview.name]} onChange={switchPlan}/>
        {variant===0&&<p>{result.shifted?result.shifted.name+' · '+time(result.shifted.start)+' – '+time(result.shifted.end):'Nu există un interval liber pentru decalare.'}</p>}
        <IconButton label="Revino la planul inițial" icon={X} onClick={()=>{switchPlan(0);setPreview(null)}}/>
      </div>}
      <div className="sim-stage" data-wide={!panelOpen&&!compareOpen}>
        <TwinMap key={simDay+'-'+replay} {...{result,frame,clock,focus,twin,hold,pause,minimal,setMinimal}} playing={playing&&!hold}
          resume={resume} dismiss={dismiss} eventGroup={events} onFocus={toggleZone} onBackground={onBackground}/>
        {compareOpen?<ScenarioPanel program={program} preview={showVariant} close={()=>setCompareOpen(false)}/>:
         panelOpen&&<Occupancy {...{result,frame,focus,jump,full,twin}} close={()=>changePanel(false)} onFocus={toggleZone}/>}
      </div>
      <Player {...{result,frame,playing,hold,toggle,speed,setSpeed,jump,focus,timeline}} restart={()=>startDay(0)}/>
    </div>
    <WeatherStrip frames={result.frames} frame={frame} jump={visit}/>
    <div className="sim-details">
      <History timeline={timeline} frame={frame} jump={visit}/>
      <DailyPeaks result={result} jump={visit} minute={current}/>
    </div>
    <div className="between wrap sim-actions">
      <details>
        <summary>Cum funcționează simularea?</summary>
        <p>Siluetele deschise la culoare reprezintă grupurile din exterior. La poartă trec în turcoaz. Galbenul și roșul indică aglomerația. Mărește harta ca să vezi persoanele din grup.</p>
        <p>Pe etichetele localurilor vezi câți clienți sunt acolo și cât ai aștepta să fii servit. În „Locații” poți sorta după clienți sau așteptare. Estimarea folosește sosirile grupurilor, tipul localului și numărul presupus de puncte de servire.</p>
        <p>Popularitatea artistului atrage mai mulți clienți la barurile de lângă scenă. Estimăm capacitatea barurilor după câte persoane pot servi în șapte minute. Pe aleea centrală, procentul indică densitatea maximă locală. Galbenul începe la 1,5 persoane/m² și roșul la 3 persoane/m².</p>
        <p>Programul, popularitatea artiștilor și vremea modifică distribuția publicului. Numărăm participanții după ce trec de poartă. La viteza 0,5×, o secundă de redare reprezintă un minut de festival.</p>
        <p>Trenurile trec fără oprire. În scenariul demo, aproximativ 65% din sosiri trec pe la barieră spre poarta 1. Ceilalți folosesc poarta 2. Poți modifica intervalele în Configurare → Acces și transport.</p>
        <p>Galbenul afișează o notificare discretă. La roșu, la concerte și la alerte, redarea se oprește patru secunde. Butonul Pauză anulează reluarea automată. Pragurile, capacitățile și timpii sunt estimări demonstrative, fără calibrare în teren.</p>
      </details>
      {can('teren')&&<Button icon={Atlas} onClick={()=>go('teren')}>Deschide Teren GIS</Button>}
    </div>
  </div>
}
