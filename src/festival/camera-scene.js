import {bounds,center,id,kind,names,points,rank} from '../geo'
import {anchors} from './plan'
import {sectors} from './monitoring'
import {overviewName} from './camera-profile'
import {lens} from './camera-lens'
export {cameraProjection} from './camera-lens'

const round=n=>Math.round(n*10)/10
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const label=s=>typeof s==='string'?s.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,48):''

// Keep the most significant bends of long GIS rings, including their end points.
function simplify(line,limit=28){
  if(line.length<=limit)return line
  const kept=[0,line.length-1]
  while(kept.length<limit){
    let best=.04,index,at
    for(let i=1;i<kept.length;i++){
      const start=kept[i-1],end=kept[i]
      const [x,y]=line[start],dx=line[end][0]-x,dy=line[end][1]-y
      for(let j=start+1;j<end;j++){
        const a=line[j][0]-x,b=line[j][1]-y,t=clamp((a*dx+b*dy)/(dx*dx+dy*dy||1),0,1)
        const d=(a-t*dx)**2+(b-t*dy)**2
        if(d>best){best=d;index=j;at=i}
      }
    }
    if(index==null)break
    kept.splice(at,0,index)
  }
  return kept.map(i=>line[i])
}

function inside(ring,x,y){
  let result=false
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)result=!result
  }
  return result
}

// Plans have no physical camera calibration. Choose a stable virtual mount on
// the audience side of the longest edge, avoiding surrounding buildings.
function pose(target,neighbors,source){
  const line=target.footprint||target.path
  let width=0,u=1,v=0
  for(let i=1;i<line.length;i++){
    const dx=line[i][0]-line[i-1][0],dy=line[i][1]-line[i-1][1],len=Math.hypot(dx,dy)
    if(len>width){width=len;u=dx/len;v=dy/len}
  }
  const along=['path','walkable','zone'].includes(target.kind)
  let x=along?u:-v,y=along?v:u
  const range=clamp(width*1.35+9,22,105)
  function score(sign){
    let result=0
    for(const n of neighbors){
      if(!n.footprint)continue
      for(const scale of [.35,.58,.82,1]){
        const d=range*scale*sign
        if(inside(n.footprint,x*d,y*d)&&!n.holes?.some(r=>inside(r,x*d,y*d))){
          result+=n.kind==='venue'?3:n.kind==='walkable'?2:n.height_m>0?-6:.25
        }
      }
    }
    return result
  }
  if(score(-1)>score(1)){x=-x;y=-y}
  const count=sectors[source.zone],sector=source.sector??0
  const columns=Math.min(4,count)
  const lateral=count===1?0:(sector%columns/(columns-1)-.5)*.84
  const distance=range*(.86+.12*Math.floor(sector/columns))
  const height=clamp(range*.18,7,14)
  // A wide lateral offset can put a pole inside a tower or behind a kiosk.
  // Pull the mount toward the central axis when its line of sight is blocked.
  const positions=[1,.72,.44,.2].map(factor=>[
    distance*x-range*lateral*y*factor,distance*y+range*lateral*x*factor,height
  ])
  const position=positions.find(([e,n])=>!neighbors.some(item=>{
    if(!item.height_m||item.kind==='venue'||!item.footprint)return false
    for(let i=3;i<=20;i++){
      const t=i/20
      if(item.height_m<height*t)break
      if(inside(item.footprint,e*t,n*t))return true
    }
    return false
  }))||positions.at(-1)
  const lookAt=[distance*x*.27,distance*y*.27,0]
  return {mount:'pole',position:position.map(round),lookAt:lookAt.map(round),horizontalFov:78,aspect:'16:9'}
}

function metres([lon,lat]){
  const east=111320*Math.cos(lat*Math.PI/180)
  return ([a,b])=>[round((a-lon)*east),round((b-lat)*111320)]
}
function shape(f,local,full=false){
  const p=f.properties,polygon=f.geometry.type==='Polygon'
  // A venue is an area that may contain smaller objects, not a solid roof.
  const obj={kind:kind(f),height_m:polygon&&rank(f)>9?Math.min(300,p.height_m??3):0}
  if(p.site_boundary)obj.siteBoundary=true
  if(label(p.name))obj.name=label(p.name)
  if(label(p.surface))obj.surface=label(p.surface)
  if(Number.isFinite(p.width_m))obj.width_m=round(p.width_m)
  if(p.estimated_footprint)obj.estimatedFootprint=true
  const line=points(f).map(local)
  obj[polygon?'footprint':'path']=full?line:simplify(line)
  if(polygon&&f.geometry.coordinates.length>1){
    const holes=f.geometry.coordinates.slice(1)
    obj.holes=full?holes.map(h=>h.map(local)):holes.slice(0,4).map(h=>simplify(h.map(local),12))
  }
  return obj
}

function overviewCoordinates([[west,south],[east,north]]){
  return metres([(west+east)/2,(south+north)/2])
}
export const overviewPoint=(plan,feature)=>overviewCoordinates(bounds(plan.features))(center(feature))
export const overviewAt=(plan,point)=>overviewCoordinates(bounds(plan.features))(point)

// Fit the whole bounding box, including roofs, to a 16:9 virtual lens. Look
// across the shorter dimension and aim slightly nearer to centre the trapezoid.
function overviewPose(halfWidth,halfHeight,roof){
  const wide=halfWidth>=halfHeight
  const across=Math.max(halfWidth,halfHeight),along=Math.min(halfWidth,halfHeight)
  const horizontalFov=98,pitch=70*Math.PI/180
  const co=Math.cos(pitch),si=Math.sin(pitch)
  const tx=Math.tan(horizontalFov*Math.PI/360)*.94,ty=tx*9/16
  const shift=along*ty*co/si
  const near=along-shift,far=along+shift
  // Project the near edge in width, the near base and the far roof in height.
  const distance=Math.max(90,across/tx+near*co+roof*si,
    near*(si/ty+co),far*(si/ty-co)+roof*(co/ty+si))
  const point=(d,z)=>wide?[0,-round(d),round(z)]:[round(d),0,round(z)]
  return {mount:'drone',position:point(shift+distance*co,distance*si),lookAt:point(shift,0),horizontalFov,aspect:'16:9'}
}

// Keep every vertex for the local guide. The API receives a simplified copy
// capped under its 64 KiB limit, prioritising landmarks on very large imports.
const guideGeometry=new WeakMap()
export const overviewShapes=scene=>guideGeometry.get(scene)??scene.nearby
function overviewScene(plan,site){
  if(!plan.features.length)throw Error('Planul GIS nu conține elemente.')
  const extent=bounds(plan.features),local=overviewCoordinates(extent)
  const [east,north]=local(extent[1])
  const x=Math.max(1,east),y=Math.max(1,north)
  const target={kind:'festival',name:overviewName,height_m:0,footprint:[[-x,-y],[x,-y],[x,y],[-x,y],[-x,-y]]}
  const features=plan.features.slice().sort((a,b)=>Number(!!b.properties.site_boundary)-Number(!!a.properties.site_boundary)||rank(a)-rank(b))
  const all=features.map(f=>shape(f,local,true))
  const camera=overviewPose(x,y,all.reduce((h,f)=>Math.max(h,f.height_m),0))
  const nearby=[],encoder=new TextEncoder()
  const scene={site:{...site,overview:true},units:'metres, [east,north,up] from plan centre',camera,target,nearby}
  const quantize=Math.max(x,y)>500?Math.round:round
  function compact(line,n,precision=quantize){
    const reduced=simplify(line,n)
    // Keep tiny closed rings valid even when every bend is below tolerance.
    if(reduced.length<4&&line.length>n&&line[0][0]===line.at(-1)[0]&&line[0][1]===line.at(-1)[1])
      return [line[0],line[Math.floor(line.length/3)],line[Math.floor(line.length*2/3)],line.at(-1)]
    return reduced.map(([a,b])=>[precision(a),precision(b)])
  }
  const priority=f=>f.kind==='stage'?-1:['venue','exit','medical','camping','parking','bus_stop'].includes(f.kind)?0:f.kind==='obstacle'?2:1
  let budget=64*1024-encoder.encode(JSON.stringify(scene)).length
  for(const item of all.slice().sort((a,b)=>priority(a)-priority(b))){
    const obj={...item}
    if(item.kind==='obstacle')delete obj.name
    // Keep the stage corners at the precision of the rendered GIS guide.
    if(item.footprint)obj.footprint=compact(item.footprint,36,item.kind==='stage'?round:quantize)
    else obj.path=compact(item.path,36)
    if(item.holes)obj.holes=item.holes.slice(0,4).map(h=>compact(h,12))
    const size=encoder.encode(JSON.stringify(obj)).length+1
    if(size>budget)continue
    nearby.push(obj)
    budget-=size
    if(budget<64)break
  }
  guideGeometry.set(scene,all)
  return scene
}

export function cameraScene(plan,source){
  const nibiru=/\bnibiru\b|beach,?\s+please/i.test(plan.name||'')||
    plan.features.some(f=>['nib-350','nib-195','nib-189'].includes(id(f)))
  const site={plan:label(plan.name),nibiru,mainStage:false}
  if(source.drone)return overviewScene(plan,site)
  const anchor=anchors(plan)[source.zone]
  if(!anchor)throw Error('Zona camerei lipsește din planul GIS salvat.')
  const local=metres(center(anchor))
  const target=shape(anchor,local)
  target.name||=id(anchor)==='surf-065'?'Aleea centrală':names[target.kind]
  const candidates=[]
  for(const f of plan.features){
    if(f===anchor||f.properties.site_boundary)continue
    const [[a,b],[c,d]]=bounds([f]).map(local)
    const distance=Math.hypot(Math.max(a,-c,0),Math.max(b,-d,0))
    if(distance<=160)candidates.push({f,distance})
  }
  candidates.sort((a,b)=>a.distance-b.distance)
  const nearby=[],encoder=new TextEncoder()
  let budget=9300
  for(const {f} of candidates.slice(0,60)){
    const item=shape(f,local),size=encoder.encode(JSON.stringify(item)).length+1
    if(size>budget)continue
    nearby.push(item)
    budget-=size
    if(nearby.length===28||budget<100)break
  }
  site.mainStage=id(anchor)==='nib-350'
  return {site,units:'metres, [east,north,up] from target centre',camera:pose(target,nearby,source),target,nearby}
}

// Clip against the near plane before projection so a path behind the mount
// cannot fold across the centre of the frame.
function clip(vertices,closed){
  const result=[]
  let prev=closed?vertices.at(-1):null
  for(const p of vertices){
    if(prev&&(p[2]>=.5)!==(prev[2]>=.5)){
      const t=(.5-prev[2])/(p[2]-prev[2])
      result.push(prev.map((n,i)=>n+t*(p[i]-n)))
    }
    if(p[2]>=.5)result.push(p)
    prev=p
  }
  return result
}

// Scene and optional incident layer share a lens and the same occlusion order.
export function cameraCanvas(scene,paintGround,width=1024){
  const {camera,target,nearby}=scene
  const canvas=document.createElement('canvas')
  const w=canvas.width=width,h=canvas.height=width*9/16,ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Nu am putut desena perspectiva GIS.')
  const {view,project,horizon}=lens(camera,w,h)
  function trace(vertices,closed=true){
    const visible=clip(vertices,closed)
    visible.forEach((v,i)=>{
      const [px,py]=project(v)
      if(i)ctx.lineTo(px,py)
      else ctx.moveTo(px,py)
    })
    if(closed&&visible.length)ctx.closePath()
  }
  ctx.fillStyle='#8493a3'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#888882'
  ctx.fillRect(0,horizon,w,h)
  const faces=[],paths=[]
  const surfaceColors=new Map([['nisip','#c1ad88'],['iarbă','#72805c'],['beton','#969693'],
    ['alee','#a7a5a0'],['piațetă','#a09e97'],['terasă','#a79c8f']])
  // The overview's rectangular target describes framing only. Drawing it
  // would paint over the entire site, including paths and ground materials.
  const objects=scene.site?.overview?overviewShapes(scene):[...nearby,target]
  for(const item of objects){
    if(item.siteBoundary)continue
    const {kind:k,height_m:height,footprint,path,holes=[]}=item
    if(path){paths.push(item);continue}
    if(!height||k==='venue'){
      ctx.fillStyle=surfaceColors.get(item.surface)||(k==='walkable_slow'?'#72805c':'#969693')
      ctx.beginPath()
      for(const ring of [footprint,...holes])trace(ring.map(p=>view(p,0)))
      ctx.fill('evenodd')
      continue
    }
    const palette=k==='stage'?['#68829e','#415976','#334762']:
      ['bar','food','exit'].includes(k)?['#b89463','#88623c','#71523b']:['#b2b4b1','#858a89','#63686a']
    const roof=[]
    for(const ring of [footprint,...holes]){
      const top=ring.map(p=>view(p,height)),base=ring.map(p=>view(p,0))
      roof.push(top)
      for(let i=1;i<ring.length;i++){
        const [p,q]=[top[i-1],top[i]]
        const side=Math.abs(ring[i-1][0]-ring[i][0])>Math.abs(ring[i-1][1]-ring[i][1])
        faces.push({depth:(p[2]+q[2]+base[i-1][2]+base[i][2])/4,color:palette[side?1:2],rings:[[p,q,base[i],base[i-1]]]})
      }
    }
    faces.push({depth:roof[0].reduce((d,p)=>Math.min(d,p[2]),Infinity),color:palette[0],rings:roof})
  }
  for(const {path,kind:k} of paths){
    ctx.strokeStyle=k==='exit'?'#dcaa63':'#b3b4ad'
    ctx.lineWidth=k==='exit'?5:2
    ctx.beginPath()
    for(let i=1;i<path.length;i++)trace([view(path[i-1],0),view(path[i],0)],false)
    ctx.stroke()
  }
  paintGround?.(ctx)
  for(const face of faces.sort((a,b)=>b.depth-a.depth)){
    ctx.fillStyle=face.color
    ctx.beginPath()
    for(const ring of face.rings)trace(ring)
    ctx.fill('evenodd')
  }
  return canvas
}

export function cameraReference(scene){
  return cameraCanvas(scene).toDataURL('image/png')
}
