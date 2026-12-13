import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {Play,Square,ChevronRight,RefreshCw} from 'lucide-react'
import {Atlas,Broadcast,Drone} from '../signs'
import {Button,Select,Tabs,Tag,colors,fmt,useUI} from './ui'
import {clock,MAX_AGE} from './monitoring'
import {ExpandView,LiveImage,LiveBar,LiveStats} from './live-panels'
import {activeFeeds,cameraConfig,frameKey,BATCH_SIZES,complete} from './frame-stream'
import {ThermalDetections} from './thermal-zoom'
import {cameraReference,cameraScene,overviewAt} from './camera-scene'
import {frameInterval,overviewName} from './camera-profile'
import {drawOverview,sectorAerial} from './drone-preview'
import {dronePhotoPath,matchesDronePhoto,usesDronePhoto} from './drone-reference'
import {densityColors,densityLabels} from '../photo-layer'
import {DayCamera} from './day-camera'
import {PoleScreen,PoleTile} from './pole-camera'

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
function AerialPreview({mode,scene,sectorLabel}){
 const {plan,monitor}=useUI()
 const canvas=useRef(null)
 const {zones,at,conditions}=monitor
 useEffect(()=>{
  const heat=conditions?.bodies.map(b=>({position:overviewAt(plan,b.spot.point)}))
  drawOverview(canvas.current,plan,scene,zones,mode,at,heat,!sectorLabel)
 },[plan,scene,zones,at,mode,conditions,sectorLabel])
 return <canvas className="generated-frame" width="1280" height="720" ref={canvas}
   role="img" aria-label={(sectorLabel||overviewName)+' · '+labelMode(mode)+' · simulare GIS'}/>
}
function DronePanel({mode,choose,view,children}){
 const {plan,monitor,liveImages}=useUI()
 const {drone}=monitor
 const scene=useMemo(()=>cameraScene(plan,drone),[plan])
 if(liveImages?.registered)return <DayCamera {...{scene,mode,choose}} openMode={openReference}>{children}</DayCamera>
 function openReference(next){choose(next);view(next,true)}
 return <>
 <LiveBar/>
 <section className="panel drone-panel">
  <button className="camera-view" onClick={view} aria-label={'Deschide vederea aeriană · '+labelMode(mode)}>
   <AerialPreview {...{mode,scene}}/>
   <span className="live"><Drone size={16}/>{drone.id}</span>
   <span className="cam-time">{clock(monitor.at,true)}</span>
   <span className="frame-caption">Simulare GIS · {labelMode(mode)}</span>
  </button>
  <div className="drone-details">
   <div className="between wrap"><h3>{overviewName}</h3>
    <Tag c={colors[3]} dot>Simulare GIS</Tag>
   </div>
   <p>Vedere aeriană · altitudine virtuală {fmt(scene.camera.position[2])} m</p>
   <Tabs values={['Color','Termoviziune']} value={mode==='thermal'?1:0} onChange={i=>choose(i?'thermal':'rgb')}/>
   <p>{mode==='thermal'?'În simularea termică, zonele calde apar mai luminoase.':'Vedere de ansamblu a terenului din planul GIS.'}</p>
   <button className="row link" onClick={view}>Deschide drona <ChevronRight size={17}/></button>
  </div>
 </section>
 {children}
 <LiveStats/>
 </>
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
 const {open,monitor,go,can,liveImages}=useUI()
 const [fallbackMode,setFallbackMode]=useState('rgb')
 const {mode=fallbackMode,choose=setFallbackMode}=liveImages??{}
 const {zones,drone}=monitor
 const view=(next,reference=false)=>open('camera',{id:drone.id,mode:typeof next==='string'?next:mode,reference})
 return <div className="camera-hub">
  <DronePanel {...{mode,choose,view}}>
   {zones.length?<div className="camera-wall" aria-label="Camere pe zone">
    {zones.map(z=><PoleTile z={z} key={z.index}/>)}
   </div>:<div><p>Nu există camere fixe pe acest plan.</p>{can('teren')&&<Button onClick={()=>go('teren')}>Deschide Teren GIS</Button>}</div>}
  </DronePanel>
  <ThermalDetections/>
  <ActiveSimulations/>
 </div>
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
function CaptureControls({source,mode,feed,length,pick,onStart,expanded}){
 const {studio}=useUI()
 const ready=complete(feed),key=frameKey(source.id,mode)
 const [connection,retry]=useConnection(expanded&&source.online&&!ready&&!feed?.active)
 const [failure,setFailure]=useState(''),[confirm,ask]=useState(false)
 const other=activeFeeds(useFeeds()).find(f=>f.id===source.id&&f.mode!==mode)
 const received=feed?.history.length||0
 const limit=received?feed.limit:BATCH_SIZES[length]
 const error=failure||connection?.error||feed?.error
 function start(){
  setFailure('')
  try{studio.begin(source.id,mode,limit,connection.profileId);onStart?.()}catch(e){setFailure(e.message)}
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
   <strong>{limit} cadre generate</strong>
   <p>Interval de generare · {minutes} min</p>
   <p>{feed.stored===true?'Serie salvată în acest browser.':feed.stored===false?'Stocare indisponibilă. Seria rămâne deschisă doar în această pagină.':'Se salvează în browser…'} Vizualizarea nu consumă credit.</p>
  </div>:<>
   {received?<strong>{received} din {limit} cadre pregătite</strong>:<div className="field">Seria de imagini
    <Select label="Număr de cadre" options={BATCH_SIZES.map(n=>n+' cadre · aprox. '+generationDuration(n))} value={length} onChange={v=>pick(+v)}/>
   </div>}
   {connection?.error?<Button icon={RefreshCw} onClick={retry}>Verifică serverul</Button>:
    <Button variant="primary" icon={Play} disabled={!connection?.configured} onClick={start}>{!connection?'Verific conexiunea…':received?'Continuă generarea':'Generează seria'}</Button>}
   <p>{received?'Au rămas '+(limit-received)+(limit-received===1?' cadru.':' cadre.'):'Poți vedea fiecare imagine imediat ce este gata.'} Fiecare cadru generat consumă credit. Analiza se taxează separat.</p>
   <p>Generăm câte un cadru la {minutes} de minute.</p>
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
function DroneScreen({source,mode,feed,info,photo,reference}){
 const {plan,liveImages,monitor}=useUI()
 const [view,setView]=useState(reference?'photo':null),[points,setPoints]=useState(false)
 const chosen=feed?.history.at(-1),scene=info.scene
 const guide=!!info.guide&&view==='guide'
 const sample=!!photo&&(view==='photo'||(!view&&!liveImages?.registered&&!chosen&&mode==='rgb'&&matchesDronePhoto(scene)))
 const frame=!guide&&!sample&&(!liveImages?.registered||view==='ai')?chosen:null
 const live=liveImages?.registered&&!guide&&!sample&&!frame
 function inspect(which){setView(which)}
 return <div className="monitor-screen">
  <div className={'camera-view studio-screen'+(source.online?'':' offline')}>
   {live?<LiveImage mode={mode} online={source.online} label={source.id+' · '+labelMode(mode)} expand={source.online}/>:<>
   {sample?<img className="generated-frame" src={photo} alt="Fotografie etalon NIBIRU"/>:
    guide?<img className="generated-frame" src={info.guide} alt="Perspectivă GIS pentru camera virtuală"/>:
    frame?<img className="generated-frame" src={frame.image} alt={labelMode(frame.mode)+' · cadru generat AI'}/>:
    scene&&<AerialPreview {...{mode,scene}}/>}
   {points&&frame?.analysis?.status==='ready'&&<svg viewBox="0 0 1600 900" className="photo-points" aria-label="Densitate simulată din imagine">
    {frame.analysis.points.map(({id,pixel:[x,y],level,confidence})=><circle key={id} cx={x*1600} cy={y*900} r="8" fill={densityColors[level]} stroke="#12151c" strokeWidth="2">
     <title>{densityLabels[level]} · {Math.round(confidence*100)}%</title></circle>)}
   </svg>}
   <span className="live">{source.id} · {sample?'Etalon':guide?'GIS':labelMode(mode)}</span>
   {!guide&&!sample&&<span className="cam-time">{clock(frame?.at??monitor.at)}</span>}
   <span className="frame-caption">{sample?'Fotografie de referință':guide?'Referință GIS 3D':frame?'Ultimul cadru AI':'Simulare GIS'}</span>
   <ExpandView>
    {sample||guide||frame?<img className="generated-frame" src={sample?photo:guide?info.guide:frame.image} alt="Imagine de referință"/>:scene&&<AerialPreview {...{mode,scene}}/>}
   </ExpandView>
   </>}
   {feed?.active&&!feed.nextAt&&!guide&&chosen?.analysis?.status!=='pending'&&<div className={'in-progress'+(frame||sample?' with-frame':'')} role="status">{feed.history.length} din {feed.limit} cadre pregătite</div>}
  </div>
  <div className={'filmstrip'+(chosen?' complete-series':'')}>
   {photo&&<button aria-pressed={sample} onClick={()=>inspect(sample?'preview':'photo')}><img src={photo} alt=""/>Etalon</button>}
   {info.guide&&<button aria-pressed={guide} onClick={()=>inspect(guide?null:'guide')}><img src={info.guide} alt=""/>GIS 3D</button>}
   {chosen&&<button aria-pressed={!!frame} onClick={()=>inspect(frame?null:'ai')}><img src={chosen.image} alt=""/>Ultimul cadru AI</button>}
   {liveImages?.registered&&(guide||sample||frame)&&<button onClick={()=>inspect(null)}>Revino la live</button>}
   {!chosen&&<p>{feed?.active?'Primul cadru va apărea aici imediat ce este gata.':photo?'Folosim fotografia la fiecare generare. Planul GIS stabilește poziția scenelor și a căilor de acces.':'Previzualizarea folosește planul GIS.'}</p>}
  </div>
  {frame&&<AnalysisResult {...{frame,drone:source.drone,show:points,toggle:()=>setPoints(v=>!v)}}/>}
  {scene?<div className="shot-meta">
   {scene.site.nibiru&&<span>Beach, Please! · NIBIRU, Costinești</span>}
   <strong>Dronă · Vedere panoramică</strong>
   <span>Înălțime virtuală {scene.camera.position[2].toLocaleString('ro-RO')} m · unghi {scene.camera.horizontalFov}° · {plan.features.length} elemente GIS</span>
   {frame&&<span>Referință · planul GIS actual{frame.usedBenchmark?' + fotografia etalon':''} · Generare la {minutes} min</span>}
  </div>:<p className="studio-error">{info.error}</p>}
 </div>
}

function SectorDroneScreen({source,z,mode,info}){
 const {monitor,plan,liveImages}=useUI()
 const {drone}=monitor
 const registered=liveImages?.registered
 const {crop,scene}=useMemo(()=>info.scene?sectorAerial(plan,z.index,info.scene.camera,registered):{},
  [plan,z.index,info.scene,registered])
 const label=drone.id+' · Sector '+(source.sector+1)
 const preview=scene&&<AerialPreview {...{mode,scene}} sectorLabel={label}/>
 return <div className="monitor-screen">
  <div className="camera-view studio-screen">
   {crop?<LiveImage zone={z.index} {...{mode,crop,label}} online={drone.online} expand/>:
    preview&&drone.online?<>{preview}
     <span className="live">{label}</span>
     <span className="cam-time">{clock(monitor.at)}</span>
     <span className="frame-caption">Simulare GIS</span>
     <ExpandView>{preview}</ExpandView>
    </>:<span className="signal-loss">{info.error||'Fără semnal'}</span>}
  </div>
  <div className="shot-meta">
   <strong>Vedere din dronă · {z.name} · sector {source.sector+1}</strong>
   <span>{crop?'Imaginea dronei este centrată pe zona acoperită de '+source.id+'.':'Vedere simulată pe baza planului festivalului.'}</span>
  </div>
 </div>
}

// A sector view belongs to the existing drone. Its pole ID only identifies
// the framing and the estimates, never a new capture stream.
const aerialPrefix='aerial:'
export function CameraDetail({zone,id,mode:initialMode,reference,generation}){
 const {monitor,go,can,plan}=useUI()
 const feeds=useFeeds()
 const [current,select]=useState(()=>id||monitor.zones.find(z=>z.index===zone)?.sources[0]?.id||monitor.drone.id)
 const [preference,choose]=useState(initialMode||'rgb')
 const [length,pick]=useState(0)
 const [expanded,setExpanded]=useState(!!generation)
 const aerial=current.startsWith(aerialPrefix)
 const deviceId=aerial?current.slice(aerialPrefix.length):current
 const source=monitor.sources.find(s=>s.id===deviceId)
 const mode=aerial||source?.drone?preference:'rgb'
 const [poleView,setPoleView]=useState(generation?'series':'auto')
 const key=frameKey(current,mode),feed=aerial?null:feeds[key]
 const at=monitor.at
 const z=monitor.zones.find(z=>z.index===source?.zone)
 const info=useMemo(()=>{
  try{
   const scene=cameraScene(plan,source)
   return {scene,guide:source.drone&&typeof document!=='undefined'?cameraReference(scene):null}
  }catch(e){return {error:e.message}}
 },[plan,deviceId])
 if(!source||(!source.drone&&!z))return <p>Zona lipsește din planul salvat.</p>
 const online=aerial?monitor.drone.online:source.online
 const photo=usesDronePhoto(source,info.scene)?dronePhotoPath:null
 function switchSource(e){
  const next=e.target.value
  setPoleView('auto')
  setExpanded(false)
  select(next)
  const saved=Object.values(feeds).filter(f=>f.id===next)
  if(next===monitor.drone.id)choose((saved.find(f=>f.active)||saved.find(f=>f.mode===preference)||saved[0])?.mode||'rgb')
 }
 return <div className="studio-layout">
  <div className="studio-left">
   {aerial?<SectorDroneScreen {...{source,z,mode,info}}/>:
    source.drone?<DroneScreen key={key} {...{source,mode,feed,info,photo}} reference={reference&&source.id===id&&mode===initialMode}/>:
    <PoleScreen key={key} {...{source,z,info,feed}} view={poleView} setView={setPoleView}>
     {feed?.history.length>0&&<AnalysisResult frame={feed.history.at(-1)} drone={false}/>}
    </PoleScreen>}
   <div className="shot-actions">
    <button className="link row" onClick={()=>go('live',z?.index)}><Atlas size={16}/>{source.drone?'Vezi harta festivalului':'Vezi zona pe hartă'}</button>
    {source.drone&&can('teren')?<button className="link row" onClick={()=>go('teren')}>Teren GIS<ChevronRight size={16}/></button>:
     <button className="link row" onClick={()=>go('alerte')}>Alertele echipei<ChevronRight size={16}/></button>}
   </div>
  </div>
  <div className="studio-settings">
   <div className="between wrap"><h3>{source.drone?overviewName:z.name}</h3><Tag dot c={online?colors[3]:colors[4]}>{online?'Online':'Fără semnal'}</Tag></div>
   <label className="field">Sursă video
    <select value={current} aria-label="Sursă video" onChange={switchSource}>
     <option value={monitor.drone.id}>{monitor.drone.id} · {overviewName}</option>
     {monitor.zones.map(area=><optgroup label={area.name} key={area.index}>
      {area.sources.map(s=><React.Fragment key={s.id}>
       <option value={s.id}>{s.id+' · stâlp · sector '+(s.sector+1)}</option>
       <option value={aerialPrefix+s.id}>{monitor.drone.id+' · sector '+(s.sector+1)}</option>
      </React.Fragment>)}
     </optgroup>)}
    </select>
   </label>
   {(source.drone||aerial)&&<Tabs values={['Color','Termoviziune']} value={mode==='thermal'?1:0} onChange={i=>choose(i?'thermal':'rgb')}/>}
   <div className="camera-counts">
   {source.drone?<><strong>Estimări simulate · {clock(at)}</strong>
    {monitor.live&&<p>În festival<b>{fmt(monitor.live.frame.total)} pers.</b></p>}
    <p>În zonele acoperite<b>{monitor.total==null?'Fără date':'≈ '+fmt(monitor.total)+' pers.'}</b></p>
    <p>Zone cu numărători<b>{monitor.covered.length} din {monitor.zones.length}</b></p>
    <small>Estimările provin de la camerele fixe.{mode==='thermal'?' Termoviziunea este simulată, fără măsurători de temperatură.':''}</small>
   </>:aerial?<><strong>Estimări simulate · {clock(at)}</strong>
    <p>Sector {source.sector+1}<b>{source.estimate==null?'Fără date':'≈ '+fmt(source.estimate)+' pers.'}</b></p>
    <p>Total zonă<b>{z.n==null?'Fără date':'≈ '+fmt(z.n)+' pers.'}</b></p>
    <small>{source.online?'Estimarea pentru sector vine de la '+source.id+'.':source.id+' nu are semnal.'}</small>
   </>:source.online?<><strong>Estimări simulate · {clock(at)}</strong>
    {z.sources.filter(s=>s.sector===source.sector).map(s=><p key={s.id}>{s.id}<b>{fmt(s.count)} pers.</b></p>)}
    <p>Sector {source.sector+1}<b>≈ {fmt(source.estimate)} pers.</b></p>
    <p>Total zonă<b>≈ {fmt(z.n)} pers.</b></p>
    <small>Numărători demo independente de imaginile AI.</small>
   </>:<p>Ultimul cadru a sosit la {clock(source.t)}. După {MAX_AGE} de secunde fără imagini noi, zona se exclude din estimare.</p>}</div>
   {!aerial&&can('editCameras')&&<details key={key} className="live-library" open={expanded||!!feed?.active} onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>{source.drone?'Generare opțională de cadre AI':'Generare în serie'}</summary>
    <CaptureControls {...{source,mode,feed,length,pick,expanded}} onStart={()=>setPoleView('series')}/>
   </details>}
  </div>
 </div>
}
