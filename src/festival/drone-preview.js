import {cameraProjection,overviewPoint} from './camera-scene'
import {drawDronePreview} from './drone-render'
import {anchors} from './plan'

// Preview the sensor guide locally. Labels are added only in the UI.
export function drawOverview(canvas,plan,scene,zones,mode,at,heat=[]){
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 const {width:w,height:h}=canvas
 const project=cameraProjection(scene.camera,w,h)
 const targets=anchors(plan)
 const areas=zones.map(z=>({people:z.n,position:overviewPoint(plan,targets[z.index])}))
 drawDronePreview(canvas,{scene,areas,mode,at,heat})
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
