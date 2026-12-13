import React,{useEffect,useRef} from 'react'
import {useUI,Panel,Button} from './ui'
import {cameraScene,overviewPoint,overviewAt,cameraProjection} from './camera-scene'
import {drawDronePreview} from './drone-render'
import {anchors} from './plan'
import {clock} from './monitoring'
import {random} from './hazards'

// Thermal zoom on a warm signature the drone found in vegetation. The whole site is rendered once in
// thermal mode (same GIS render as the drone preview), then cropped and magnified around the spot.
// The bushes and the body are painted over the crop, blurred like a low-resolution infrared sensor.
const W=1920,H=1080,ZOOM=5,OUT_W=640,OUT_H=360,MAP_W=480,MAP_H=270
const number=n=>String(n).replace('.',',')

function renderSite(plan,monitor,spot){
  const scene=cameraScene(plan,monitor.drone)
  const site=document.createElement('canvas')
  site.width=W;site.height=H
  const position=overviewAt(plan,spot.point)
  // The zoom shows only the ground: the crowds are far from the spot and would hide the vegetation.
  drawDronePreview(site,{scene,areas:[],mode:'thermal',at:monitor.at})
  const [x,y]=cameraProjection(scene.camera,W,H)(position)
  const cw=W/ZOOM,ch=H/ZOOM
  return {scene,position,site,x,y,cw,ch,sx:Math.max(0,Math.min(W-cw,x-cw/2)),sy:Math.max(0,Math.min(H-ch,y-ch/2))}
}
function paintOverview(canvas,plan,monitor,{scene,position,sx,sy,cw,ch}){
  const targets=anchors(plan),k=MAP_W/W
  const areas=monitor.zones.map(z=>({people:z.n,position:overviewPoint(plan,targets[z.index])}))
  drawDronePreview(canvas,{scene,areas,mode:'thermal',at:monitor.at,heat:[{position}]})
  const ctx=canvas.getContext('2d')
  ctx.strokeStyle='#ffd23f';ctx.lineWidth=2
  ctx.strokeRect(sx*k,sy*k,cw*k,ch*k)
}
function paintZoom(canvas,{site,x,y,sx,sy,cw,ch},seed,angle){
  const ctx=canvas.getContext('2d'),r=random(seed)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(site,sx,sy,cw,ch,0,0,OUT_W,OUT_H)
  const cx=(x-sx)*OUT_W/cw,cy=(y-sy)*OUT_H/ch
  // Night ground has cooled down; only vegetation and bodies keep some warmth.
  ctx.fillStyle='rgba(10,10,10,.42)';ctx.fillRect(0,0,OUT_W,OUT_H)
  const clump=(bx,by,radius,shade,alpha)=>{
    const g=ctx.createRadialGradient(bx,by,0,bx,by,radius)
    g.addColorStop(0,'rgba('+shade+','+shade+','+shade+','+alpha+')')
    g.addColorStop(1,'rgba('+shade+','+shade+','+shade+',0)')
    ctx.fillStyle=g
    ctx.beginPath();ctx.arc(bx,by,radius,0,Math.PI*2);ctx.fill()
  }
  // Bushes hold a little more warmth than the cooling ground around them.
  for(let i=0;i<150;i++){const a=r()*Math.PI*2,d=20+Math.sqrt(r())*260;clump(cx+Math.cos(a)*d*1.6,cy+Math.sin(a)*d,16+r()*38,62+r()*40,.7)}
  for(let i=0;i<5200;i++){
    // Leaf texture, denser inside the bushes around the body.
    const a=r()*Math.PI*2,d=Math.sqrt(r())*320,v=Math.round(52+r()*62)
    ctx.fillStyle='rgba('+v+','+v+','+v+','+(d<170?.62:.4)+')'
    ctx.fillRect(cx+Math.cos(a)*d*1.7,cy+Math.sin(a)*d,1.5+r()*3.5,1.5+r()*3.5)
  }
  // A person lying on the ground: head, torso and limbs, hottest at the core.
  ctx.save()
  ctx.translate(cx,cy);ctx.rotate(angle*Math.PI/180);ctx.scale(1.5,1.5)
  const part=(px,py,rx,ry,rot,v)=>{ctx.fillStyle='rgb('+v+','+v+','+v+')';ctx.beginPath();ctx.ellipse(px,py,rx,ry,rot,0,Math.PI*2);ctx.fill()}
  ctx.filter='blur(4px)'
  part(0,0,30,12,0,222);part(38,0,10,10,0,248)
  part(-42,-6,25,6,.15,202);part(-40,8,24,6,-.12,198)
  part(10,-17,17,4.5,-.55,208);part(6,16,15,4.5,.7,204)
  ctx.filter='blur(1.5px)'
  part(2,0,17,6,0,244);part(38,0,5,5,0,255)
  ctx.restore()
  // Leaves in front of the body: it is half hidden in the bushes.
  for(let i=0;i<16;i++){const a=r()*Math.PI*2,d=r()*42;clump(cx+Math.cos(a)*d*1.3,cy+Math.sin(a)*d*.8,8+r()*12,66+r()*22,.62)}
  // Sensor grain and lens vignette.
  const image=ctx.getImageData(0,0,OUT_W,OUT_H),px=image.data
  for(let i=0;i<px.length;i+=4){const n=(r()-.5)*16;px[i]+=n;px[i+1]+=n;px[i+2]+=n}
  ctx.putImageData(image,0,0)
  const v=ctx.createRadialGradient(OUT_W/2,OUT_H/2,OUT_H*.3,OUT_W/2,OUT_H/2,OUT_W*.62)
  v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.55)')
  ctx.fillStyle=v;ctx.fillRect(0,0,OUT_W,OUT_H)
  // Tracking reticle around the signature.
  ctx.strokeStyle='#ffd23f';ctx.lineWidth=2
  const bw=104,bh=76,l=18
  for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const ex=cx+dx*bw,ey=cy+dy*bh
    ctx.beginPath();ctx.moveTo(ex-dx*l,ey);ctx.lineTo(ex,ey);ctx.lineTo(ex,ey-dy*l);ctx.stroke()
  }
  ctx.beginPath();ctx.moveTo(cx-bw-14,cy);ctx.lineTo(cx-bw+4,cy);ctx.moveTo(cx+bw-4,cy);ctx.lineTo(cx+bw+14,cy);ctx.stroke()
}

export function ThermalZoom({spot,angle=0,temp,since}){
  const {plan,monitor}=useUI()
  const zoom=useRef(null),overview=useRef(null)
  // Paint once per detection: the heavy site render should not repeat on every 5 s tick.
  useEffect(()=>{
    const site=renderSite(plan,monitor,spot)
    paintOverview(overview.current,plan,monitor,site)
    paintZoom(zoom.current,site,since+spot.id.length,angle)
  },[plan,spot.id,since])
  return <figure className="thermal-zoom">
    <div className="thermal-frames">
      <div className="thermal-frame">
        <canvas ref={overview} width={MAP_W} height={MAP_H} role="img" aria-label={'Dronă 01 · termoviziune · zona mărită este încadrată'}/>
        <span className="thermal-tag">Dronă 01 · IR</span>
      </div>
      <div className="thermal-frame">
        <canvas ref={zoom} width={OUT_W} height={OUT_H} role="img" aria-label={'Zoom termic ×'+ZOOM+' · semnătură umană în vegetație'}/>
        <span className="thermal-tag">Zoom ×{ZOOM}</span>
        <span className="thermal-time">{clock(monitor.at)}</span>
        <span className="thermal-reading">≈{number(temp)} °C · nemișcată {Math.max(0,monitor.at-since)} s</span>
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
