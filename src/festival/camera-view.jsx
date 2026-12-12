import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {Info,Plus,Play,Pause,Square,ChevronRight,RefreshCw,Repeat2,Maximize} from 'lucide-react'
import {Atlas,Camera,Broadcast,Drone} from '../signs'
import {Button,Head,Panel,Photo,Select,Tabs,Tag,colors,fmt,useUI} from './ui'
import {clock,MAX_AGE,snapshot} from './monitoring'
import {activeFeeds,cameraConfig,frameKey,BATCH_SIZES,complete,displayed} from './frame-stream'
import {cameraReference,cameraScene} from './camera-scene'
import {frameInterval,replayInterval,overviewName} from './camera-profile'
import {drawOverview} from './drone-preview'
import {dronePhotoPath,matchesDronePhoto,usesDronePhoto} from './drone-reference'
import {densityColors,densityLabels} from '../photo-layer'
import {DayCamera} from './day-camera'
import {ThermalDetections} from './thermal-zoom'
import {overviewAt} from './camera-scene'

const labelMode=m=>m==='thermal'?'Termoviziune':'Color'
const minutes=frameInterval/60
function generationDuration(count){
 const duration=(count-1)*minutes
 return Math.floor(duration/60)+' h'+(duration%60?' '+duration%60+' min':'')
}
function NextFrame({at}){
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{
  const timer=setInterval(()=>setNow(Date.now()),1000)
  return ()=>clearInterval(timer)
 },[])
 const left=Math.max(0,Math.ceil((at-now)/1000))
 return <>Următoarea generare în {Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</>
}
function useFeeds(){
 const {studio}=useUI()
 return useSyncExternalStore(studio.subscribe,studio.getSnapshot,studio.getSnapshot)
}
function Latest({z,card=false}){
 const {open}=useUI()
 const feeds=useFeeds()
 const choices=Object.values(feeds).filter(f=>f.zone===z.index)
 const feed=choices.sort((a,b)=>Number(b.active)-Number(a.active)||(b.history.at(-1)?.receivedAt??0)-(a.history.at(-1)?.receivedAt??0))[0]
 const frame=displayed(feed)
 const source=z.sources.find(s=>s.id===feed?.id)||z.sources[0]
 const fixed=z.sources.length
 const picture=<div className={'camera-view'+(source.online?'':' offline')}>
   {frame?<img className="generated-frame" alt={'Simulare AI · '+labelMode(frame.mode)} src={frame.image}/>:<Photo i={z.img}/>}
   <span className="live">{feed?.playing&&<i/>}{!card?z.name:feed?feed.id:<><Camera size={14}/>{fixed+(fixed===1?' fixă':' fixe')}</>}</span>
   <span className="cam-time">{clock(frame?.at??source.t)}</span>
   <span className="frame-caption">{feed?.active?'Cadre · '+feed.history.length+'/'+feed.limit:feed&&!complete(feed)?'Generare oprită':frame?'AI · '+labelMode(frame.mode)+' · '+(feed.index+1)+'/'+feed.limit:'Imagine exemplu'}</span>
 </div>
 return <button className={card?'panel cam':'zone-picture'} onClick={()=>open('camera',{zone:z.index,id:source.id,mode:feed?.mode})}>
  {picture}
  {card&&<><div className="between"><strong>{z.name}</strong><Tag c={source.online?colors[3]:colors[4]} dot>{!source.online?'Fără semnal':feed?.active?'În pregătire':feed?.playing?'Redare AI':complete(feed)?'În pauză':'Online'}</Tag></div>
   <p>{z.n===null?'Ultimul cadru exclus din estimare':'≈ '+fmt(z.n)+' persoane în zonă · '+z.v+'%'}</p></>}
 </button>
}
export function ZonePicture({zone}){
 const {monitor}=useUI()
 const z=monitor.zones.find(z=>z.index===zone)
 return z?<Latest z={z}/>:null
}
function AerialPreview({mode,scene}){
 const {plan,monitor}=useUI()
 const canvas=useRef(null)
 const {slots,hazards,drone:{t}}=monitor
 useEffect(()=>{
  const {zones,conditions}=snapshot(t,slots,hazards)
  const heat=conditions.bodies.map(b=>({position:overviewAt(plan,b.spot.point)}))
  drawOverview(canvas.current,plan,scene,zones,mode,t,heat)
 },[plan,scene,slots,hazards,t,mode])
 return <canvas className="generated-frame" width="1280" height="720" ref={canvas}
   role="img" aria-label={overviewName+' · '+labelMode(mode)+' · simulare GIS'}/>
}
function DronePanel({mode,choose,view}){
 const {plan,monitor}=useUI()
 const [album,showAlbum]=useState(true)
 const {drone}=monitor
 const scene=useMemo(()=>cameraScene(plan,drone),[plan])
 const feed=useFeeds()[frameKey(drone.id,mode)],frame=displayed(feed)
 const registered=matchesDronePhoto(scene)
 const sample=!frame&&mode==='rgb'&&registered
 if(album&&registered)return <DayCamera {...{scene,mode,choose}} openMode={next=>{choose(next);showAlbum(false)}}/>
 return <section className="panel drone-panel">
  <button className="camera-view" onClick={view} aria-label={'Deschide vederea aeriană · '+labelMode(mode)}>
   {sample?<img className="generated-frame" src={dronePhotoPath} alt="Fotografie etalon a festivalului"/>:
    frame?<img className="generated-frame" src={frame.image} alt={'Cadru AI · '+labelMode(mode)}/>:<AerialPreview {...{mode,scene}}/>}
   <span className="live"><Drone size={16}/>{drone.id}</span>
   {!sample&&<span className="cam-time">{clock(frame?.at??drone.t)}</span>}
   <span className="frame-caption">{sample?'Fotografie etalon':frame?'Cadru AI':'Simulare GIS'} · {labelMode(mode)}</span>
  </button>
  <div className="drone-details">
   <div className="between wrap"><h3>{overviewName}</h3>
    <Tag c={colors[3]} dot>{feed?.active?feed.nextAt?'În așteptare':'Se generează':feed?.playing?'Redare AI':complete(feed)?'În pauză':'Online'}</Tag>
   </div>
   <p>Vedere aeriană · altitudine virtuală {fmt(scene.camera.position[2])} m</p>
   <Tabs values={['Color','Termoviziune']} value={mode==='thermal'?1:0} onChange={i=>choose(i?'thermal':'rgb')}/>
   <p>{sample?'Fotografia ghidează aspectul cadrelor AI. Pozițiile scenelor vin din planul GIS.':mode==='thermal'?'În simularea termică, zonele calde apar mai luminoase.':'Vedere de ansamblu a terenului din planul GIS.'}</p>
   <button className="row link" onClick={view}>Deschide drona <ChevronRight size={17}/></button>
   {registered&&<button className="row link" onClick={()=>showAlbum(true)}>Înapoi la ziua 1 <ChevronRight size={17}/></button>}
  </div>
 </section>
}
export function ActiveSimulations({floating=false}){
 const {studio,open}=useUI()
 const list=Object.values(useFeeds()).filter(f=>f.active||!floating&&!complete(f))
 if(!list.length)return null
 if(floating)return <div className="studio-float"><button onClick={()=>open('camera',list[0])}><Broadcast size={16}/>Cadre AI · {list.length}</button><button onClick={studio.stopAll}>Oprește tot</button></div>
 return <div className="runs">{list.map(feed=>{
  const key=frameKey(feed.id,feed.mode)
  return <div className="run" key={key}>
   <button onClick={()=>open('camera',feed)}><b>{feed.id} · {labelMode(feed.mode)}</b>
    <span className="frame-countdown">{feed.history.length} / {feed.limit} cadre · {feed.active?feed.nextAt?<NextFrame at={feed.nextAt}/>:'În pregătire':feed.error||'Generare oprită'}</span></button>
   {feed.active&&<button className="link" onClick={()=>studio.stop(key)}>Oprește</button>}
  </div>
 })}</div>
}
export function Cameras(){
 const [tab,pick]=useState(0),{open,monitor,go,can}=useUI()
 const [mode,choose]=useState('rgb')
 const {online,sources,zones,drone}=monitor
 const filtered=zones.filter(z=>[true,z.n!==null,false,z.n===null][tab])
 const view=()=>open('camera',{id:drone.id,mode})
 return <>
  <Head title="Surse video" sub={online+' din '+sources.length+' surse online · Un cadru la '+minutes+' min'}>
   <Button icon={Info} onClick={()=>open('method')}>Cum estimăm</Button>
   {can('editCameras')&&<><Button icon={Plus} onClick={()=>open('form',{title:'Adaugă o cameră fixă',wizard:'camera'})}>Adaugă cameră</Button>
    <Button icon={Play} onClick={view}>Simulează cadre AI</Button></>}
  </Head>
  <div className="between wrap"><Tabs values={['Toate','Online','Dronă','Fără semnal']} value={tab} onChange={pick}/>
   <p className="row"><Broadcast size={16}/>Demo · {clock(monitor.at)}</p>
  </div>
  <ActiveSimulations/>
  {tab!==3&&<ThermalDetections/>}
  {tab!==3&&<DronePanel {...{mode,choose,view}}/>}
  {filtered.length>0&&<div className="cam-grid">{filtered.map(z=><Latest z={z} key={z.index} card/>)}</div>}
  {tab!==2&&!filtered.length&&<Panel><p>{zones.length?'Nicio zonă pentru acest filtru.':'Nu există camere fixe pe acest plan.'}</p>{!zones.length&&can('teren')&&<Button onClick={()=>go('teren')}>Deschide Teren GIS</Button>}</Panel>}
 </>
}

function useConnection(enabled){
 const [state,set]=useState(null),[attempt,retry]=useState(0)
 useEffect(()=>{
   if(!enabled)return
   let current=true
   set(null)
   cameraConfig().then(data=>{if(current)set(data.configured?data:{error:'Generarea imaginilor nu este configurată pe server.'})})
     .catch(e=>{if(current)set({error:e.message})})
   return ()=>{current=false}
 },[attempt,enabled])
 return [state,()=>retry(t=>t+1)]
}
function CaptureControls({source,mode,feed,length,pick}){
 const {studio}=useUI()
 const ready=complete(feed),key=frameKey(source.id,mode)
 const [connection,retry]=useConnection(source.online&&!ready&&!feed?.active)
 const [failure,setFailure]=useState(''),[confirm,ask]=useState(false)
 const other=activeFeeds(useFeeds()).find(f=>f.id===source.id&&f.mode!==mode)
 const received=feed?.history.length||0
 const limit=received?feed.limit:BATCH_SIZES[length]
 const error=failure||connection?.error||feed?.error
 function start(){
  setFailure('')
  try{studio.begin(source.id,mode,limit,connection.profileId)}catch(e){setFailure(e.message)}
 }
 async function remove(){
  ask(false)
  try{await studio.forget(key);setFailure('')}catch(e){setFailure(e.message)}
 }
 if(!source.online)return <p>Generarea e oprită pentru sursele fără semnal.</p>
 if(feed?.active)return <div className="capture-controls">
  <div className="between"><strong>Se pregătește seria</strong><span>{received} / {limit}</span></div>
  <progress value={received} max={limit} aria-label="Cadre pregătite"/>
  <p className="frame-countdown">{feed.history.at(-1)?.analysis?.status==='pending'?'Se analizează imaginea…':feed.nextAt?<NextFrame at={feed.nextAt}/>:'Se generează un cadru…'}</p>
  <p>Generăm un cadru la {minutes} de minute. Poți închide previzualizarea. Lasă fila deschisă pentru ca seria să continue.</p>
  {feed.stored===false&&<p>Stocare indisponibilă. Cadrele rămân doar în această pagină.</p>}
  <Button icon={Square} onClick={()=>studio.stop(key)}>Oprește generarea</Button>
  {!feed.nextAt&&<p>Cadrul în curs poate fi taxat.</p>}
 </div>
 if(other&&!ready)return <><p>Se pregătește seria · {labelMode(other.mode)}</p><Button icon={Square} onClick={()=>studio.stop(frameKey(other.id,other.mode))}>Oprește generarea</Button></>
 return <div className="capture-controls">
  {ready?<div className="series-summary">
   <strong>{limit} cadre · {limit*replayInterval} s în buclă</strong>
   <p>Interval de generare · {minutes} min</p>
   <p>{feed.stored===true?'Serie salvată în acest browser.':feed.stored===false?'Stocare indisponibilă. Seria rămâne deschisă doar în această pagină.':'Se salvează în browser…'} Redarea nu consumă credit.</p>
  </div>:<>
   {received?<strong>{received} din {limit} cadre pregătite</strong>:<div className="field">Seria de imagini
    <Select label="Număr de cadre" options={BATCH_SIZES.map(n=>n+' cadre · aprox. '+generationDuration(n))} value={length} onChange={v=>pick(+v)}/>
   </div>}
   {connection?.error?<Button icon={RefreshCw} onClick={retry}>Verifică serverul</Button>:
    <Button variant="primary" icon={Play} disabled={!connection?.configured} onClick={start}>{!connection?'Verific conexiunea…':received?'Continuă generarea':'Generează seria'}</Button>}
   <p>{received?'Au rămas '+(limit-received)+(limit-received===1?' cadru.':' cadre.'):'Poți vedea fiecare imagine imediat ce este gata.'} Fiecare cadru generat consumă credit. Analiza se taxează separat.</p>
   <p>Generăm câte un cadru la {minutes} de minute. La final, redarea locală afișează fiecare cadru timp de {replayInterval} secunde.</p>
  </>}
  {error&&<p className="studio-error" role="alert">{error}</p>}
  {received>0&&(confirm?<div className="remove-series"><p>Ștergi cele {received} cadre? Generarea unei noi serii va consuma credit.</p>
   <div className="between"><button className="link" onClick={()=>ask(false)}>Renunță</button><button className="link studio-error" onClick={remove}>Șterge seria</button></div>
  </div>:<button className="link remove-series" onClick={()=>ask(true)}>Șterge seria</button>)}
 </div>
}

const rejected={
 quality:'Aspectul imaginii nu este suficient de realist.',
 misaligned:'Încadrarea sau reperele diferă de planul GIS.',
 resolution:'Rezoluția este sub 1280 × 720 px.',
 noGround:'Nu se vede nicio suprafață pietonală cartografiată.',
 uncertain:'Densitatea nu poate fi estimată cu suficientă încredere.',
 interrupted:'Analiza a fost întreruptă.',
 credit:'Credit insuficient pentru analiză.',
 error:'Analiza imaginii a eșuat.'
}
function AnalysisResult({frame,drone,show,toggle}){
 const {photoData}=useUI()
 const a=frame.analysis
 if(!a)return null
 if(a.status==='pending')return <p role="status" className="photo-report">Verificăm imaginea și estimăm densitatea…</p>
 if(a.status!=='ready')return <p role="status" className="photo-report">{rejected[a.status]||rejected.error} Cadrul a fost exclus de pe hartă.</p>
 const live=photoData?.points.some(p=>p.receivedAt===frame.receivedAt&&p.mode===frame.mode&&p.source===frame.sourceId)
 return <div className="photo-report">
  <div className="between wrap">
   <strong>Densitate simulată · {drone?a.points.length+' din '+a.total+' celule':densityLabels[a.points[0].level]}</strong>
   {drone&&<button className="link" aria-pressed={show} onClick={toggle}>{show?'Ascunde punctele':'Arată punctele'}</button>}
  </div>
  {show&&drone&&<div className="density-key">{densityLabels.map((s,i)=><span key={s}><i style={{background:densityColors[i]}}/>{s}</span>)}</div>}
  <span>{live?'Pe hartă în „Imagini AI”':'Cadru din istoric'} · Încredere de minimum 70%</span>
 </div>
}
function MonitorScreen({source,z,mode,feed,info,photo}){
 const {plan,studio}=useUI()
 const [view,setView]=useState(null),[points,setPoints]=useState(false)
 const ready=complete(feed),key=frameKey(source.id,mode)
 const chosen=displayed(feed),scene=info.scene
 useEffect(()=>{if(ready||feed?.history.length===1)setView(null)},[ready,feed?.history.length])
 const guide=!!info.guide&&view==='guide'
 const sample=!!photo&&(view==='photo'||(!view&&!chosen&&mode==='rgb'&&matchesDronePhoto(scene)))
 const frame=guide||sample?null:chosen
 function togglePlay(){
  setView(null)
  if(feed.playing)studio.pause(key)
  else studio.play(key)
 }
 function inspect(which){
  if(ready)studio.pause(key)
  setView(which)
 }
 return <div className="monitor-screen">
  <div className={'camera-view studio-screen'+(source.online?'':' offline')}>
   {sample?<img className="generated-frame" src={photo} alt="Fotografie etalon NIBIRU"/>:
    guide?<img className="generated-frame" src={info.guide} alt="Perspectivă GIS pentru camera virtuală"/>:
    frame?<img className="generated-frame" src={frame.image} alt={labelMode(frame.mode)+' · cadru generat AI'}/>:
    source.drone?scene&&<AerialPreview {...{mode,scene}}/>:<Photo i={z.img}/>}
   {points&&source.drone&&frame?.analysis?.status==='ready'&&<svg viewBox="0 0 1600 900" className="photo-points" aria-label="Densitate simulată din imagine">
    {frame.analysis.points.map(({id,pixel:[x,y],level,confidence})=><circle key={id} cx={x*1600} cy={y*900} r="8" fill={densityColors[level]} stroke="#12151c" strokeWidth="2">
     <title>{densityLabels[level]} · {Math.round(confidence*100)}%</title></circle>)}
   </svg>}
   <span className="live">{source.id} · {sample?'Etalon':guide?'GIS':frame||source.drone?labelMode(mode):'DEMO'}</span>
   {!guide&&!sample&&<span className="cam-time">{clock(frame?.at??source.t)}</span>}
   <span className="frame-caption">{sample?'Fotografie de referință':guide?'Referință GIS 3D':frame?ready?'Simulare AI':'Previzualizare AI':source.drone?'Simulare GIS':'Imagine exemplu'}</span>
   {source.drone&&globalThis.document?.fullscreenEnabled&&<button className="expand-drone" aria-label="Comută ecranul complet" onClick={e=>document.fullscreenElement?document.exitFullscreen():e.currentTarget.parentElement.requestFullscreen()}><Maximize size={17}/></button>}
   {feed?.active&&!feed.nextAt&&!guide&&chosen?.analysis?.status!=='pending'&&<div className={'in-progress'+(frame||sample?' with-frame':'')} role="status">{feed.history.length} din {feed.limit} cadre pregătite</div>}
  </div>
  {ready&&<div className="series-player">
   <Button icon={feed.playing?Pause:Play} onClick={togglePlay}>{feed.playing?'Pauză':'Redă'}</Button>
   <input type="range" min="1" max={feed.limit} value={feed.index+1} aria-label="Cadru afișat" onChange={e=>{setView(null);studio.seek(key,+e.target.value-1)}}/>
   <strong>{feed.index+1} / {feed.limit}</strong>
   <span title="Redare locală"><Repeat2 size={16}/> {replayInterval} s/cadru</span>
  </div>}
  <div className={'filmstrip'+(chosen?' complete-series':'')}>
   {photo&&<button aria-pressed={sample} onClick={()=>inspect(sample?'preview':'photo')}><img src={photo} alt=""/>Etalon</button>}
   {info.guide&&<button aria-pressed={guide} onClick={()=>inspect(guide?null:'guide')}><img src={info.guide} alt=""/>GIS 3D</button>}
   {chosen?feed.history.map((f,i)=><button key={i} aria-label={'Cadrul '+(i+1)+' · '+clock(f.at)} title={clock(f.at)} aria-pressed={frame===f} onClick={()=>{setView(null);studio.seek(key,i)}}>
     <img src={f.image} alt=""/>
   </button>):<p>{feed?.active?'Primul cadru va apărea aici imediat ce este gata.':photo?'Folosim fotografia la fiecare generare. Planul GIS stabilește poziția scenelor și a căilor de acces.':source.drone?'Previzualizarea folosește planul GIS.':source.online?'Primul cadru folosește planul GIS 2D și 3D.':'Sursa nu mai transmite.'}</p>}
  </div>
  {frame&&<AnalysisResult {...{frame,drone:source.drone,show:points,toggle:()=>setPoints(v=>!v)}}/>}
  {scene?<div className="shot-meta">
   {scene.site.nibiru&&<span>Beach, Please! · NIBIRU, Costinești{z&&' · '+z.name}</span>}
   <strong>{source.drone?'Dronă · Vedere panoramică':'Cameră pe stâlp · sector '+(source.sector+1)}</strong>
   <span>Înălțime virtuală {scene.camera.position[2].toLocaleString('ro-RO')} m · unghi {scene.camera.horizontalFov}° · {source.drone?plan.features.length:1+scene.nearby.length} elemente GIS</span>
   {frame&&<span>Referință · {source.drone?'planul GIS actual'+(frame.usedBenchmark?' + fotografia etalon':''):frame.previousAt==null?'plan 2D și perspectivă 3D':labelMode(frame.previousMode)+' la '+clock(frame.previousAt)} · Generare la {minutes} min</span>}
  </div>:<p className="studio-error">{info.error}</p>}
 </div>
}

export function CameraDetail({zone,id,mode:initialMode}){
 const {monitor,go,can,plan}=useUI()
 const feeds=useFeeds()
 const [current,select]=useState(()=>id||monitor.zones.find(z=>z.index===zone)?.sources[0]?.id||monitor.drone.id)
 const [preference,choose]=useState(initialMode||'rgb')
 const [length,pick]=useState(0)
 const device=monitor.sources.find(s=>s.id===current)
 const mode=device?.drone?preference:'rgb'
 const key=frameKey(current,mode),feed=feeds[key]
 const frame=displayed(feed)
 // Keep the viewer's simulated headcounts on the displayed frame's clock,
 // even during pause, replay or after restoring an older sequence.
 const at=frame?.at??(device?.drone?device.t:null)
 const replay=useMemo(()=>at==null?null:snapshot(at,monitor.slots,monitor.hazards),[at,monitor.slots,monitor.hazards])
 const source=replay?.sources.find(s=>s.id===current)??device
 const sample=replay||monitor
 const z=sample.zones.find(z=>z.index===source?.zone)
 const info=useMemo(()=>{
  try{
   const scene=cameraScene(plan,source)
   return {scene,guide:typeof document==='undefined'?null:cameraReference(scene)}
  }catch(e){return {error:e.message}}
 },[plan,current])
 if(!source||(!source.drone&&!z))return <p>Zona lipsește din planul salvat.</p>
 const photo=usesDronePhoto(source,info.scene)?dronePhotoPath:null
 function switchSource(e){
  const next=e.target.value
  select(next)
  const saved=Object.values(feeds).filter(f=>f.id===next)
  if(next===monitor.drone.id)choose((saved.find(f=>f.active)||saved.find(f=>f.mode===preference)||saved[0])?.mode||'rgb')
 }
 return <div className="studio-layout">
  <div className="studio-left">
   <MonitorScreen key={key} {...{source,z,mode,feed,info,photo}}/>
   <div className="shot-actions">
    <button className="link row" onClick={()=>go('live',z?.index)}><Atlas size={16}/>{source.drone?'Vezi harta festivalului':'Vezi zona pe hartă'}</button>
    {source.drone&&can('teren')?<button className="link row" onClick={()=>go('teren')}>Teren GIS<ChevronRight size={16}/></button>:
     <button className="link row" onClick={()=>go('alerte')}>Alertele echipei<ChevronRight size={16}/></button>}
   </div>
  </div>
  <div className="studio-settings">
   <div className="between wrap"><h3>{source.drone?overviewName:z.name}</h3><Tag dot c={source.online?colors[3]:colors[4]}>{source.online?'Online':'Fără semnal'}</Tag></div>
   <label className="field">Sursă video
    <select value={source.id} aria-label="Sursă video" onChange={switchSource}>
     <option value={monitor.drone.id}>{monitor.drone.id} · {overviewName}</option>
     {monitor.zones.map(area=><optgroup label={area.name} key={area.index}>
      {area.sources.map(s=><option key={s.id} value={s.id}>{s.id+' · stâlp · sector '+(s.sector+1)}</option>)}
     </optgroup>)}
    </select>
   </label>
   {source.drone?<Tabs values={['Color','Termoviziune']} value={mode==='thermal'?1:0} onChange={i=>choose(i?'thermal':'rgb')}/>:<p>Cameră color · Termoviziune disponibilă doar pe dronă.</p>}
   {can('editCameras')?<CaptureControls key={key} {...{source,mode,feed,length,pick}}/>:<p>Administratorul poate porni generarea imaginilor AI.</p>}
   <div className="camera-counts">
   {source.drone?<><strong>Estimări simulate · {clock(at)}</strong>
    <p>Public estimat<b>{sample.total==null?'Fără date':'≈ '+fmt(sample.total)+' pers.'}</b></p>
    <p>Zone cu numărători<b>{sample.covered.length} din {sample.zones.length}</b></p>
    <small>Estimările provin de la camerele fixe.{mode==='thermal'?' Termoviziunea este simulată, fără măsurători de temperatură.':''}</small>
   </>:source.online?<><strong>Estimări simulate · {clock(at??source.t)}</strong>
    {z.sources.filter(s=>s.sector===source.sector).map(s=><p key={s.id}>{s.id}<b>{fmt(s.count)} pers.</b></p>)}
    <p>Sector {source.sector+1}<b>≈ {fmt(source.estimate)} pers.</b></p>
    <p>Total zonă<b>≈ {fmt(z.n)} pers.</b></p>
    <small>Numărători demo independente de imaginile AI.</small>
   </>:<p>Ultimul cadru a sosit la {clock(source.t)}. După {MAX_AGE} de secunde fără imagini noi, zona se exclude din estimare.</p>}</div>
  </div>
 </div>
}
