import React,{useEffect,useMemo,useRef,useState,useLayoutEffect} from 'react'
import {EyeOff,Eye,TrainFront,AlertTriangle,CloudLightning,Check,Plus,Minus,Maximize,RotateCw,Footprints,Clock3,UsersRound,X} from 'lucide-react'
import {Gate,Drinks,Stage,Focus,Wave} from '../signs'
import {useUI,fmt,time} from './ui'
import {cameraHome,cameraView,twinGeometry,crowdLayout,canvasContext,drawSite,drawBuildings,drawCrowds,densityColors,zoneColor,groupRadius} from './twin-geometry'
import {rasterLayer} from '../basemap'
import {BackgroundPicker,Credit,useBackground} from '../map-background'
import {useMapGestures} from './map-gestures'
import {crowdMotion} from './crowd-motion'
import {showNotices} from './show-notices'
import {collectPlaces,visitsByPlace,projectPlaces,hitPlace} from './locations'
import {PlaceLayer} from './place-layer'
import {paintRail,approachPoints} from './rail-map'
import {queueSize,railFocus} from './trains.js'
import {displayZones,railNotice} from './simulation-events'

const usePaint=typeof document==='undefined'?useEffect:useLayoutEffect
const icons=[Stage,Stage,Stage,Drinks,Gate,Footprints,null,null,Gate]
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
function MapButton({label,icon:Icon,...props}){
  return <button aria-label={label} title={label} {...props}><Icon size={17}/></button>
}

// Position labels in screen space, keeping their leaders attached to GIS
// coordinates even when two zones are closer together than the label width.
function labelsFor(zones,view,landmarks,focus,mode,layout,notice){
  const {width:w,height:h,screen}=view,small=w<490
  const boxes=[]
  const pins=landmarks.filter((p,i)=>p&&i!==3).map(p=>screen(p))
  // Keep the labels still as the headliner or crowd changes. Reserve a
  // second line on stage pins and prefer open space over the audience.
  const floor=layout?.clouds.flatMap(cloud=>cloud.slice(0,16).map(p=>screen(p)))??[]
  const order=[focus,0,1,2,4,8,5].filter((n,i,a)=>n!==3&&n>=0&&a.indexOf(n)===i)
  for(const index of order){
    const z=zones.find(z=>z.index===index)
    if(!z||!landmarks[index])continue
    const [x,y]=screen(z.v>=80&&z.peakPoint?z.peakPoint:landmarks[index])
    if(x<0||x>w||y<0||y>h)continue
    const extra=!small&&mode!==2&&index<3?20:0
    const width=Math.max(extra?150:0,Math.min(small?118:164,(small?5.4:6.25)*z.name.length+ (mode===2?small?29:45:small?43:67)))
    const preferred=(index===2&&!notice)||small&&index===1?1:-1
    let best
    for(const dir of [preferred,-preferred])for(const offset of [0,-.35,.35,-.65,.65,-1,1])for(const delta of [0,28,58,86]){
      const top=clamp(y+(dir<0?-49-delta:19+extra+delta),55+extra,h-68)
      const left=clamp(x-width/2+width*offset,6,w-width-(Math.abs(top+14-h/2)<90?50:6))
      const collision=!!notice&&top+33>h-(small?132:94)||boxes.some(b=>b.left+b.width+5>left&&left+width+5>b.left&&top+33>b.top-b.extra&&b.top+33>top-extra)
      const covers=pins.some(([u,v])=>u>left-8&&u<left+width+8&&v>top-14-extra&&v<top+42)
      let penalty=0
      for(const [u,v] of floor)if(u>left&&u<left+width&&v>top-extra&&v<top+28)penalty+=6
      const cost=Math.hypot(left+width/2-x,top+14-y)+(dir!==preferred?16:0)+(collision?1000:0)+(covers?200:0)+penalty
      if(!best||best.cost>cost)best={left,top,cost}
    }
    if(best.cost>=1000)continue
    boxes.push({...best,x,y,z,width,extra})
  }
  return boxes
}

const noticeIcons={rail:AlertTriangle,clear:Check,weather:CloudLightning,live:Wave,moment:Stage,soon:Clock3,busy:UsersRound,entry:Gate,exit:Footprints,end:Footprints}
function MapNotice({notices,index,step,onFocus,warning,hold,resume}){
  if(!notices.length)return warning?<div className="twin-warning">{warning}</div>:null
  const head=notices[index]
  const visible=notices.length>1?[head,notices[(index+1)%notices.length]]:[head]
  return <section className="map-notifications" role="status" aria-live="polite" aria-label="Notificări de pe hartă">
    {visible.map((notice,i)=>{
      const Icon=noticeIcons[notice.kind]??Stage
      const danger=notice.kind==='rail'||notice.kind==='busy'&&notice.pause
      const label=notice.title.replace(/^Aglomerație · /,'Aglomerat · ').replace(/^Capacitate atinsă · /,'La limită · ')
        .replace(/^Moment artistic · /,'').replace(/^Pericol feroviar · /,'').replace(/^Alee aglomerată · /,'')
      const detail=notice.kind==='soon'||notice.kind==='live'||notice.kind==='end'?notice.text.split(' · ')[0]:
        notice.kind==='moment'?'Moment artistic · '+notice.text.split(' · ')[0]:
        notice.kind==='entry'?'Acces prin porțile deschise':notice.kind==='weather'?'Condiții meteo actualizate':
        notice.kind==='clear'?'Traversarea s-a redeschis':notice.zone===-1&&notice.kind==='busy'?'Densitate ridicată':notice.text
      return <div key={notice.key} className="map-toast" data-kind={notice.kind} data-danger={danger} data-hold={!!hold}>
        <button type="button" className="toast-body" title={notice.title+' · '+notice.text}
          disabled={notice.zone<0} onClick={()=>onFocus(notice.zone)}>
          <i><Icon size={16}/></i>
          <span><strong>{label}</strong><small>{notice.minute!=null&&<time>{time(notice.minute)} · </time>}{detail}</small></span>
        </button>
        {!i&&hold&&<button className="twin-resume" onClick={resume} title="Continuă acum" aria-label="Continuă acum">{hold.seconds}s</button>}
        {!i&&<MapButton icon={X} className="twin-dismiss" label="Închide notificarea" onClick={resume}/>}
        {i>0&&notices.length>2&&<button className="toast-more" onClick={()=>step(1)} title="Următoarea notificare">+{notices.length-2}</button>}
      </div>
    })}
  </section>
}

function GroupInfo({group,view,motion,zones,close}){
  const {p,minute}=group
  const [x,y]=view.screen([p.x,p.y])
  const track=motion.tracks[p.id]
  const name=index=>zones.find(z=>z.index===index)?.name||'Spații comune'
  const show=zones.find(z=>z.index===p.from)?.show
  const destination=p.destination||name(p.to)
  const action=p.from<3&&show&&show.start<=minute&&minute<show.end?show.name:name(p.from)
  const status=p.outside?'La coadă · '+track.stops[0].name:p.travel?'Spre '+destination:p.from<3?'La scenă · '+action:
    p.from===4?(track.parent==null?'Intrare · ':'Acces · ')+name(4):'Oprire · '+(p.current||name(p.from))
  const detail=p.outside?'Intră în aproximativ '+Math.ceil((track.enter-minute)*60)+' s':track.children?'La '+time(Math.floor(track.exit))+' se împarte în '+track.children.map(id=>fmt(motion.tracks[id].n)).join(' și ')+'.':
    p.travel?'Sosire în aproximativ '+Math.max(1,Math.ceil(p.arrival-minute))+' min':
    'La '+time(Math.floor(p.departure))+' pleacă spre '+destination
  const width=Math.min(245,view.width-24)
  const left=clamp(x-width/2,12,view.width-width-12)
  const top=clamp(y>175?y-121:y+20,50,view.height-144)
  return <>
    <span className="twin-target" style={{left:x,top:y}}/>
    <div className="twin-group" style={{left,top,width}} role="status">
      <MapButton label="Închide detaliile grupului" icon={X} onClick={close}/>
      <strong>{p.n===1?'O persoană':fmt(p.n)+' persoane'}</strong>
      <span>{status}</span>
      {detail&&<span>{detail}</span>}
    </div>
  </>
}

export function useTwin(result){
  const {plan}=useUI()
  const terrain=useMemo(()=>twinGeometry(plan),[plan])
  const layout=useMemo(()=>typeof document==='undefined'?null:crowdLayout(plan,terrain),[plan,terrain])
  const motion=useMemo(()=>crowdMotion(result,layout),[layout,result])
  const geometry=useMemo(()=>{
    if(!layout?.entrances?.length)return terrain
    const landmarks=terrain.landmarks.slice()
    landmarks[4]=layout.entrances[0].node.p
    if(layout.entrances[1])landmarks[8]=layout.entrances[1].node.p
    const central=layout.lanes.find(l=>l.id==='central'&&l.direction!=='closed')
    landmarks[5]=central?.points[Math.floor(central.points.length/2)]
    return {...terrain,landmarks}
  },[layout,terrain])
  const places=useMemo(()=>collectPlaces(geometry,layout?.facilities??layout?.services??[]),[geometry,layout])
  const visits=useMemo(()=>visitsByPlace(places,motion?.tracks??[]),[places,motion])
  return {plan,geometry,layout,motion,places,visits}
}

// Keep the gate and its first junction visible at opening. Ease out to
// the whole site as the first groups reach the rest of the park.
function gateView(geometry,gate,width,height,amount,orientation=cameraHome){
  if(!gate||!amount)return cameraHome
  const home={...cameraHome,angle:orientation.angle,flat:orientation.flat}
  const base=cameraView(geometry,home,width,height)
  const scale=Math.min(5.3,(height-90)/(home.flat?108:78),width/130)
  const zoom=1+amount*(clamp(scale/base.scale,1,7)-1)
  const start=gate.node.p,end=gate.junction.p
  const center=start.map((v,i)=>v*.56+end[i]*.44)
  const view=cameraView(geometry,{...home,zoom},width,height)
  const [x,y]=view.screen(center)
  return {...home,zoom,dx:amount*(width/2-x),dy:amount*(height/2-y)}
}

function MapGround({geometry,view,base,onStatus}){
  const canvas=useRef(),draw=useRef(),layer=useRef()
  usePaint(()=>{
    layer.current=rasterLayer(()=>draw.current(),onStatus)
    return ()=>layer.current.remove()
  },[onStatus])
  usePaint(()=>{
    draw.current=()=>{
      const ctx=canvasContext(canvas.current,view)
      layer.current.paint(ctx,base,{
        width:view.width,height:view.height,scale:view.scale,
        project:p=>view.screen(geometry.project(p)),
        unproject:(x,y)=>geometry.unproject(view.ground([x,y]))
      })
    }
    draw.current()
  },[base,geometry,view])
  return <canvas ref={canvas} aria-hidden="true"/>
}

export function TwinMap({result,frame,clock,focus,onFocus,playing,pause,twin,hold,resume,eventGroup,minimal,setMinimal}){
  const {plan,geometry,layout,motion,places,visits}=twin
  const [base]=useBackground(),[tilesOk,reportTiles]=useState(null)
  const wrap=useRef(),ground=useRef(),roofs=useRef(),people=useRef()
  const [position,setCamera]=useState(cameraHome),[mode,setMode]=useState(0)
  const [[width,height],resize]=useState([720,486])
  const entry=layout?.entrances?.[focus===8?1:0]
  const [subminute,refresh]=useState(0)
  const auto=!!entry&&focus<0&&position===cameraHome&&mode!==2&&layout.entrances.length===1
  const camera=useMemo(()=>{
    if(!auto)return position
    const p=clamp((clock.current.minute-result.open-1)/5,0,1)
    return gateView(geometry,entry,width,height,1-p*p*(3-2*p))
  },[auto,position,geometry,entry,width,height,frame.minute,subminute,result.open,clock])
  const [group,inspect]=useState(null)
  useEffect(()=>{if(playing)inspect(null)},[playing])
  useEffect(()=>inspect(null),[mode,motion,focus,frame.minute,camera])
  const view=useMemo(()=>cameraView(geometry,camera,width,height),[geometry,camera,width,height])
  const projected=useMemo(()=>projectPlaces(places,view),[places,view])
  const [selected,setSelected]=useState(null),[hovered,setHovered]=useState(null)
  const [filter,change]=useState(null)
  const lastSearch=useRef(null),beforePlace=useRef(null)
  const linked=places.find(p=>p.id===selected&&p.kind!=='parking'&&p.kind!=='medical'&&p.kind!=='other')?.id
  const zones=displayZones(frame)
  const activity=useMemo(()=>motion?.activity(frame.instant??frame.minute),[frame.minute,frame.instant,motion])
  const stage=focus>=0&&focus<3?focus:-1
  const inaccessible=layout&&frame.zones.filter(z=>!layout.connected(z.index)).map(z=>z.name)
  const warning=!layout?'':layout.laneError||(!motion?'Adaugă o poartă conectată la terenul pietonal pentru a vedea publicul.':
    inaccessible.length?'Fără traseu de la poartă spre '+inaccessible.join(', ')+'.':'')
  const danger=railNotice(result,frame.minute)
  const waitingAtRail=queueSize(result,frame.instant??frame.minute)
  const notices=useMemo(()=>{
    if(eventGroup)return eventGroup
    if(frame.minute===result.open)return showNotices(result,frame).filter(n=>n.kind==='entry')
    return []
  },[result,frame,layout,hold,eventGroup])
  const [picked,pick]=useState(null)
  const primary=notices[0]?.key
  const preferred=hold||danger||eventGroup?0:notices.findIndex(n=>n.zone===focus)
  const manual=picked&&picked.focus===focus&&picked.primary===primary&&picked.result===result&&Math.abs(frame.minute-picked.minute)<12?
    notices.findIndex(n=>n.key===picked.key):-1
  const index=manual>=0?manual:Math.max(0,preferred)
  const notice=notices[index]
  const upcoming=useMemo(()=>showNotices(result,frame).filter(n=>n.kind==='soon'),[result,frame])
  function step(delta){
    const key=notices[(index+delta+notices.length)%notices.length].key
    pick({primary,key,result,focus,minute:frame.minute})
  }
  const labels=labelsFor(zones,view,geometry.landmarks,focus,mode,layout,!!notice)
    .filter(b=>!minimal&&!selected&&(!camera.parking||b.z.index===4)&&focus!==railFocus&&(stage<0||view.scale<3.3||b.z.index===stage))
    .filter(b=>!(focus===4||focus===8||auto&&camera.zoom>1.5)||b.z.index===(focus===8?8:4))
  const track=geometry.rail
  const mark=track&&view.screen(track.point)
  const visible=mark&&mark[0]>=0&&mark[0]<=width&&mark[1]>=0&&mark[1]<=height
  const showRail=visible&&(camera.zoom<2.5||focus===railFocus||danger)
  const gatePin=labels.find(b=>b.z.index===4)
  if(gatePin&&entry&&mode!==2&&(camera.parking||focus===4||auto)){
    const right=gatePin.x+Math.max(32,view.scale*13)
    gatePin.left=clamp(right+gatePin.width<width-50?right:gatePin.x-gatePin.width-38,8,width-gatePin.width-12)
    gatePin.top=clamp(gatePin.y-(camera.parking?98:16),59,height-92)
    if(camera.parking)gatePin.left=clamp(gatePin.x-gatePin.width*.6,8,width-gatePin.width-12)
  }
  const previousSize=useRef(null)
  usePaint(()=>{
    const old=previousSize.current
    previousSize.current=view
    // Keep a manually inspected point in view when the side panel closes.
    if(!old||position===cameraHome||position.zoom===1&&!position.dx&&!position.dy)return
    const centre=old.ground([old.width/2,old.height/2])
    const zoom=clamp(position.zoom*old.scale/view.scale,.48,16)
    const base={...position,zoom,dx:0,dy:0}
    const [x,y]=cameraView(geometry,base,width,height).screen(centre)
    setCamera({...base,dx:width/2-x,dy:height/2-y})
  },[width,height])
  usePaint(()=>{previousSize.current=view},[view])
  usePaint(()=>{
    const measure=()=>{
      const {clientWidth:w,clientHeight:h}=wrap.current
      if(w>0&&h>0)resize(size=>size[0]===w&&size[1]===h?size:[w,h])
    }
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(wrap.current)
    return ()=>observer.disconnect()
  },[])
  usePaint(()=>{
    drawSite(ground.current,geometry,view,mode===2?layout?.lanes:null,base==='Plan'||!tilesOk)
    drawBuildings(roofs.current,geometry,view)
  },[geometry,view,mode,layout,base,tilesOk])
  usePaint(()=>{
    const c=clock.current
    c.draw=t=>{
      const outside=mode===2?[]:approachPoints(track,result,t,motion?.railSchedule)
      drawCrowds(people.current,motion,view,t,mode,focus===8?4:focus,linked,outside)
      paintRail(people.current.getContext("2d"),track,view,result,t,mode,outside)
      if(auto&&t>result.open+1&&t<result.open+6)refresh(Math.floor(t*30))
    }
    c.draw(c.minute)
    return ()=>{c.draw=null}
  },[motion,view,mode,focus,clock,auto,result,track,linked])
  function chooseGroup(e){
    const box=wrap.current.getBoundingClientRect()
    const x=e.clientX-box.left,y=e.clientY-box.top
    const place=hitPlace(projected,x,y)
    if(place){select(place);return}
    if(selected||filter){close();return}
    if(!motion||mode===2)return
    const minute=clock.current.minute
    const radius=groupRadius(view.scale)
    let best=null,margin=e.pointerType==='touch'?11:5
    const {points,queue}=motion.sample(minute)
    for(const p of [...points,...queue]){
      const [u,v]=view.screen([p.x,p.y])
      const d=Math.hypot(u-x,v-y)-radius*Math.sqrt(p.n/12)
      if(d<margin){margin=d;best=p}
    }
    if(best)pause()
    inspect(best?{p:{...best,outside:queue.includes(best)},minute,motion}:null)
  }
  // A stage selection frames the floor, not the roof. Return to the
  // previous overview when the operator clears the selection.
  const overview=useRef(null)
  useEffect(()=>{
    if(focus===3){
      if(overview.current){setCamera(overview.current);overview.current=null}
      return
    }
    if(focus===railFocus&&track){
      if(!overview.current)overview.current=position
      const base={...camera,dx:0,dy:0,zoom:1,all:false,parking:false}
      const scale=cameraView(geometry,base,width,height).scale
      base.zoom=clamp(Math.min((width-80)/130,(height-60)/85)/scale,1,7)
      const centered=cameraView(geometry,base,width,height)
      const [x,y]=centered.screen(track.point)
      setCamera({...base,dx:width*.45-x,dy:height*.5-y})
      return
    }
    if((focus===4||focus===8)&&entry){
      if(!overview.current)overview.current=position
      const view=gateView(geometry,entry,width,height,1,camera)
      setCamera(view)
      return
    }
    if(focus===5&&geometry.landmarks[5]){
      if(!overview.current)overview.current=position
      const base={...camera,parking:false,all:false,zoom:1,dx:0,dy:0}
      const zoom=clamp(Math.min(width/155,height/130)/cameraView(geometry,base,width,height).scale,1,7)
      const [x,y]=cameraView(geometry,{...base,zoom},width,height).screen(geometry.landmarks[5])
      setCamera({...base,zoom,dx:width/2-x,dy:height/2-y})
      return
    }
    if(stage>=0&&layout?.audience(stage).length){
      if(!overview.current)overview.current=position
      const floor=layout.audience(stage)
      const [x,y]=floor.reduce(([x,y],[u,v])=>[x+u/floor.length,y+v/floor.length],[0,0])
      const [sx,sy]=geometry.landmarks[stage]
      const scale=clamp(Math.min((width-90)/115,(height-90)/83),3.7,5.6)
      const base={...camera,parking:false,all:false,zoom:1,dx:0,dy:0}
      const zoom=clamp(scale/cameraView(geometry,base,width,height).scale,1,7)
      const centered=cameraView(geometry,{...base,zoom},width,height)
      const [u,v]=centered.screen([.8*x+.2*sx,.8*y+.2*sy])
      setCamera({...base,zoom,dx:width/2-u,dy:height/2-v})
      return
    }
    if(overview.current){
      setCamera(overview.current)
      overview.current=null
    }else if(geometry.landmarks[focus]){
      const [x,y]=view.screen(geometry.landmarks[focus])
      if(x<50||x>width-50||y<58||y>height-54)setCamera(c=>({...c,dx:c.dx+width/2-x,dy:c.dy+height/2-y}))
    }
  },[focus])
  function resetPlaces(){
    beforePlace.current=null
    setSelected(null)
    setHovered(null)
    change(null)
    inspect(null)
  }
  function close(){
    if(beforePlace.current)setCamera(beforePlace.current)
    if(focus===3)onFocus(3)
    resetPlaces()
  }
  function open(back=false){
    close()
    change(back&&lastSearch.current?lastSearch.current:{query:'',kind:''})
  }
  function select(place){
    if(!beforePlace.current)beforePlace.current=overview.current??position
    if(filter)lastSearch.current=filter
    else if(!selected)lastSearch.current=null
    overview.current=null
    if(focus>=0)onFocus(focus)
    inspect(null)
    setSelected(place.id)
    setHovered(null)
    change(null)
  }
  function showParking(){
    resetPlaces()
    overview.current=null
    if(focus>=0)onFocus(focus)
    setCamera({...cameraHome,flat:camera.flat,angle:camera.angle,parking:!camera.parking})
  }
  useEffect(()=>{
    if(focus>=0){
      if(beforePlace.current)overview.current=beforePlace.current
      resetPlaces()
    }
    if(focus===3)change({kind:'bar',query:'',order:'here'})
    else if(focus<0)change(prev=>prev?.kind==='bar'?null:prev)
  },[focus])
  usePaint(()=>{
    setHovered(null)
    if(!selected||focus>=0)return
    const place=places.find(p=>p.id===selected)
    if(!place){close();return}
    const base={...camera,dx:0,dy:0,zoom:1,all:false,parking:false}
    const plain=cameraView(geometry,base,width,height)
    const [footprint]=projectPlaces([place],plain)
    const narrow=width<=655
    const zoom=clamp(Math.min((width-(narrow?55:340))*.65/Math.max(1,footprint.right-footprint.left),
      (height-(narrow?215:85))*.62/Math.max(1,footprint.bottom-footprint.top)),1,16)
    const centered=cameraView(geometry,{...base,zoom},width,height)
    const [x,y]=centered.screen(place.center,place.height*.5)
    setCamera({...base,zoom,dx:(narrow?width*.5:(width-270)*.5)-x,dy:(narrow?height*.34:height*.5)-y})
  },[selected,focus])
  useEffect(()=>{
    if(!selected&&!filter)return
    const key=e=>{if(e.key==='Escape'){e.preventDefault();close()}}
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[selected,filter,focus])
  const {handlers,scale,transform}=useMapGestures({
    wrap,geometry,camera,width,height,setCamera,tap:chooseGroup,
    hover:p=>setHovered(p?hitPlace(projected,...p)?.id??null:null),
    manual(){
      setHovered(null)
      inspect(null)
      overview.current=beforePlace.current=null
    }
  })
  const zoomLabel=camera.all?'Încadrează zonele de public':'Vezi tot terenul'
  return <div className="twin-map" data-minimal={minimal} role="group" aria-label={'Plan '+plan.name+' · '+time(frame.minute)} data-notice={notice?.kind} data-critical={notice?.kind==='busy'&&notice.pause}>
    <div className="twin-viewport" ref={wrap}>
    <div className="twin-drag" data-hit={!!hovered} {...handlers}>
      <MapGround {...{geometry,view,base}} onStatus={reportTiles}/>
      <canvas ref={ground}/><canvas ref={people}/><canvas ref={roofs}/>
      <svg className="twin-overlay" width="100%" height="100%" viewBox={'0 0 '+width+' '+height} preserveAspectRatio="none" aria-hidden="true">
        {labels.map(({x,y,left,top,width,z})=><g key={z.index}>
          <line x1={x} y1={y} x2={clamp(x,left+9,left+width-9)} y2={top+14} stroke="#ffffffb0" strokeWidth="1"/>
          {z.density!=null&&z.v>=80&&mode!==2?
            <circle cx={x} cy={y} r="15" stroke={zoneColor(z.v)} strokeWidth="2" fill={zoneColor(z.v)} fillOpacity=".22"/>:
            z.index===notice?.zone&&<circle cx={x} cy={y} r="11" stroke="var(--signal)" strokeWidth="2" fill="none"/>}
          <circle cx={x} cy={y} r={z.index===focus?6:3.6} fill={mode===2?'#f5d6e8':zoneColor(z.v)} stroke="#fff" strokeWidth="1.3"/>
        </g>)}
      </svg>
    </div>
    <PlaceLayer stages={layout?.graph?.stages} {...{track,result,places,projected,visits,selected,hovered,view,labels,select,open,close,filter,change,showParking}}
      schedule={motion?.railSchedule} rail={showRail?mark:null} parking={camera.parking} minute={frame.instant??frame.minute}/>
    {labels.map(({z,left,top,width,extra})=>{
      const announced=notice?.zone===z.index||notice?.kind==='entry'&&z.gate!=null
      const soon=upcoming.find(n=>n.zone===z.index)
      const live=z.show&&z.show.start<=frame.minute&&z.show.end>frame.minute
      const Icon=announced?noticeIcons[notice.kind]:icons[z.index]
      return <button className="twin-pin" data-announced={announced} key={z.index} style={{left,top,width,'--pin':zoneColor(z.v)}} title={z.name+' · '+fmt(z.n)+' persoane'+(z.density!=null?' · '+z.density.toFixed(2)+' pers./m²':' din '+fmt(z.cap))} aria-pressed={z.index===focus} onClick={()=>onFocus(z.index)}>
        {announced&&extra>0&&<span className="twin-tag">{notice.title.replace(/^(Headliner|Moment artistic) · /,'')}</span>}
        {!announced&&extra>0&&(soon||live)&&<span className="twin-tag twin-now" title={soon?.title??z.show?.name}>{soon?soon.title.replace(/^Headliner · /,''):'Live · '+z.show.name}</span>}
        <Icon size={14}/><span>{z.name}</span>{mode!==2&&<b>{z.v}%</b>}
      </button>
    })}
    {showRail&&<button className="crossing-pin" data-danger={!!danger} aria-pressed={focus===railFocus} onClick={()=>onFocus(railFocus)}
      style={{left:clamp(mark[0],14,width-24),top:clamp(mark[1],54,height-55)}}
      title={danger?'Traversare blocată':'Vezi trecerea la nivel'}>
      {danger?<AlertTriangle size={16}/>:<TrainFront size={15}/>}
      {(danger||focus===railFocus)&&<span>{danger?'Barieră coborâtă':'Barieră ridicată'}{waitingAtRail>0&&<small>{fmt(waitingAtRail)} în așteptare</small>}</span>}
    </button>}
    {danger&&!showRail&&<button className="crossing-edge" onClick={()=>onFocus(railFocus)}><AlertTriangle size={15}/>Traversare blocată</button>}
    <div className="twin-layers">{['Densitate','Fluxuri','Plan'].map((l,i)=><button key={l} aria-pressed={mode===i} onClick={()=>setMode(i)}>{l}</button>)}</div>
    {base!=='Plan'&&(tilesOk===false?<span className="map-credit">{base} indisponibil · Plan local</span>:<Credit base={base}/>)}
    <div className="twin-orbit">
      {!minimal&&<BackgroundPicker/>}
      <MapButton icon={minimal?Eye:EyeOff} label={minimal?'Arată interfața':'Ascunde interfața'} onClick={()=>{resetPlaces();setMinimal(!minimal)}}/>
      <button title="Schimbă perspectiva" aria-label={camera.flat?'Vezi în 3D':'Vezi în 2D'} onClick={()=>transform({flat:!camera.flat})}>{camera.flat?'2D':'3D'}</button>
      <MapButton label="Rotește terenul" icon={RotateCw} onClick={()=>transform({angle:camera.angle+Math.PI/6})}/>
    </div>
    <div className="twin-tools">
      <MapButton icon={Plus} label="Apropie" disabled={camera.zoom>=16} onClick={()=>scale(1.35)}/>
      <MapButton icon={Minus} label="Depărtează" disabled={camera.zoom<=.48} onClick={()=>scale(1/1.35)}/>
      <MapButton icon={Maximize} label={zoomLabel} onClick={()=>{resetPlaces();overview.current=null;if(focus>=0)onFocus(focus);setCamera({...camera,parking:false,all:!camera.all,dx:0,dy:0,zoom:1})}}/>
      <MapButton icon={Focus} label="Restabilește vederea" onClick={()=>{resetPlaces();if(focus>=0)onFocus(focus);overview.current=null;setCamera(cameraHome)}}/>
    </div>
    <div className="twin-legend">
      {mode===0&&view.scale<3.8&&<span className="twin-sizes" title="Selectează o siluetă pentru detalii despre grup"><UsersRound size={14}/> Grupuri</span>}
      {mode===0?['Liber','Aglomerat','Dens','În exterior'].map((t,i)=><span key={t}><i style={{background:densityColors[i]||'#e3f5ff'}}/>{t}</span>):mode===1?
        <span>{stage>=0&&activity?fmt(activity.areas[stage].incoming)+' spre scenă · '+fmt(activity.areas[stage].outgoing)+' dinspre scenă':fmt(activity?.walking||0)+' persoane în mișcare'}</span>:<span>Plan GIS · {plan.name}</span>}
    </div>
    <div className="twin-north" aria-hidden="true">N<svg width="20" height="22" viewBox="0 0 20 22" style={{transform:'rotate('+camera.angle+'rad)'}}><path fill="#fff" d="M10 1L18 21L10 16L2 21Z"/><path fill="#927f99" d="M10 1L18 21L10 16Z"/></svg></div>
    {!playing&&group?.motion===motion&&motion&&Math.floor(group.minute)===frame.minute&&<GroupInfo {...{group,motion,view,zones}} close={()=>inspect(null)}/>}
    </div>
    {warning&&notice&&<div className="twin-warning">{warning}</div>}
    <MapNotice {...{notices,index,step,onFocus,warning,hold,resume}}/>
  </div>
}
