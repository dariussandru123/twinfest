import {random} from './hazards'

// Local white-hot simulation. Brightness represents relative contrast only.
const gray=n=>'rgb('+n+' '+n+' '+n+')'
const tau=Math.PI*2

// Blend coarse patches of ground with fine, irregular grass at sensor scale.
function terrain(ctx,w,h,r){
 const field=new Float32Array(w*h)
 for(const [step,amplitude] of [[85,48],[38,42],[17,39],[8,37],[4,43],[2,39],[1,38]]){
  const stride=Math.ceil(w/step)+1
  const grid=Float32Array.from({length:stride*(Math.ceil(h/step)+1)},()=>(r()-.5)*amplitude)
  for(let y=0,i=0;y<h;y++){
   const row=Math.floor(y/step)*stride,t=y%step/step
   for(let x=0;x<w;x++,i++){
    const j=row+Math.floor(x/step),u=x%step/step
    const a=grid[j]*(1-u)+grid[j+1]*u,b=grid[j+stride]*(1-u)+grid[j+stride+1]*u
    field[i]+=a*(1-t)+b*t
   }
  }
 }
 const image=ctx.createImageData(w,h),p=image.data
 for(let i=0;i<field.length;i++){
  const v=63+field[i]
  p[i*4]=p[i*4+1]=p[i*4+2]=v
  p[i*4+3]=255
 }
 ctx.putImageData(image,0,0)
}

// Sprays of leaves converge on stems, including a few in front of the subject.
function branch(ctx,r,x,y,angle,length,shade){
 ctx.save()
 ctx.translate(x,y)
 ctx.rotate(angle)
 ctx.strokeStyle=gray(shade-18)
 ctx.lineWidth=1.6
 ctx.beginPath()
 ctx.moveTo(0,0)
 ctx.quadraticCurveTo(length*.5,-4,length,0)
 ctx.stroke()
 for(let i=0;i<length/2;i++){
  const t=r(),side=i%2?1:-1
  const size=(3+r()*7)*(1-t*.43)
  ctx.beginPath()
  ctx.ellipse(t*length,side*r()*size-1,size,size*(.21+r()*.29),side*(.4+r()),0,tau)
  ctx.fillStyle=gray(Math.max(6,Math.round(shade+(r()-.5)*85)))
  ctx.fill()
 }
 ctx.restore()
}

// Oblique view of a clothed person lying still. Use a cooler edge around
// each curved surface, with separate heat ranges for fabric, hair and skin.
function silhouette(ctx,pose){
 const part=(path,y,r,edge,core)=>{
  const fill=ctx.createLinearGradient(0,y-r,0,y+r)
  fill.addColorStop(0,gray(edge))
  fill.addColorStop(.44,gray(core))
  fill.addColorStop(1,gray(edge-12))
  ctx.fillStyle=fill
  ctx.fill(new Path2D(path))
 }
 // The joints vary slightly between detections, but stay fixed on replay.
 const pivot=(x,y,angle)=>{
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.translate(-x,-y)
 }
 // Shoes, bent leg and extended leg.
 pivot(-14,-10,pose()*.28-.16)
 part('M-87 -20 Q-95 -29 -98 -27 L-102 -14 Q-101 -7 -92 -8 L-87 -11Z',-16,9,92,155)
 part('M4 -16 Q-14 -24 -41 -36 Q-50 -40 -57 -34 L-92 -20 L-90 -10 Q-68 -12 -48 -22 L-11 0 L6 0Z',-19,19,151,211)
 ctx.restore()
 part('M-92 14 Q-103 10 -105 20 L-103 36 Q-100 40 -96 36 L-89 24Z',22,14,100,159)
 part('M6 -3 L-23 -1 Q-35 3 -48 4 Q-65 3 -94 14 L-92 25 Q-69 24 -48 19 Q-11 22 4 15Z',11,14,142,204)
 part('M10 -19 Q-3 -18 -27 -32 L-37 -11 L-22 -2 L-36 0 L-33 21 Q-15 24 7 17Z',0,24,112,151)
 // One elbow flexed towards the head, the other arm resting by the hip.
 pivot(51,-23,pose()*.64-.23)
 part('M45 -23 Q44 -35 36 -46 Q31 -53 39 -56 Q48 -60 65 -59 L67 -51 Q53 -49 48 -48 Q60 -37 60 -24Z',-40,20,175,232)
 part('M64 -58 L72 -63 Q82 -65 82 -60 L77 -55 L70 -52 L65 -51Z',-57,7,179,224)
 ctx.restore()
 pivot(50,20,pose()*.38-.21)
 part('M52 15 Q42 20 25 37 Q22 40 14 35 L-7 25 L-9 33 Q19 55 29 49 L61 29Z',33,17,168,232)
 part('M-4 26 L-15 22 Q-28 22 -21 29 L-8 34Z',28,6,177,226)
 ctx.restore()
 // T-shirt, folds in the fabric, neck and head turned to the side.
 part('M-5 -20 Q18 -16 37 -23 L41 -34 L59 -36 Q68 -29 66 -8 L65 13 Q65 21 55 27 L44 34 L32 22 L35 17 Q18 18 2 21 L-6 16Z',0,27,126,189)
 part('M2 -16 L9 1 L4 14 L6 -2 Z M15 -13 L13 1 L18 -6 Z M29 -17 L44 -10 L41 -15 Z M40 12 L54 17 L44 16Z',0,17,108,151)
 part('M59 -8 L78 -13 L79 5 L66 8 L59 5Z',-2,11,166,244)
 part('M71 -9 Q75 -15 86 -15 Q98 -14 101 -4 Q104 12 86 13 Q75 12 71 6Z',-1,14,107,148)
 part('M72 -8 L77 -12 L81 -17 L84 -14 Q94 -15 96 -9 L93 -1 L86 1 L82 5 L76 4Z',-6,11,203,255)
}

function reticle(ctx,cx,cy,angle){
 const x=Math.abs(Math.cos(angle)),y=Math.abs(Math.sin(angle))
 const dx=Math.round(19+Math.hypot(108*x,76*y)),dy=Math.round(17+.9*Math.hypot(108*y,76*x))
 ctx.strokeStyle='#ffda65'
 ctx.lineWidth=2
 ctx.beginPath()
 for(const a of [-1,1]){
  for(const b of [-1,1]){
   ctx.moveTo(cx+a*(dx-16),cy+b*dy)
   ctx.lineTo(cx+a*dx,cy+b*dy)
   ctx.lineTo(cx+a*dx,cy+b*(dy-16))
  }
  ctx.moveTo(cx+a*(dx+9),cy)
  ctx.lineTo(cx+a*(dx-3),cy)
 }
 ctx.stroke()
}

export function paintThermalDetail(canvas,{spot,since,angle=0}){
 const {width:w,height:h}=canvas
 const seed=spot.point.reduce((s,n)=>Math.imul(s,31)+Math.round(n*1e6),0)
 const r=random(seed),rad=angle*Math.PI/180
 const layer=document.createElement('canvas')
 layer.width=w;layer.height=h
 const ctx=layer.getContext('2d')
 terrain(ctx,w,h,r)
 for(let i=0;i<70;i++){
  const x=r()*w,y=r()*h,shade=17+r()*89
  if(Math.hypot(x-w/2,y-h/2)<82)continue
  for(let j=0;j<11;j++)branch(ctx,r,x,y,r()*tau,19+r()*50,Math.round(shade+r()*22))
 }
 ctx.save()
 ctx.translate(w/2,h/2)
 ctx.scale(1,.9)
 ctx.rotate(rad)
 const pose=random(seed+since+angle)
 if(pose()<.5)ctx.scale(1,-1)
 silhouette(ctx,pose)
 for(let j=0;j<7;j++){
  branch(ctx,r,-34,-82,1.3+r()*1.25,30+r()*33,58)
  branch(ctx,r,18,76,-2+r(),20+r()*27,74)
 }
 ctx.restore()

 // Optical softness, a slight falloff at the edges and fixed sensor grain.
 const out=canvas.getContext('2d')
 out.save()
 out.filter='blur(1.15px)'
 out.drawImage(layer,0,0)
 out.filter='blur(5px)'
 out.globalAlpha=.16
 out.drawImage(layer,0,0)
 out.restore()
 const image=out.getImageData(0,0,w,h),p=image.data,noise=random(seed+since)
 const columns=Float32Array.from({length:w},()=>(noise()-.5)*5)
 for(let y=0,i=0;y<h;y++){
  const dy=y/h-.5
  for(let x=0;x<w;x++,i+=4){
   const dx=x/w-.5
   const v=p[i]*(1-.85*(dx*dx+dy*dy))+columns[x]+(noise()-.5)*17
   p[i]=p[i+1]=p[i+2]=v
   p[i+3]=255
  }
 }
 out.putImageData(image,0,0)
 reticle(out,w/2,h/2,rad)
}
