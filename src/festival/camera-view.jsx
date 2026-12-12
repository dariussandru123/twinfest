import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {Info,Plus,Play,Square,ChevronRight,RefreshCw,ScanEye} from 'lucide-react'
import {Atlas,Camera,Broadcast,Drone} from '../signs'
import {Button,Head,Panel,Photo,Select,Tabs,Tag,colors,fmt,useUI} from './ui'
import {clock,MAX_AGE} from './monitoring'
import {ExpandView,LiveImage,LiveBar} from './live-panels'
import {activeFeeds,cameraConfig,frameKey,BATCH_SIZES,complete} from './frame-stream'
import {ThermalDetections} from './thermal-zoom'
import {cameraReference,cameraScene,overviewAt} from './camera-scene'
import {frameInterval,overviewName} from './camera-profile'
import {drawOverview} from './drone-preview'
import {dronePhotoPath,matchesDronePhoto,usesDronePhoto} from './drone-reference'
import {densityColors,densityLabels} from '../photo-layer'
import {DayCamera} from './day-camera'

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
 const {open,liveImages}=useUI()
 const source=z.sources[0],fixed=z.sources.length
 const label=card?<><Camera size={14}/>{fixed+(fixed===1?' fixă':' fixe')}</>:z.name
 return <button className={card?'panel cam':'zone-picture'} onClick={()=>open('camera',{zone:z.index,id:source.id})}>
  <div className={'camera-view'+(source.online?'':' offline')}>
   {liveImages?.registered?<LiveImage zone={z.index} label={label} online={source.online}/>:<>
    {source.online&&<Photo i={z.img}/>}<span className="live">{label}</span>
    <span className="frame-caption">{source.online?'Imagine exemplu':'Fără semnal'}</span>
   </>}
  </div>
  {card&&<><div className="between"><strong>{z.name}</strong><Tag c={source.online?colors[3]:colors[4]} dot>{source.online?'Online':'Fără semnal'}</Tag></div>
   <p>{z.n===null?'Zona este exclusă din estimare':'≈ '+fmt(z.n)+' persoane în zonă · '+z.v+'%'}</p></>}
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
 const {zones,at,conditions}=monitor
 useEffect(()=>{
  const heat=conditions?.bodies.map(b=>({position:overviewAt(plan,b.spot.point)}))
  drawOverview(canvas.current,plan,scene,zones,mode,at,heat)
 },[plan,scene,zones,at,mode,conditions])
 return <canvas className="generated-frame" width="1280" height="720" ref={canvas}
   role="img" aria-label={overviewName+' · '+labelMode(mode)+' · simulare GIS'}/>
}
function DronePanel({mode,choose,view}){
 const {plan,monitor,liveImages}=useUI()
 const {drone}=monitor
 const scene=useMemo(()=>cameraScene(plan,drone),[plan])
 if(liveImages?.registered)return <DayCamera {...{scene,mode,choose}} openMode={next=>openReference(next)}/>
 function openReference(next){choose(next);view(next,true)}
 return <section className="panel drone-panel">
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
 const [tab,pick]=useState(0),{open,monitor,go,can,liveImages}=useUI()
 const {mode='rgb',choose}=liveImages??{}
 const {sources,zones,drone}=monitor
 const filtered=zones.filter(z=>[true,z.n!==null,false,z.n===null][tab])
 const view=(next,reference=false)=>open('camera',{id:drone.id,mode:typeof next==='string'?next:mode,reference})
 return <>
  <Head title="Camere">
   <Button icon={Info} onClick={()=>open('method')}>Cum estimăm</Button>
   {can('editCameras')&&<><Button icon={Plus} onClick={()=>open('form',{title:'Adaugă o cameră fixă',wizard:'camera'})}>Adaugă cameră</Button>
    <Button icon={ScanEye} onClick={()=>open('camera',{id:drone.id,mode,generation:true})}>Simulează cadre AI</Button></>}
  </Head>
  <LiveBar/>
  <div className="between wrap"><Tabs values={['Toate','Online','Dronă','Fără semnal']} value={tab} onChange={pick}/>
   <p className="row"><Broadcast size={16}/>{zones.length} zone · {sources.length-1} camere fixe</p>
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
function MonitorScreen({source,z,mode,feed,info,photo,reference}){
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
   {live?<LiveImage mode={mode} zone={z?.index} online={source.online} label={source.id+' · '+labelMode(mode)} expand={source.drone}/>:<>
   {sample?<img className="generated-frame" src={photo} alt="Fotografie etalon NIBIRU"/>:
    guide?<img className="generated-frame" src={info.guide} alt="Perspectivă GIS pentru camera virtuală"/>:
    frame?<img className="generated-frame" src={frame.image} alt={labelMode(frame.mode)+' · cadru generat AI'}/>:
    source.drone?scene&&<AerialPreview {...{mode,scene}}/>:<Photo i={z.img}/>}
   {points&&source.drone&&frame?.analysis?.status==='ready'&&<svg viewBox="0 0 1600 900" className="photo-points" aria-label="Densitate simulată din imagine">
    {frame.analysis.points.map(({id,pixel:[x,y],level,confidence})=><circle key={id} cx={x*1600} cy={y*900} r="8" fill={densityColors[level]} stroke="#12151c" strokeWidth="2">
     <title>{densityLabels[level]} · {Math.round(confidence*100)}%</title></circle>)}
   </svg>}
   <span className="live">{source.id} · {sample?'Etalon':guide?'GIS':frame||source.drone?labelMode(mode):'DEMO'}</span>
   {!guide&&!sample&&<span className="cam-time">{clock(frame?.at??monitor.at)}</span>}
   <span className="frame-caption">{sample?'Fotografie de referință':guide?'Referință GIS 3D':frame?'Ultimul cadru AI':source.drone?'Simulare GIS':'Imagine exemplu'}</span>
   {source.drone&&<ExpandView>
    {sample||guide||frame?<img className="generated-frame" src={sample?photo:guide?info.guide:frame.image} alt="Imagine de referință"/>:scene&&<AerialPreview {...{mode,scene}}/>}
   </ExpandView>}
   </>}
   {feed?.active&&!feed.nextAt&&!guide&&chosen?.analysis?.status!=='pending'&&<div className={'in-progress'+(frame||sample?' with-frame':'')} role="status">{feed.history.length} din {feed.limit} cadre pregătite</div>}
  </div>
  <div className={'filmstrip'+(chosen?' complete-series':'')}>
   {photo&&<button aria-pressed={sample} onClick={()=>inspect(sample?'preview':'photo')}><img src={photo} alt=""/>Etalon</button>}
   {info.guide&&<button aria-pressed={guide} onClick={()=>inspect(guide?null:'guide')}><img src={info.guide} alt=""/>GIS 3D</button>}
   {chosen&&<button aria-pressed={!!frame} onClick={()=>inspect(frame?null:'ai')}><img src={chosen.image} alt=""/>Ultimul cadru AI</button>}
   {liveImages?.registered&&(guide||sample||frame)&&<button onClick={()=>inspect(null)}>Revino la live</button>}
   {!chosen&&<p>{feed?.active?'Primul cadru va apărea aici imediat ce este gata.':photo?'Folosim fotografia la fiecare generare. Planul GIS stabilește poziția scenelor și a căilor de acces.':source.drone?'Previzualizarea folosește planul GIS.':source.online?'Imaginea arată zona. Numărătoarea este specifică sectorului selectat.':'Sursa nu mai transmite.'}</p>}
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

export function CameraDetail({zone,id,mode:initialMode,reference,generation}){
 const {monitor,go,can,plan}=useUI()
 const feeds=useFeeds()
 const [current,select]=useState(()=>id||monitor.zones.find(z=>z.index===zone)?.sources[0]?.id||monitor.drone.id)
 const [preference,choose]=useState(initialMode||'rgb')
 const [length,pick]=useState(0)
 const device=monitor.sources.find(s=>s.id===current)
 const mode=device?.drone?preference:'rgb'
 const key=frameKey(current,mode),feed=feeds[key]
 const source=device
 const at=monitor.at
 const z=monitor.zones.find(z=>z.index===source?.zone)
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
   <MonitorScreen key={key} {...{source,z,mode,feed,info,photo}} reference={reference&&source.id===id&&mode===initialMode}/>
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
   <div className="camera-counts">
   {source.drone?<><strong>Estimări simulate · {clock(at)}</strong>
    {monitor.live&&<p>În festival<b>{fmt(monitor.live.frame.total)} pers.</b></p>}
    <p>În zonele acoperite<b>{monitor.total==null?'Fără date':'≈ '+fmt(monitor.total)+' pers.'}</b></p>
    <p>Zone cu numărători<b>{monitor.covered.length} din {monitor.zones.length}</b></p>
    <small>Estimările provin de la camerele fixe.{mode==='thermal'?' Termoviziunea este simulată, fără măsurători de temperatură.':''}</small>
   </>:source.online?<><strong>Estimări simulate · {clock(at)}</strong>
    {z.sources.filter(s=>s.sector===source.sector).map(s=><p key={s.id}>{s.id}<b>{fmt(s.count)} pers.</b></p>)}
    <p>Sector {source.sector+1}<b>≈ {fmt(source.estimate)} pers.</b></p>
    <p>Total zonă<b>≈ {fmt(z.n)} pers.</b></p>
    <small>Numărători demo independente de imaginile AI.</small>
   </>:<p>Ultimul cadru a sosit la {clock(source.t)}. După {MAX_AGE} de secunde fără imagini noi, zona se exclude din estimare.</p>}</div>
   {can('editCameras')&&<details className="live-library" open={!!(generation||feed?.active)}>
    <summary>Generare opțională de cadre AI</summary>
    <CaptureControls key={key} {...{source,mode,feed,length,pick}}/>
   </details>}
  </div>
 </div>
}
