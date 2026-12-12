import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const code=buildSync({entryPoints:['src/festival/twin-geometry.js'],platform:'node',bundle:true,
 format:'cjs',write:false,loader:{'.geojson':'json'}})
const mod={exports:{}}
new Function('module',code.outputFiles[0].text)(mod)
const {drawCrowds,groupRadius}=mod.exports
let dots,glows,lines,rims,strokes,gradients
const brush={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
const ctx={
 setTransform(a,b,c,d){assert.deepEqual([a,b,c,d],[2,0,0,2])},
 clearRect(){dots=[];glows=[];lines=[];rims=0;strokes=[];gradients=[]},
 save(){this.alpha=this.globalAlpha},restore(){this.globalAlpha=this.alpha},scale(){},
 createLinearGradient(){
  const stops=[]
  gradients.push(stops)
  return {addColorStop:(at,c)=>{assert.ok(at>=0&&at<=1);stops.push([at,c])}}
 },
 beginPath(){},moveTo(){},fill(){},
 stroke(){rims++;strokes.push({color:this.strokeStyle,width:this.lineWidth,alpha:this.globalAlpha})},
 lineTo(x,y){lines.push([x,y])},
 arc(x,y,r){dots.push({x,y,r,color:this.fillStyle,alpha:this.globalAlpha})},
 drawImage(){glows.push(this.globalAlpha)}
}
const canvas={getContext:()=>ctx,ownerDocument:{createElement:()=>({getContext:()=>brush})}}
const point={id:5,x:80,y:80,zone:0,n:12,travel:false}
function draw(points,{scale=1,minute=0,mode=0,focus=-1,walkable=()=>true,lanes,queue}={}){
 const view={scale,width:400,height:300,depth:1,screen:([x,y])=>[200+(x-80)*scale,150+(y-80)*scale]}
 const motion={sample:()=>({points,occupancy:[minute],size:12,queue}),walkable,lanes}
 drawCrowds(canvas,motion,view,minute,mode,focus)
 return dots
}
const previousWindow=globalThis.window
try{
 globalThis.window={devicePixelRatio:3}
 // One occupied zone, three different local concentrations. An isolated
 // group cannot turn red just because the zone label reports 120%.
 const stack=(x,n,count)=>Array.from({length:count},(_,id)=>({...point,id,x,n}))
 const groups=[point,...stack(128,36,12),...stack(176,36,32)]
 const first=draw(groups,{minute:120})
 assert.equal(first.find(d=>d.x===200).color,'rgb(102,228,214)')
 assert.equal(first.find(d=>d.x===248).color,'rgb(255,206,104)')
 assert.equal(first.find(d=>d.x===296).color,'rgb(255,105,94)')
 assert.ok(glows.length>0)
 assert.deepEqual(draw(groups,{minute:0}),first)
 draw([point])
 assert.equal(glows.length,0)
 // Changing the number of groups without changing local headcount preserves heat.
 const parent=draw(stack(80,240,1))[0],before=glows
 assert.equal(draw(stack(80,12,20))[0].color,parent.color)
 assert.deepEqual(glows,before)
 assert.equal(draw(stack(84-1e-6,32,12))[0].color,draw(stack(84+1e-6,32,12))[0].color)
 const sizes=draw([12,48,192].map((n,i)=>({...point,n,x:40+i*60}))).sort((a,b)=>a.x-b.x)
 assert.equal(sizes.length,3)
 assert.ok(rims>0)
 assert.equal(sizes[1].r,2*sizes[0].r)
 assert.equal(sizes[2].r,2*sizes[1].r)
 // Walkers travelling to/from the selected zone stand out in flow mode.
 const trip={...point,zone:6,moving:true,travel:true,from:0,to:2,vx:50,vy:0}
 draw([trip,{...trip,x:140,from:1},{...point,x:24,moving:true}],{mode:1,focus:0})
 assert.equal(lines.length,2)
 assert.equal(dots.find(d=>d.x===200).color,'#fff')
 assert.equal(dots.filter(d=>d.alpha===1).length,1)
 assert.equal(draw([trip],{mode:1,focus:2})[0].alpha,1)
 assert.ok(draw([trip],{mode:0,focus:2})[0].alpha>draw([trip],{mode:0,focus:1})[0].alpha)
 // Close-up positions remain stable across seeks. A wall half a metre from
 // the anchor prevents even the outermost members crossing to the other side.
 const party=[{...point,n:48}]
 const options={scale:8,walkable:x=>x>=79.5||x<78}
 const detail=draw(party,options)
 assert.equal(detail.length,48)
 assert.ok(new Set(detail.map(d=>d.x)).size>15)
 assert.ok(detail.every(d=>d.x>=196&&Math.hypot(d.x-200,d.y-150)<=2*groupRadius(8)))
 draw([trip])
 assert.deepEqual(draw(party,{...options,minute:110}),detail)
 draw(party,{scale:4})
 assert.ok(dots.length>2&&dots.length<48)
 assert.ok(dots.every(d=>d.alpha>0&&d.alpha<.9))
 draw(groups,{mode:2})
 assert.equal(glows.length+dots.length+lines.length,0)

 // Highlight empty routes at opening, hide closed routes and keep the
 // waiting area separate from pedestrian congestion inside the grounds.
 const alley={id:'a',width:8,points:[[20,80],[80,80],[170,80]],direction:'both'}
 const lanes=[alley,{...alley,id:'b',direction:'closed'}]
 draw([],{lanes})
 assert.equal(strokes.length,2)
 const density=strokes[0]
 assert.equal(density.width,8)
 draw([],{lanes,mode:1})
 assert.ok(strokes[0].alpha>density.alpha)
 draw([],{lanes:[{...alley,direction:'forward'}]})
 const forward=lines.at(-2)[0]
 draw([],{lanes:[{...alley,direction:'reverse'}]})
 assert.ok(lines.at(-2)[0]<forward)
 const queue=stack(80,16,30)
 queue[0].alpha=0
 queue[1].alpha=.25
 draw([],{lanes,queue})
 assert.equal(dots.length,29)
 assert.ok(dots.every(d=>d.color==='#e3f5ff'))
 assert.equal(dots[0].r,dots[1].r)
 assert.equal(dots[0].alpha,dots[1].alpha/4)
 assert.equal(gradients.length+glows.length,0)
 draw(groups,{lanes,queue,mode:2})
 assert.equal(strokes.length+lines.length+dots.length,0)

 // A dense group affects only its own part of the path. Doubling the width
 // cools it. Sampling the same time again must reproduce the same gradients.
 const walkers=stack(44,8,24).map(p=>({...p,moving:true,travel:true,lane:'a'}))
 draw(walkers,{lanes})
 const warm=gradients
 assert.ok(warm[0].some(([,color])=>color==='rgba(255,105,94,1)'))
 assert.ok(dots.every(d=>d.color==='rgb(255,105,94)'))
 assert.ok(warm[1].every(([,color])=>color.endsWith(',0)')))
 draw(walkers,{lanes:[{...alley,width:16}]})
 assert.ok(gradients[0].every(([,color])=>color!=='rgba(255,105,94,1)'))
 assert.ok(dots.every(d=>d.color==='rgb(255,206,104)'))
 draw(groups,{lanes})
 assert.equal(gradients.length,0)
 draw(walkers,{lanes})
 assert.deepEqual(gradients,warm)
 draw(walkers.map(p=>({...p,lane:'b'})),{lanes})
 assert.equal(gradients.length,0)
 // Exercise the same canvas sprite path used by a browser. The mock
 // above reports footprint radii to check zoom and density separately.
 const images=[]
 let sheets=0
 const spritePaint=new Proxy({},{get:(target,key)=>target[key]||(()=>{})})
 ctx.canvas={ownerDocument:{createElement(){
  sheets++
  return {getContext:()=>spritePaint}
 }}}
 ctx.drawImage=(sheet,sx,sy,sw,sh,x,y,w,h)=>images.push({sheet,sx,sy,sw,sh,x,y,w,h})
 draw([point])
 assert.equal(images.length,1)
 assert.equal(dots.length,0)
 assert.ok(images[0].h>images[0].w)
 draw([trip],{minute:0})
 draw([trip],{minute:1/96})
 assert.notEqual(images[1].sx,images[2].sx)
 assert.equal(sheets,1)
 images.length=0
 draw([point],{scale:8})
 assert.equal(images.length,point.n)
 assert.ok(images.every(p=>Number.isFinite(p.x+p.y+p.h)&&p.h>0))
 // At the gate the palette row changes, never the pose, sprite dimensions,
 // group membership or position of a walker at the same zoom.
 for(const scale of [1.5,4,8]){
   images.length=0
   draw([],{scale,queue:[trip]})
   const outside=images.splice(0)
   draw([trip],{scale})
   assert.equal(images.length,outside.length)
   for(let i=0;i<images.length;i++){
     const {sy,...pose}=images[i],{sy:old,...prior}=outside[i]
     assert.notEqual(sy,old)
     assert.deepEqual(pose,prior)
   }
 }
}finally{
 if(previousWindow===undefined)delete globalThis.window
 else globalThis.window=previousWindow
}
console.log('OK: local density, zoom detail, walkable formations, lane heat, direction, gate queue and group weights')
