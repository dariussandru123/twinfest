import React,{useEffect,useRef,useState} from 'react'
import {Maximize2,ZoomIn} from 'lucide-react'
import {useUI,Panel,Button} from './ui'
import {cameraScene,overviewPoint,overviewAt,cameraProjection} from './camera-scene'
import {drawDronePreview} from './drone-render'
import {anchors} from './plan'
import {clock} from './monitoring'
import {paintThermalDetail} from './thermal-render'

const ZOOM=5
const number=n=>String(n).replace('.',',')

function paintOverview(canvas,plan,monitor,spot,at,counts){
  const scene=cameraScene(plan,monitor.drone)
  const position=overviewAt(plan,spot.point)
  const targets=anchors(plan)
  const areas=(counts??monitor.zones.map(z=>[z.index,z.n])).flatMap(([index,people])=>
    targets[index]?[{people,position:overviewPoint(plan,targets[index])}]:[])
  drawDronePreview(canvas,{scene,areas,mode:'thermal',at,heat:[{position}]})
  const [x,y]=cameraProjection(scene.camera,canvas.width,canvas.height)(position)
  const ctx=canvas.getContext('2d')
  ctx.strokeStyle='#ffda65'
  ctx.lineWidth=4
  ctx.strokeRect(x-25,y-25,50,50)
}

export function ThermalZoom({spot,angle=0,temp,since,at,counts,embedded=false}){
  const {plan,monitor}=useUI()
  const zoom=useRef(null),overview=useRef(null)
  const [wide,setWide]=useState(false)
  const time=at??monitor.at
  // Keep the frame still across sensor ticks. The alert uses the first reading,
  // while the camera panel continues updating its clock and temperature.
  useEffect(()=>{
    paintThermalDetail(zoom.current,{spot,since,angle})
    paintOverview(overview.current,plan,monitor,spot,time,counts)
  },[plan,spot.id,since,angle,at,counts])
  const site=<canvas ref={overview} width={800} height={450} role="img" aria-label="Dronă 01 · termoviziune · zona mărită este încadrată"/>
  const detail=<canvas ref={zoom} width={640} height={360} role="img" aria-label={'Zoom termic ×'+ZOOM+' · semnătură umană în vegetație'}/>
  const still=Math.max(0,time-since)
  const heat='≈'+number(temp)+' °C'
  if(embedded)return <figure className="thermal-inspection" data-wide={wide}>
    <div className="thermal-detail">{detail}</div>
    <div className="thermal-overview">{site}</div>
    <div className="thermal-stamp">
      <strong>Dronă 01 · IR{!wide&&' ×'+ZOOM} · Simulare</strong>
      <span>La detecție · {clock(time)}</span>
    </div>
    <button className="thermal-switch" onClick={()=>setWide(!wide)} aria-label={wide?'Vezi detaliul termic':'Vezi tot terenul'}>
      {wide?<><ZoomIn size={15}/>Detaliu ×{ZOOM}</>:<><Maximize2 size={13}/>Ansamblu</>}
    </button>
    <div className="thermal-values"><strong>{heat}</strong><span>Fără mișcare de {still} s</span></div>
  </figure>
  return <figure className="thermal-zoom">
    <div className="thermal-frames">
      <div className="thermal-frame">
        {site}
        <span className="thermal-tag">Dronă 01 · IR</span>
      </div>
      <div className="thermal-frame">
        {detail}
        <span className="thermal-tag">Zoom ×{ZOOM}</span>
        <span className="thermal-time">{clock(time)}</span>
        <span className="thermal-reading">{heat} · nemișcată {still} s</span>
      </div>
    </div>
    <figcaption>Vegetație lângă {spot.near}{spot.path!=null?' · ≈'+spot.path+' m de cea mai apropiată alee':''}</figcaption>
  </figure>
}

// Cameras page: the zoom for every warm signature that has raised an alert.
export function ThermalDetections(){
  const {active,open}=useUI()
  const found=(active||[]).filter(i=>i.thermal&&i.quietSince==null)
  return found.map(issue=><Panel key={issue.id} className="thermal-panel" title={'Detecție termică · '+issue.site}
    action={<Button onClick={()=>open('alert',issue.id)}>Vezi alerta</Button>}>
    <ThermalZoom {...issue.thermal}/>
  </Panel>)
}
