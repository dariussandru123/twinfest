import {cameraScene,cameraCanvas,cameraProjection,overviewAt,overviewPoint} from './camera-scene'
import {drawDronePreview} from './drone-render'
import {crowd,poleCanvas,light} from './camera-preview'
import {anchors} from './plan'
import {random} from './hazards'
import {paintRail} from './rail-map'
import {captureSeconds} from './alert-capture'

const W=1024,H=576

function surface(w=W,h=H){
 const canvas=document.createElement('canvas')
 canvas.width=w
 canvas.height=h
 return canvas
}

// Aim a fresh drone scene at the incident. Keep full precision locally and
// prioritise the structures closest to the sight line for the API.
function aim(scene,[x,y],kind){
 const height=kind==='hot'?32:kind==='rail'?52:76
 scene.camera={mount:'drone',aspect:'16:9',position:[x,y-Math.round(height*.52),height],lookAt:[x,y,0],horizontalFov:71}
 const distance=item=>Math.min(...(item.footprint??item.path).map(([a,b])=>Math.hypot(a-x,b-y)))
 scene.nearby=scene.nearby.map(item=>({item,d:distance(item)}))
  .filter(({d,item})=>d<height*2||item.kind==='railway'&&kind==='rail')
  .sort((a,b)=>a.d-b.d).slice(0,60).map(({item})=>item)
}

export function renderAlert(plan,geometry,capture){
 const {incident,source,mode,point,minute,counts,trains}=capture
 const {kind}=incident
 const scene=cameraScene(plan,source)
 const at=captureSeconds(capture)
 const r=random(at+1)
 let canvas
 const hour=Math.floor(minute%1440/60)
 if(!source.drone)canvas=poleCanvas(scene,incident,hour,r)
 else if(!point){
  const targets=anchors(plan)
  const areas=(counts??[]).flatMap(([index,people])=>targets[index]?[{people,position:overviewPoint(plan,targets[index])}]:[])
  canvas=surface()
  drawDronePreview(canvas,{scene,areas,mode,at})
 }else{
  aim(scene,overviewAt(plan,point),kind)
  const {camera}=scene
  canvas=cameraCanvas(scene,ctx=>{
   if(kind==='rail'&&geometry?.rail){
    const project=cameraProjection(camera,W,H)
    const screen=([x,y])=>project([x,-y])
    const scale=W/2/Math.tan(camera.horizontalFov*Math.PI/360)/camera.position[2]
    // The full line extends behind this close lens. Project only the
    // crossing segment, otherwise a distant endpoint folds over the rails.
    const {rail}=geometry
    const axis=Array.from({length:33},(_,i)=>rail.along(4*i-64))
    const barriers=[{start:minute,end:minute+1,trains:(trains??[]).filter(t=>Math.abs(minute-t.minute)<.15)}]
    const approach=[]
    const n=rail.approaches.length
    for(let i=0;n&&i<Math.min(96,Math.floor(incident.people/5));i++){
     const travel=rail.approaches[i%n],side=i%(2*n)<n?-1:1
     const pos=travel(side,6+Math.floor(i/(4*n))*1.6,(i%(4*n)<2*n?-1:1)*1.3)
     approach.push({pos,side,rank:i,waiting:true,fade:1})
    }
    paintRail(ctx,{...rail,axis},{scale,screen,width:W,height:H},{barriers},minute,0,approach)
   }else if(!['hot','loss','rail'].includes(kind))crowd(ctx,camera,incident,r)
  })
 }
 if(source.drone)light(canvas,incident,hour,r)
 const reference=canvas.toDataURL('image/jpeg',.88)
 if(!reference.startsWith('data:image/jpeg;base64,'))throw Error('Proiecție GIS incompletă')
 return {source,mode,at,scene,incident,reference}
}
