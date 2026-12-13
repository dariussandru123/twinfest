import {cameraProjection,cameraScene,overviewPoint} from './camera-scene'
import {drawDronePreview} from './drone-render'
import {droneSize} from './drone-zones'
import {anchors} from './plan'

// Pole coordinates are relative to the zone, drone coordinates to the whole
// site. Aim between the mount and its ground target: nearby poles can share
// the same stage target even though they cover different parts of the crowd.
export function sectorAerial(plan,zone,pole,registered){
 const scene=cameraScene(plan,{drone:true})
 const origin=overviewPoint(plan,anchors(plan)[zone])
 const focus=origin.map((v,i)=>v+(pole.position[i]+pole.lookAt[i])/2)
 if(registered){
  const {width,height}=droneSize
  const project=cameraProjection(scene.camera,width,height)
  const [x,y]=project(focus),[ax,ay]=project(origin)
  // Keep the stage or entrance in view as a landmark, including on the back rows.
  const w=Math.max(180,2*(Math.abs(x-ax)+40),32/9*(Math.abs(y-ay)+32))
  if(x>=w/2&&x<=width-w/2&&y>=w*9/32&&y<=height-w*9/32)
   return {crop:[x,y,width/w]}
 }
 // An imported site has no matching archive. Point a local virtual drone
 // at the same ground position instead of displaying another site's photos.
 const [x,y]=focus
 scene.camera={...scene.camera,position:[x,y-58,140],lookAt:[x,y,0],horizontalFov:78}
 return {scene}
}

// Preview the sensor guide locally. Labels are added only in the UI.
export function drawOverview(canvas,plan,scene,zones,mode,at,heat=[],labelsVisible=true){
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 const {width:w,height:h}=canvas
 const project=cameraProjection(scene.camera,w,h)
 const targets=anchors(plan)
 const areas=zones.map(z=>({people:z.n,position:overviewPoint(plan,targets[z.index])}))
 drawDronePreview(canvas,{scene,areas,mode,at,heat})
 if(!labelsVisible)return
 // Label the three stage anchors on the local view only.
 const labels=targets.slice(0,3).flatMap((f,i)=>{
  const name=zones.find(z=>z.index===i)?.name
  if(!f||!name)return []
  const [x,y]=project(overviewPoint(plan,f))
  return [{x,y,name}]
 }).sort((a,b)=>a.y-b.y)
 ctx.font='600 25px Arial, sans-serif'
 ctx.textBaseline='middle'
 const last=[0,0]
 for(const {x,y,name} of labels){
  const right=x>w*.48,dir=right?1:-1
  const end=right?w-36:36
  const ty=Math.max(last[+right]+55,Math.min(h-114,Math.max(112,y-44)))
  last[+right]=ty
  const textWidth=Math.min(208,ctx.measureText(name).width)
  const edge=end-dir*(textWidth+24)
  if(ty>h-60||dir*(edge-x)<35)continue
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.lineTo(x+dir*44,ty)
  ctx.lineTo(edge,ty)
  ctx.strokeStyle='#ffffffad'
  ctx.lineWidth=1.6
  ctx.stroke()
  ctx.fillStyle='#111111e6'
  ctx.fillRect(Math.min(end,edge),ty-21,textWidth+24,42)
  ctx.fillStyle='#ffffff'
  ctx.fillText(name,Math.min(end,edge)+12,ty,208)
  ctx.beginPath()
  ctx.arc(x,y,5,0,Math.PI*2)
  ctx.fill()
 }
}
