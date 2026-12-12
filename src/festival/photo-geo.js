import {bounds,center,kind} from '../geo'
import {cameraProjection,overviewShapes} from './camera-scene'
import {lens} from './camera-lens'
import {anchors} from './plan'

// Coordinates here refer to the full 16:9 image, before any UI scaling.
const W=1024,H=576
const pedestrian=new Set(['walkable','walkable_slow','venue','zone','path'])

// Invert the exact virtual lens used to make the guide. Rotate a camera ray
// back to east/north/down using the transpose of its orthonormal basis, then
// intersect it with the plan's ground plane. Sky pixels have no ground fix.
function groundRay(camera,[lon,lat]){
 const {view,project}=lens(camera,W,H)
 const [x,y,z]=camera.position,fx=project([1,0,1])[0]-W/2
 const east=view([x+1,y],z),north=view([x,y+1],z),down=view([x,y],z-1)
 const metresE=111320*Math.cos(lat*Math.PI/180)
 return (u,v)=>{
  const dot=axis=>axis[0]*(u-W/2)/fx+axis[1]*(v-H/2)/fx+axis[2]
  const slope=dot(down)
  if(slope<=0)return null
  const depth=z/slope
  return [lon+(x+depth*dot(east))/metresE,lat+(y+depth*dot(north))/111320]
 }
}

// Even-odd scan conversion keeps holes empty, independent of ring winding.
// Each polygon updates its own pixels, so overlapping public surfaces merge.
function paint(mask,rings,value){
 const rows=new Map()
 for(const line of rings)for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i]
  const first=Math.max(0,Math.ceil(Math.min(b,d)-.5)),end=Math.min(H,Math.max(b,d)-.5)
  for(let y=first;y<end;y++){
   if(!rows.has(y))rows.set(y,[])
   const x=a+(y+.5-b)*(c-a)/(d-b)
   rows.get(y).push(Math.min(W,Math.max(0,Math.ceil(x-.5))))
  }
 }
 for(const [y,xs] of rows){
  xs.sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i+=2)mask.fill(value,y*W+xs[i-1],y*W+xs[i])
 }
}

function visibleGround(scene){
 const project=cameraProjection(scene.camera,W,H),mask=new Uint8Array(W*H)
 const items=overviewShapes(scene).filter(s=>!s.siteBoundary&&s.footprint)
 // Trace ground first. Subtract roofs, walls and non-pedestrian areas last,
 // even when a grass or venue polygon extends underneath a building or lot.
 for(const visible of [true,false])for(const item of items){
  if((pedestrian.has(item.kind)&&!item.height_m)!==visible)continue
  const rings=[item.footprint,...(item.holes||[])]
  const base=rings.map(r=>r.map(p=>project(p)))
  paint(mask,base,visible?1:0)
  if(!item.height_m)continue
  const top=rings.map(r=>r.map(p=>project(p,item.height_m)))
  paint(mask,top,0)
  for(let k=0;k<rings.length;k++)for(let i=1;i<rings[k].length;i++){
   const a=base[k],b=top[k]
   paint(mask,[[a[i-1],a[i],b[i],b[i-1],a[i-1]]],0)
  }
 }
 return mask
}

function droneCells(scene,plan){
 const [[w,s],[e,n]]=bounds(plan.features),origin=[(w+e)/2,(s+n)/2]
 const toGeo=groundRay(scene.camera,origin)
 const targets=anchors(plan).map(f=>f&&!f.properties.site_boundary?center(f):null)
 const metresE=111320*Math.cos(origin[1]*Math.PI/180)
 function nearest([lon,lat]){
  let zone=null,distance=120
  targets.forEach((p,i)=>{
   if(!p)return
   const d=Math.hypot((p[0]-lon)*metresE,(p[1]-lat)*111320)
   if(d<distance){distance=d;zone=i}
  })
  return zone
 }
 const mask=visibleGround(scene),area=mask.reduce((sum,v)=>sum+v,0)
 // At least half the cell must be usable. The area budget therefore bounds
 // the number of labels at 160, without cropping the plan to its first rows.
 const side=Math.max(16,Math.ceil(Math.sqrt(area/80))),cells=[]
 for(let y=Math.floor(H%side/2);y+side<=H;y+=side){
  for(let x=Math.floor(W%side/2);x+side<=W;x+=side){
   let count=0,best=Infinity,sample
   for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const index=(y+j)*W+x+i
    if(!mask[index])continue
    count++
    const d=(i+.5-side/2)**2+(j+.5-side/2)**2
    if(d>=best||!mask[index-1]||!mask[index+1]||!mask[index-W]||!mask[index+W])continue
    best=d
    sample=[x+i+.5,y+j+.5]
   }
   if(!sample||count<side*side/2)continue
   const point=toGeo(...sample)
   if(point)cells.push({id:cells.length+1,box:[x/W,y/H,(x+side)/W,(y+side)/H],
    pixel:[sample[0]/W,sample[1]/H],point,zone:nearest(point)})
  }
 }
 return cells
}

function contains({geometry,box},[x,y]){
 const [[w,s],[e,n]]=box
 if(x<w||x>e||y<s||y>n)return false
 let inside=false
 for(const ring of geometry.coordinates)for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[c,d]=ring[i]
  if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))inside=!inside
 }
 return inside
}

function fixedCell(scene,source,plan){
 const target=anchors(plan)[source.zone]
 if(!target)return []
 const toGeo=groundRay(scene.camera,center(target))
 const shapes=plan.features.filter(f=>!f.properties.site_boundary&&f.geometry.type==='Polygon')
  .map(f=>({geometry:f.geometry,box:bounds([f]),public:pedestrian.has(kind(f))}))
 const blocked=shapes.filter(s=>!s.public),ground=shapes.filter(s=>s.public)
 // Each pole measures one sector. Prefer the foreground on its optical
 // axis, offsetting onto nearby clear ground if it intersects a roof.
 const cell=point=>[{id:1,box:[0,0,1,1],point,zone:source.zone}]
 let fallback
 for(const v of [.68,.6,.76,.52,.84,.92,.44,.36])for(const u of [.5,.42,.58,.34,.66,.26,.74]){
  const point=toGeo(u*W,v*H)
  if(!point||blocked.some(s=>contains(s,point)))continue
  if(ground.some(s=>contains(s,point)))return cell(point)
  fallback??=point
 }
 // Stage-only imports may lack any mapped pedestrian surface.
 return fallback?cell(fallback):[]
}

export function photoCells(scene,source,plan){
 return source.drone?droneCells(scene,plan):fixedCell(scene,source,plan)
}
