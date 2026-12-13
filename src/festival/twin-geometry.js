import {person,silhouettes} from './people'
import {railFocus} from './trains.js'
import {railGeometry,paintParkingRoutes} from './rail-map'
import {bounds,center,kind,rank,id,title} from '../geo'
import {anchors} from './plan'
import {pedestrianLayout} from './pedestrians'
import {withLanes} from './lanes'
import {drawLanes} from './draw-lanes'
import {paint as gisColor} from '../layers'

// All 3D geometry, including the crowd and the camera target, shares one
// local metric coordinate system. Positive y points south on the screen.
export function twinGeometry(plan){
  const [[west,south],[east,north]]=bounds(plan.features)
  const lon=(west+east)/2,lat=(north+south)/2,mx=111320*Math.cos(lat*Math.PI/180)
  const project=([x,y])=>[(x-lon)*mx,(lat-y)*111320]
  const landmarks=anchors(plan).map(f=>f&&project(center(f)))
  const shapes=plan.features.map(f=>{
    const polygon=f.geometry.type==='Polygon',type=kind(f)
    const rings=(polygon?f.geometry.coordinates:[f.geometry.coordinates]).map(r=>r.map(project))
    const height=polygon&&rank(f)>9?Math.min(300,f.properties.height_m??3):0
    return {id:id(f),name:title(f),feature:f,type,rings,polygon,height,order:rank(f),base:project(center(f)),surface:f.properties.surface,boundary:f.properties.site_boundary}
  }).sort((a,b)=>a.order-b.order)
  const unproject=([x,y])=>[lon+x/mx,lat-y/111320]
  return {shapes,landmarks,unproject,rail:railGeometry(shapes,landmarks[4]),ground:shapes.filter(s=>!s.height),solids:shapes.filter(s=>s.height),project}
}

export function crowdLayout(plan,geometry,lanes){
  return withLanes(plan,geometry,pedestrianLayout(plan,geometry.project),lanes)
}
export const cameraHome={angle:-.13,zoom:1,dx:0,dy:0,flat:false,all:false}
export function cameraView(geometry,camera,width,height){
  const {angle,zoom,dx,dy,flat,all}=camera
  const co=Math.cos(angle),si=Math.sin(angle)
  const depth=flat?1:.66,rise=flat?0:Math.sqrt(1-depth*depth)
  const rotate=([x,y],z=0)=>[x*co-y*si,(x*si+y*co)*depth-z*rise]
  const focus=geometry.landmarks.filter(Boolean)
  if(geometry.rail)focus.push(geometry.rail.point)
  const parking=camera.parking&&geometry.rail?.parking.length
  const points=parking?[...geometry.rail.parking.flatMap(s=>s.rings[0]),geometry.rail.point,geometry.landmarks[4]].filter(Boolean):
    all||focus.length<2?geometry.shapes.flatMap(s=>s.rings[0]):focus
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const p of points){
    const [x,y]=rotate(p)
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  // A collapsing panel can transiently leave fewer pixels than the normal
  // margins. Preserve a usable scale for both the canvas and the basemap.
  const padX=Math.min(width/4,width<480?39:66)
  const padY=Math.min(height/4,height<420?58:71)
  const base=Math.min((width-2*padX)/Math.max(30,r-l),(height-2*padY)/Math.max(24,b-t))
  const scale=zoom*Math.max(1e-8,base)
  const ox=width/2+dx-(r+l)*scale/2,oy=height/2+dy+9-(b+t)*scale/2
  function screen(point,z=0){
    const [x,y]=rotate(point,z)
    return [ox+x*scale,oy+y*scale]
  }
  function ground([x,y]){
    const u=(x-ox)/scale,v=(y-oy)/(scale*depth)
    return [u*co+v*si,v*co-u*si]
  }
  return {screen,ground,scale,depth,width,height,angle}
}

function path(rings,closed=true){
  const out=new Path2D()
  for(const r of rings){
    r.forEach(([x,y],i)=>i?out.lineTo(x,y):out.moveTo(x,y))
    if(closed)out.closePath()
  }
  return out
}
function stroke(ctx,d,c,w=1){
  ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke(d)
}
function fill(ctx,d,c){
  ctx.fillStyle=c;ctx.fill(d,'evenodd')
}

export function canvasContext(canvas,view){
  const ratio=Math.min(2,window.devicePixelRatio||1)
  const w=Math.round(view.width*ratio),h=Math.round(view.height*ratio)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d')
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,view.width,view.height)
  ctx.lineJoin='round'
  return ctx
}

export function drawSite(canvas,geometry,view,planLanes,gridVisible=true){
  const ctx=canvasContext(canvas,view)
  const {screen,width:w,height:h,scale,depth}=view
  // Grid spacing in metres, adaptive over both the whole site and closer views.
  const grid=10**Math.round(Math.log10(50/scale))
  const step=grid*scale>95?grid/2:grid*scale<30?grid*2:grid
  ctx.save()
  const origin=screen([0,0])
  ctx.translate(...origin);ctx.scale(1,depth);ctx.rotate(view.angle)
  const size=step*scale
  const cx=((w/2-origin[0])*Math.cos(view.angle)+(h/2-origin[1])/depth*Math.sin(view.angle))
  const cy=(-(w/2-origin[0])*Math.sin(view.angle)+(h/2-origin[1])/depth*Math.cos(view.angle))
  const span=Math.hypot(w,h)/depth
  ctx.beginPath()
  for(let x=Math.floor((cx-span)/size)*size;x<=cx+span;x+=size){ctx.moveTo(x,cy-span);ctx.lineTo(x,cy+span)}
  for(let y=Math.floor((cy-span)/size)*size;y<=cy+span;y+=size){ctx.moveTo(cx-span,y);ctx.lineTo(cx+span,y)}
  ctx.strokeStyle='#8c95b521';ctx.lineWidth=.85
  if(gridVisible)ctx.stroke()
  ctx.restore()
  for(const s of geometry.ground){
    const rings=s.rings.map(r=>r.map(p=>screen(p)))
    const d=path(rings,s.polygon)
    if(s.boundary){stroke(ctx,d,'#9b95ad88',1);continue}
    if(s.polygon){
      const paint=gisColor(s.type)
      ctx.globalAlpha=gridVisible?1:.87
      fill(ctx,d,s.surface==='nisip'?'#414542':paint)
      ctx.globalAlpha=1
      // Retain the GIS land-use colors while keeping light crowd marks legible.
      fill(ctx,d,s.type==='walkable'?'#11152860':'#11152836')
      stroke(ctx,d,s.type==='venue'?'#8f88ac':'#898ab149',.9)
      if(['parking','camping','railway'].includes(s.type)){
        ctx.save();ctx.clip(d,'evenodd')
        ctx.beginPath()
        for(let x=-h;x<w;x+=Math.max(4,scale*7)){ctx.moveTo(x,0);ctx.lineTo(x+h*.45,h)}
        ctx.strokeStyle='#afa8cd29';ctx.lineWidth=1.5;ctx.stroke()
        ctx.restore()
      }
    }else{
      const gate=s.type==='exit'
      stroke(ctx,d,gate?'#62f0dc42':'#676782',gate?10:4)
      stroke(ctx,d,gate?'#81ffea':'#a3a2b7',gate?3:1.5)
    }
  }
  // Paint every GIS footway last so an overlapping plaza cannot hide it.
  // Routing centrelines and pressure are drawn separately in drawLanes.
  for(const s of geometry.ground){
    if(s.surface!=='alee'&&s.type!=='path')continue
    const d=path(s.rings.map(r=>r.map(p=>screen(p))),s.polygon)
    if(s.polygon)fill(ctx,d,'#487778')
    stroke(ctx,d,'#95c9c6ad',s.polygon?1.05:Math.max(3,scale*2))
  }
  if(planLanes)drawLanes(ctx,view,planLanes,[],1,new Map())
  paintParkingRoutes(ctx,geometry.rail,view)
  // Draw ground shadows before the spectators, then the extruded roofs and walls.
  ctx.save();ctx.translate(scale*2,scale*3)
  for(const s of geometry.solids)fill(ctx,path(s.rings.map(r=>r.map(p=>screen(p)))),'#0d0c1a8c')
  ctx.restore()
}
export function drawBuildings(canvas,geometry,view){
  const ctx=canvasContext(canvas,view),{screen}=view
  const sorted=geometry.solids.map(s=>({s,y:screen(s.base)[1]})).sort((a,b)=>a.y-b.y)
  for(const {s} of sorted){
    const roof=s.rings.map(r=>r.map(p=>screen(p,s.height)))
    const stage=s.type==='stage',top=path(roof)
    if(view.depth<1)for(let k=0;k<roof.length;k++){
      const r=roof[k]
      for(let i=1;i<r.length;i++){
        const a=r[i-1],b=r[i],u=screen(s.rings[k][i-1]),v=screen(s.rings[k][i])
        const face=path([[a,b,v,u]])
        const side=Math.abs(a[0]-b[0])<Math.abs(a[1]-b[1])
        fill(ctx,face,stage?(side?'#a75072':'#71334c'):side?'#686676':'#4c4a59')
        stroke(ctx,face,'#17182a55',.55)
      }
    }
    fill(ctx,top,gisColor(s.type))
    if(stage){
      ctx.save()
      ctx.shadowColor='#14212b';ctx.shadowBlur=4
      stroke(ctx,top,'#ffb8e4',2)
      ctx.restore()
      ctx.save();ctx.clip(top,'evenodd')
      const ring=roof[0]
      ctx.strokeStyle='#813b7a4d';ctx.lineWidth=1.8
      const x=ring.map(p=>p[0]),y=ring.map(p=>p[1])
      const left=Math.min(...x),right=Math.max(...x),bottom=Math.max(...y),up=Math.min(...y)
      ctx.beginPath()
      for(let a=Math.max(0,left);a<Math.min(view.width,right);a+=4){
        ctx.moveTo(a,up);ctx.lineTo(a,bottom)
      }
      ctx.stroke();ctx.restore()
    }
    stroke(ctx,top,stage?'#ffe5f6':'#c3c4db96',stage?1.2:.68)
  }
}

export const densityColors=['#66e4d6','#ffce68','#ff695e']
export const zoneColor=v=>densityColors[v>=100?2:v>=80?1:0]

function ramp(value,from,to){
  const t=Math.max(0,Math.min(1,(value-from)/(to-from)))
  return t*t*(3-2*t)
}
// Interpolate the palette once. Local concentration is independent of the
// capacity percentages on zone labels. A clear path stays neutral in transit.
const steps=28
function shades(a,b){
  const rgb=color=>color.slice(1).match(/../g).map(c=>parseInt(c,16))
  const low=rgb(a),high=rgb(b)
  return Array.from({length:steps},(_,i)=>
    'rgb('+low.map((v,k)=>Math.round(v+(high[k]-v)*i/(steps-1))).join(',')+')')
}
const [teal,gold,red]=densityColors
const colors=[...shades(teal,gold),...shades('#8cebd9',gold),...shades(gold,red),'#fff']
const warm=v=>ramp(v,.8,2.4),hot=v=>ramp(v,2.4,5.6)
function shade(v,travel){
  if(v>=2.4)return 2*steps+Math.round(hot(v)*(steps-1))
  return (travel?steps:0)+Math.round(warm(v)*(steps-1))
}
// Convert the corridor's free, amber and red stops to the same positions
// on the point palette. A busy audience nearby can still raise the colour.
function laneShade(level){
  if(!level)return 0
  return level<1 ? .8+1.6*level : 2.4+3.2*(level-1)
}

// Two soft brushes shared by all heat cells, independent of the camera zoom.
const crowdBuffers=new WeakMap()
function crowdBuffer(canvas){
  if(crowdBuffers.has(canvas))return crowdBuffers.get(canvas)
  const brushes=densityColors.slice(1).map(color=>{
    const brush=canvas.ownerDocument.createElement('canvas')
    brush.width=brush.height=96
    const ctx=brush.getContext('2d')
    const g=ctx.createRadialGradient(48,48,0,48,48,48)
    g.addColorStop(0,color)
    g.addColorStop(.52,color+'6b')
    g.addColorStop(1,color+'00')
    ctx.fillStyle=g
    ctx.fillRect(0,0,96,96)
    return brush
  })
  const buffer={brushes,batches:[],cells:new Map(),tails:[],queue:[],members:[],traffic:new Map()}
  crowdBuffers.set(canvas,buffer)
  return buffer
}

// Spread each headcount across the same 8 m world grid at any zoom. The
// quadratic B-spline weights on each axis sum to 1. Sampling with the same
// kernel gives a continuous density even as groups pass between cells.
const spacing=8,area=spacing*spacing
function density(cells,x,y,amount=0,relevant=false){
  const u=x/spacing,v=y/spacing,i=Math.round(u),j=Math.round(v)
  const dx=u-i,dy=v-j
  let sum=0
  for(let a=-1;a<=1;a++){
    const wx=a ? .5*(.5+a*dx)**2 : .75-dx*dx
    for(let b=-1;b<=1;b++){
      const weight=wx*(b ? .5*(.5+b*dy)**2 : .75-dy*dy)
      const key=(i+a)*1048576+j+b
      let cell=cells.get(key)
      if(!amount){
        sum+=weight*cell.total
      }else{
        if(!cell){
          cell={x:(i+a)*spacing,y:(j+b)*spacing,total:0,selected:0}
          cells.set(key,cell)
        }
        cell.total+=amount*weight
        if(relevant)cell.selected+=amount*weight
      }
    }
  }
  return sum/area
}

function drawHeat(ctx,buffer,view,basis,mode){
  const {cells,brushes}=buffer
  const {ox,oy,xx,xy,yx,yy}=basis
  const rx=spacing*view.scale*1.7,ry=rx*view.depth
  for(const {x,y,total,selected} of cells.values()){
    const v=total/area
    if(v<=.8)continue
    const sx=ox+x*xx+y*yx,sy=oy+x*xy+y*yy
    if(sx< -rx||sy< -ry||sx>view.width+rx||sy>view.height+ry)continue
    const strength=(mode===1 ? .085 : .27)*warm(v)*(.16+.84*selected/total)
    const t=hot(v)
    if(t<1){
      ctx.globalAlpha=strength*(1-t)
      ctx.drawImage(brushes[0],sx-rx,sy-ry,2*rx,2*ry)
    }
    if(t>0){
      ctx.globalAlpha=strength*t
      ctx.drawImage(brushes[1],sx-rx,sy-ry,2*rx,2*ry)
    }
  }
}

const detailAt=scale=>ramp(scale,2.2,4.6)
const overview=scale=>Math.max(1.18,Math.min(2.75,1.7*Math.cbrt(scale)))
const spread=.53
// Use the same footprint for picking a cluster and for viewport culling.
export function groupRadius(scale){
  const r=overview(scale)
  return r+detailAt(scale)*(spread*Math.sqrt(12)*scale-r)
}

// A repeatable, slightly irregular disc of neighbours. Rotation and aspect
// ratio depend on the group, never on the clock or its current screen position.
const offsets=[[0,0,0]]
function individuals(list,p,n,v,basis,sx,sy,scale,walkable,transit=false){
  const {xx,xy,yx,yy}=basis
  const angle=(p.id||0)*2.39996323
  const co=Math.cos(angle),si=Math.sin(angle),aspect=.79+.16*Math.cos(angle*1.7)
  const count=Math.max(1,Math.round(n))
  // Reveal members in a fixed order as there is room to distinguish them.
  // The full party is visible at 8 px/m. This affects drawing only, never
  // headcounts, picking, routes or the light cast by nearby groups.
  const fraction=count<=5 ? 1 : .48+.52*ramp(scale,3,7)
  const radius=transit ? .21 : Math.min(.17,.28/Math.sqrt(v))
  const dot=Math.max(transit?1.35:.7,Math.min(2.35,scale*radius))*(1.15-.15*fraction)
  for(let k=0;k<count;k++){
    if(k===offsets.length){
      const theta=k*2.39996323+.26*Math.sin(k*43)
      const r=spread*Math.sqrt(k)*(.91+.09*Math.cos(k*11))
      offsets.push([Math.cos(theta)*r,Math.sin(theta)*r,(k*.71337%1)*.86])
    }
    const reveal=ramp(fraction-offsets[k][2],0,.14)
    if(!reveal)continue
    const a=offsets[k][0]*(transit?1.18:1),b=offsets[k][1]*aspect*(transit?.8:1)
    let x=a*co-b*si,y=a*si+b*co
    if(!transit&&p.space<10&&k){
      const limit=Math.max(0,p.space-.25)/Math.hypot(x,y)
      if(limit<1){x*=limit;y*=limit}
    }
    // Keep members on the same side of walls. Contract any blocked offset
    // towards the group's own known walking position, never onto a roof.
    if(k){
      for(let j=1,parts=Math.ceil(Math.max(Math.abs(x),Math.abs(y))/.8);j<=parts;j++){
        if(!walkable(p.x+x*j/parts,p.y+y*j/parts)){
          x*=(j-1)/parts
          y*=(j-1)/parts
          break
        }
      }
    }
    person(list,sx+x*xx+y*yx,sy+x*xy+y*yy,dot*Math.sqrt(reveal),p.id+k,transit&&!p.waiting?(p.vx*xx+p.vy*yx||1):0)
  }
}

function figures(ctx,list,alpha,rim,minute,scale){
  if(ctx.canvas?.ownerDocument)return silhouettes(ctx,list,alpha,minute,scale)
  if(!alpha||!list.length)return
  ctx.globalAlpha=alpha
  // Bound path complexity when many spectators overlap near a stage.
  for(let start=0;start<list.length;start+=3*96){
    const end=Math.min(start+3*96,list.length)
    ctx.beginPath()
    for(let k=start;k<end;k+=3){
      if(list.opacity)ctx.globalAlpha=alpha*list.opacity[k/3]
      const x=list[k],y=list[k+1],r=list[k+2]
      ctx.moveTo(x+r,y)
      ctx.arc(x,y,r,0,Math.PI*2)
    }
    ctx.fill()
    if(rim)ctx.stroke()
  }
}

function drawTails(ctx,tails){
  if(!tails.length)return
  ctx.beginPath()
  for(let k=0;k<tails.length;k+=4){
    const x=tails[k],y=tails[k+1],dx=tails[k+2],dy=tails[k+3]
    const speed=Math.hypot(dx,dy)
    const t=Math.min(.13,20/speed),w=Math.min(.12,1.6/speed)
    ctx.moveTo(x-dx*t,y-dy*t)
    ctx.lineTo(x-dy*w,y+dx*w)
    ctx.lineTo(x+dy*w,y-dx*w)
  }
  ctx.globalAlpha=.5
  ctx.fillStyle='#9cf8ed'
  ctx.fill()
}

function selected(p,focus,place){
  if(place)return (p.travel?p.nextPlaceId:p.placeId)===place
  if(focus===5&&p.lane)return p.lane==='central'
  return !(focus>=0)||p.zone===focus||p.travel&&(p.from===focus||p.to===focus)
}

// The waiting line has not crossed the gate. Render it independently so a
// dense queue can never discolour the inside of the site or the first alley.
function movingSize(n,scale){
  return Math.max(1.24,Math.min(2.85,overview(scale)*Math.sqrt(n/12)))
}
const outsideWalk=()=>true
function drawQueue(ctx,buffer,queue,view,basis,walkable,detail,focus,minute){
  if(!queue?.length)return
  const small=buffer.queue,members=buffer.members
  small.length=members.length=0
  small.opacity??=[]
  members.opacity??=[]
  for(const p of queue){
    const fade=p.alpha??1
    if(!fade)continue
    const [x,y]=view.screen([p.x,p.y])
    if(x< -40||y< -40||x>view.width+40||y>view.height+40)continue
    const n=p.n||1
    if(detail<1){
      small.opacity[small.length/3]=fade
      person(small,x,y,movingSize(n,view.scale),p.id,p.waiting?0:(p.vx*basis.xx+p.vy*basis.yx||1))
    }
    if(detail){
      const start=members.length
      individuals(members,p,n,1,basis,x,y,view.scale,p.road?outsideWalk:walkable,true)
      for(let k=start;k<members.length;k+=3)members.opacity[k/3]=fade
    }
  }
  const strength=focus>=0&&focus!==4&&focus!==railFocus ? .33 : .9
  ctx.fillStyle='#e3f5ff'
  ctx.strokeStyle='#35154d'
  ctx.lineWidth=.6
  figures(ctx,small,strength*(1-detail),true,minute,4.6)
  ctx.lineWidth=.38
  figures(ctx,members,strength*detail,true,minute,view.scale>=8?6.4:5.2)
}

export function drawCrowds(canvas,motion,view,minute,mode,focus,place,outside=[]){
  const ctx=canvasContext(canvas,view)
  if(mode===2||!motion)return
  const sample=motion.sample(minute)
  if(!sample)return
  const {points,size,queue}=sample
  if(!points.length&&!queue?.length&&!motion.lanes?.length)return
  const {screen,scale,width,height}=view
  const buffer=crowdBuffer(canvas),{cells,batches,tails,traffic}=buffer
  drawLanes(ctx,view,motion.lanes,points,mode,traffic)
  cells.clear()
  tails.length=0
  for(const batch of batches)if(batch)batch.small.length=batch.large.length=batch.people.length=0
  for(const p of points){
    const n=p.n??size
    if(n>0)density(cells,p.x,p.y,n,selected(p,focus,place))
  }
  const [ox,oy]=screen([0,0]),[ux,uy]=screen([1,0]),[vx,vy]=screen([0,1])
  const basis={ox,oy,xx:ux-ox,xy:uy-oy,yx:vx-ox,yy:vy-oy}
  const {xx,xy,yx,yy}=basis
  drawHeat(ctx,buffer,view,basis,mode)
  const detail=motion.walkable?detailAt(scale):0
  const base=overview(scale),extent=Math.max(base,detail?spread*Math.sqrt(12)*scale:0)
  for(const p of points){
    const {x,y,n=size,travel=p.moving,vx=0,vy=0}=p
    if(!(n>0))continue
    const sx=ox+x*xx+y*yx,sy=oy+x*xy+y*yy
    const ratio=Math.sqrt(n/12),margin=extent*ratio+3
    if(sx< -margin||sy< -margin||sx>width+margin||sy>height+margin)continue
    const v=Math.max(density(cells,x,y),travel?laneShade(traffic.get(p)):0)
    const relevant=selected(p,focus,place)
    const crossing=mode===1&&travel&&relevant
    const tone=crossing?colors.length-1:shade(v,travel)
    const layer=!relevant?0:mode===1&&!travel?1:2
    const key=layer*colors.length+tone
    const batch=batches[key]??(batches[key]={small:[],large:[],people:[]})
    if(detail<1){
      const r=ctx.canvas?.ownerDocument?Math.min(2.85,base*ratio):base*ratio
      const groups=travel||v<.8&&n>=40?batch.large:batch.small
      person(groups,sx,sy,travel?movingSize(n,scale):Math.max(.92,r*(1-.53*ramp(v-n*.32/area,.7,2.1))),p.id,travel?(vx*xx+vy*yx||1):0)
    }
    if(detail)individuals(batch.people,p,n,v,basis,sx,sy,scale,motion.walkable,travel)
    if(crossing&&(vx||vy))tails.push(sx,sy,vx*xx+vy*yx,vx*xy+vy*yy)
  }
  const beforeGate=queue?.slice()??[]
  for(const p of outside)if(p.id!=null){
    beforeGate.push({id:p.id,n:p.unit,x:p.pos[0],y:p.pos[1],vx:1,vy:0,waiting:p.waiting,alpha:p.fade,road:true})
  }
  drawQueue(ctx,buffer,beforeGate,view,basis,motion.walkable,detail,focus,minute)
  drawTails(ctx,tails)
  for(let key=0;key<batches.length;key++){
    const batch=batches[key]
    if(!batch)continue
    const layer=Math.floor(key/colors.length)
    const alpha=layer===0 ? (mode===1 ? .1 : .2) : layer===1 ? .24 : mode===1 ? 1 : .9
    ctx.fillStyle=colors[key%colors.length]
    ctx.strokeStyle='#14182d5c'
    ctx.lineWidth=.7
    figures(ctx,batch.small,alpha*(1-detail),false,minute,3.8)
    figures(ctx,batch.large,alpha*(1-detail),true,minute,4.6)
    ctx.lineWidth=.38
    const tone=key%colors.length
    figures(ctx,batch.people,alpha*detail,scale>=8||tone>=steps&&tone<2*steps||tone===colors.length-1,minute,scale>=8?6.4:5.2)
  }
  ctx.globalAlpha=1
}
