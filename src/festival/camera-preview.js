import {cameraCanvas,cameraProjection} from './camera-scene'
import {lens} from './camera-lens'
import {random} from './hazards'
import {person,silhouettes} from './people'
import {CLOCK_ORIGIN,sectors} from './monitoring'

// Populate the visible part of the ground, before drawing walls and roofs.
// These illustrative silhouettes never enter the sensor counts.
export function crowd(ctx,camera,{kind,occupancy},r){
 const {width:W,height:H}=ctx.canvas
 const {view,project}=lens(camera,W,H)
 const [x,y,z]=camera.position,[a,b]=camera.lookAt
 const length=Math.hypot(a-x,b-y)||1,ux=(a-x)/length,uy=(b-y)/length
 const queue=kind==='queue',drone=camera.mount==='drone'
 const colors=['#ddbe8e','#344364','#232638','#a7588f','#becacc','#457a90','#774860','#269a90']
 const width=drone?z*.44:Math.min(length*.6,34)
 const count=kind==='drop'?135:Math.round(Math.min(1.2,(occupancy??40)/100)*(queue?160:1100))
 const dots=[]
 for(let i=0;i<count;i++){
  const side=queue?(i%5-2)*1.12+(r()-.5)*.62:(r()*2-1)*width
  const depth=queue ? .6-Math.floor(i/5)*.86+r()*.45:drone?(r()-.5)*width:
   (r()-.83)*length*.72
  if(kind==='fight'&&Math.hypot(side,depth+length*.18)<Math.min(6,length*.17))continue
  const point=[a+depth*ux+side*uy,b+depth*uy-side*ux]
  const foot=view(point),head=view(point,1.56+r()*.36)
  if(foot[2]<1||head[2]<1)continue
  const [px,py]=project(foot)
  if(px<0||px>W||py<0||py>H+70)continue
  const height=Math.max(5,py-project(head)[1])*1.15
  dots.push({px,py,height,color:colors[Math.floor(r()*colors.length)]})
 }
 ctx.save()
 for(const {px,py,height,color} of dots.sort((l,r)=>l.py-r.py)){
  const list=[]
  person(list,px,py,height,Math.floor(r()*8),r()<.5?1:-1)
  ctx.fillStyle=color
  silhouettes(ctx,list,1,0)
 }
 ctx.restore()
}

// Recessed service windows and stage panels on the actual projected wall.
// Using its four corners keeps the detail aligned when the plan rotates.
function frontage(canvas,{target,camera}){
 const {width:W,height:H}=canvas
 const {kind,footprint,height_m:h}=target
 if(!h||!footprint||!['bar','food','stage'].includes(kind))return
 const [x,y]=camera.position,project=cameraProjection(camera,W,H)
 const sides=footprint.slice(1).map((b,i)=>{
  const a=footprint[i]
  return {a,b,d:Math.hypot((a[0]+b[0])/2-x,(a[1]+b[1])/2-y)}
 })
 const {a,b}=sides.sort((u,v)=>u.d-v.d)[0]
 const point=(u,v)=>project([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])],h*v)
 const ctx=canvas.getContext('2d')
 function panel(l,t,r,b,color){
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.moveTo(...point(l,t))
  ctx.lineTo(...point(r,t));ctx.lineTo(...point(r,b))
  ctx.lineTo(...point(l,b));ctx.closePath();ctx.fill()
 }
 const stage=kind==='stage',n=stage?8:3
 ctx.save()
 panel(0,1,1,0,'#1c2034')
 for(let j=0;j<n;j++){
  const l=(j+.06)/n,r=(j+.94)/n
  panel(l,.79,r,.29,stage?(j%2?'#e35294':'#8060de'):'#b97852')
  if(!stage){
   for(let k=0;k<4;k++){
    const u=l+.016+k*.07
    panel(u,.72,u+.048,.57,'#362742')
    panel(u,.68,u+.046,.66,'#edc9a7')
   }
   panel(l,.54,r,.32,'#563c3a')
  }
 }
 ctx.shadowColor=stage?'#ff3eae':'#ffaf58';ctx.shadowBlur=12
 panel(0,.92,1,.85,stage?'#ff97e5':'#ffdf95')
 panel(0,.34,1,.29,'#ffe9b7')
 ctx.restore()
}

export function light(canvas,incident,hour,r){
 const {width:W,height:H}=canvas
 const {kind,weather}=incident
 const night=hour<6||hour>=21
 const ctx=canvas.getContext('2d')
 if(kind==='person'||kind==='hot'){
  ctx.filter='grayscale(1) brightness(.46)'
  ctx.drawImage(canvas,0,0)
  ctx.filter='none'
  if(kind==='hot'){
   const glow=ctx.createRadialGradient(W/2,H/2,4,W/2,H/2,48)
   glow.addColorStop(0,'white');glow.addColorStop(.4,'#eeeeeee8');glow.addColorStop(1,'#ffffff00')
   ctx.fillStyle=glow;ctx.fillRect(0,0,W,H)
  }
  return
 }
 const wide=['rain','storm'].includes(kind)
 if(!wide){
  ctx.fillStyle=night?'#080e28a8':hour>=18?'#f59d6430':'#3e5b7720'
  ctx.fillRect(0,0,W,H)
  ctx.globalCompositeOperation='screen'
  const lights=kind==='rail'?[[.49,.29,'#ff9348'],[.45,.64,'#ff9348']]:[[.28,.4,'#fa6292'],[.76,.36,'#409fff'],[.5,.32,'#f3c88a']]
  for(const [x,y,color] of lights){
   const glow=ctx.createRadialGradient(W*x,H*y,0,W*x,H*y,W*.235)
   glow.addColorStop(0,color+(night?'4a':'1f'));glow.addColorStop(1,color+'00')
   ctx.fillStyle=glow;ctx.fillRect(0,0,W,H)
  }
  ctx.globalCompositeOperation='source-over'
 }
 if(['rain','storm'].includes(weather)){
  ctx.fillStyle='#192e505e';ctx.fillRect(0,0,W,H)
  ctx.strokeStyle='#c9e6ff55'
  ctx.beginPath()
  for(let i=0;i<850;i++){
   const x=r()*W,y=r()*H
   ctx.moveTo(x,y);ctx.lineTo(x-(weather==='storm'?8:2),y+3+r()*11)
  }
  ctx.stroke()
 }
}

export function poleCanvas(scene,display,hour,r,width=1024){
 // People waiting at the counter are on the camera side of the kiosk.
 // Draw them in front of it so the service window can't hide their heads.
 const queue=display.kind==='queue'
 const draw=ctx=>crowd(ctx,scene.camera,display,r)
 const canvas=cameraCanvas(scene,queue?null:draw,width)
 if(queue){
  frontage(canvas,scene)
  draw(canvas.getContext('2d'))
 }
 light(canvas,display,hour,r)
 if(!queue)frontage(canvas,scene)
 return canvas
}

// Use exactly the same projected view for the local preview and the
// optional single image request. No crop or aerial reference is involved.
export function polePreview(scene,{sector,at,occupancy,weather,compact=false}){
 if(scene.camera.mount!=='pole')throw Error('Selectează o cameră fixă.')
 const r=random(at+sector*113+1)
 const kind=['bar','food'].includes(scene.target.kind)?'queue':scene.target.kind
 const display={kind,occupancy,weather}
 const hour=Math.floor(((at+CLOCK_ORIGIN*60)%86400+86400)%86400/3600)
 const canvas=poleCanvas(scene,display,hour,r,compact?448:1024)
 return canvas.toDataURL('image/jpeg',compact ? .8 : .9)
}

export function poleRequest(scene,reference,source,zone,at,weather){
 const {id,zone:index,sector,drone}=source
 if(drone||!source.online||zone.index!==index||scene.camera.mount!=='pole'||!reference)
  throw Error('Verifică sursa și perspectiva camerei.')
 return {source:{id,zone:index,sector,drone:false},scene,reference,mode:'rgb',
  at:((at%86400)+86400)%86400,count:source.estimate??source.count,zonePeople:zone.n,
  zoneCapacity:zone.cap,sectorCount:sectors[index],occupancy:zone.v,poleStill:{weather}}
}
