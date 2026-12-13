import {center,kind,points,title,id} from '../geo'
import {anchors} from './plan'
import {capacities} from './monitoring'

// Keep the walking grid local to the monitored area. A distant car park or a
// long railway line should not lower the resolution around the stages.
function walkingGrid(plan,project,positions){
 const xs=positions.map(p=>p[0]),ys=positions.map(p=>p[1])
 const left=Math.min(...xs)-170,top=Math.min(...ys)-170
 const dx=Math.max(...xs)+170-left,dy=Math.max(...ys)+170-top
 const unit=Math.max(.5,dx/800,dy/800)
 const w=Math.ceil(dx/unit)+4,h=Math.ceil(dy/unit)+4
 const floor=new Uint8Array(w*h),edge=new Uint8Array(w*h)
 const cell=([x,y])=>[(x-left)/unit+2,(y-top)/unit+2]
 const world=(i,a=0,b=0)=>[left+(i%w-2+a)*unit,top+(Math.floor(i/w)-2+b)*unit]
 const index=(x,y)=>Math.round(y)*w+Math.round(x)

 // Scan all rings together with the even-odd rule. Paint public surfaces
 // first, then subtract buildings, parking, tracks and other exclusions.
 function paint(rings,value,layer=floor){
  const rows=new Map()
  for(const ring of rings)for(let k=1;k<ring.length;k++){
   const [x,y]=ring[k-1],[u,v]=ring[k]
   if(Math.min(y,v)>h||Math.max(y,v)<0)continue
   const low=Math.min(y,v),high=Math.max(y,v)
   const at=t=>x+(u-x)*Math.max(0,Math.min(1,(t-y)/(v-y)))
   for(let j=Math.max(1,Math.round(low));j<=Math.min(h-2,Math.round(high));j++){
    if(j>=low&&j<high){
     if(!rows.has(j))rows.set(j,[])
     rows.get(j).push(at(j))
    }
    // Only jitter the representative dots in cells wholly clear of edges.
    const a=y===v?x:at(j-.5),b=y===v?u:at(j+.5)
    const start=Math.max(1,Math.round(Math.min(a,b))),end=Math.min(w-2,Math.round(Math.max(a,b)))
    if(start<=end){
     edge.fill(1,j*w+start,j*w+end+1)
     // Keep even narrow walls that fall between two cell centres.
     if(!value)floor.fill(0,j*w+start,j*w+end+1)
    }
   }
  }
  for(const [row,cuts] of rows){
   cuts.sort((a,b)=>a-b)
   for(let i=1;i<cuts.length;i+=2){
    const a=Math.max(1,Math.ceil(cuts[i-1])),b=Math.min(w-1,Math.ceil(cuts[i]))
    if(a<b)layer.fill(value,row*w+a,row*w+b)
   }
  }
 }
 const levels={walkable_slow:1,walkable:2,zone:2,path:2,venue:3}
 const limits=plan.features.filter(f=>f.properties.site_boundary)
 const surfaces=plan.features.filter(f=>!f.properties.site_boundary)
 const border=limits.length?new Uint8Array(w*h):null
 const locate=p=>cell(project(p))
 for(const f of limits)if(f.geometry.type==='Polygon')paint(f.geometry.coordinates.map(r=>r.map(locate)),2,border)
 if(border&&!surfaces.some(f=>levels[kind(f)]))floor.set(border)
 const level=f=>levels[kind(f)]||4
 for(const f of surfaces.sort((a,b)=>level(a)-level(b))){
  const value=levels[kind(f)]||0
  if(f.geometry.type==='Polygon')paint(f.geometry.coordinates.map(r=>r.map(locate)),value)
  else if(['path','walkable','railway'].includes(kind(f))){
   const line=points(f).map(locate),r=(f.properties.width_m||4)/(2*unit)
   for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1],[u,v]=line[i],length=Math.hypot(u-x,v-y)||1
    const a=r*(y-v)/length,b=r*(u-x)/length
    paint([[[x-a,y-b],[x+a,y+b],[u+a,v+b],[u-a,v-b],[x-a,y-b]]],value)
   }
  }
 }
 if(border)for(let i=0;i<floor.length;i++)if(!border[i])floor[i]=0
 // Reserve one cell along walls to keep simplified paths clear of corners.
 const clear=floor.slice()
 const steps=[1,-1,w,-w,w+1,w-1,1-w,-w-1]
 for(let i=0;i<floor.length;i++)if(floor[i]){
  for(const d of steps)if(!floor[i+d]){clear[i]=0;break}
 }
 return {w,h,unit,floor:clear,edge,cell,world,index,steps}
}

// Choose the public side of the long stage edge, giving an enclosed audience
// area priority over the narrower paths behind the stage.
function audience(f,project,grid,radius){
 const {cell,index,floor,unit,w,h}=grid
 const [x,y]=cell(project(center(f)))
 let a=0,b=0,width=0
 if(kind(f)==='stage'){
  const ring=points(f).map(project)
  for(let i=1;i<ring.length;i++){
   const dx=ring[i][0]-ring[i-1][0],dy=ring[i][1]-ring[i-1][1],d=Math.hypot(dx,dy)
   if(d>width){width=d;a=-dy/d;b=dx/d}
  }
  function score(sign){
   let total=0
   for(let depth=.2;depth<=.9;depth+=.1)for(let j=-2;j<=2;j++){
    const p=(a*depth*sign+b*j*.1)*radius+x,q=(b*depth*sign-a*j*.1)*radius+y
    const level=floor[index(p,q)]
    total+=level===3?6:level||0
   }
   return total
  }
  if(score(-1)>score(1)){a=-a;b=-b}
 }
 const offset=Math.min(.35*radius,width/unit*.85)
 const col=x+a*offset,row=y+b*offset,search=Math.max(12/unit,offset)
 let origin=-1,best=Infinity
 for(let j=Math.max(1,Math.floor(row-search));j<=Math.min(h-2,row+search);j++)
  for(let i=Math.max(1,Math.floor(col-search));i<=Math.min(w-2,col+search);i++){
   const k=j*w+i
   if(!floor[k])continue
   const cost=(i-col)**2+(j-row)**2+(kind(f)==='exit'?0:(floor[k]===1?16:0)+(grid.edge[k]?9:0))
   if(cost<best){best=cost;origin=k}
  }
 // Keep the stage axes in metres: positive depth faces the audience.
 let face=0
 if(width)for(const p of points(f)){
  const [u,v]=cell(project(p))
  face=Math.max(face,unit*((u-x)*a+(v-y)*b))
 }
 return {origin,x,y,a,b,width,face,front:(u,v)=>(u-x)*a+(v-y)*b>=0}
}

// Pack the mapped audience floor with separated groups. The exclusion
// radius adapts to a smaller indoor venue. Shuffling before placement avoids
// alignment to the grid, and the final ordering fills a widening front.
function audiencePositions(zone,cells,stage,grid,taken,areas){
 const {x,y,a,b,width,face}=zone
 const {w,world,unit,edge}=grid
 const fan=[]
 for(const k of cells){
  const u=(k%w-x)*unit,v=(Math.floor(k/w)-y)*unit
  const depth=u*a+v*b-face,lateral=Math.abs(u*b-v*a)
  if(depth>.6*unit&&lateral<width*.57+depth*1.08)fan.push(k)
 }
 let seed=12713+stage
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const area=fan.length*unit*unit
 areas[stage]=area
 // Reserve room for smaller parties on compact floors. At the main stage
 // this works out to roughly one destination per nine square metres.
 const target=Math.max(1000,capacities[stage]/24)
 const spacing=Math.min(2.55,Math.max(1.35,Math.sqrt(area*.7/target)))/unit
 const range=Math.ceil(spacing),placed=[]
 for(let i=0;i<fan.length;i++){
  const j=i+Math.floor(random()*(fan.length-i)),k=fan[j]
  fan[j]=fan[i]
  const dx=edge[k]?0:random()-.5,dy=edge[k]?0:random()-.5
  const col=k%w+dx,row=Math.floor(k/w)+dy
  let free=true
  for(let m=-range;m<=range&&free;m++)for(let n=-range;n<=range;n++){
   const other=taken[k+w*m+n]
   if(other&&(col-other.col)**2+(row-other.row)**2<spacing**2){free=false;break}
  }
  if(!free)continue
  const u=(col-x)*unit,v=(row-y)*unit
  const depth=u*a+v*b-face,side=u*b-v*a
  // An uneven curved edge is more plausible than a straight cut-off when
  // only the first few hundred positions have been occupied.
  const order=Math.hypot(depth,.68*side)+(random()-.5)*Math.min(16,width*.45)
  const group={col,row,order,point:world(k,dx,dy)}
  taken[k]=group
  placed.push(group)
 }
 return placed.sort((a,b)=>a.order-b.order).map(g=>g.point)
}

// Several public stalls in the site export are plain building polygons.
// Only recognise explicit visitor amenities, never generic service rooms.
export function amenity(f){
 const type=kind(f),name=f.properties.name||''
 if(/\b(vip|staff|backstage|tehnic|depozit(?:are)?|private|birou|mai)\b/i.test(name))return
 if(['bar','food','toilet','chill'].includes(type))return type
 if(/^top[- ]?up/i.test(name))return 'topup'
 if(/^(help desk|receptie)$/i.test(name))return 'desk'
 if(type!=='obstacle')return
 if(/\b(pizza|japanos|la mici|donuts|burgerini|domino|krust|waffles|dabo|cannoleria|meat inc|vafe|sweets|panadrino|jambon|chicken|kfc|gyros|taco\s?bell|food|coffee|burge?rs?|burgr|bbq|popcorn|ice cream|waffles|donuts|noodles|cartofisserie|5 to go|shaormeria|macaroni|doner|baklava|vending machines)\b/i.test(name))return 'food'
 if(/\b(tower|basketball|padel|island|games|hook a duck|ring toss|hype play|pendul|enterprise|gaming|book zone|art area|love beach|chill|lounge|ferris wheel|theater|parc de distracții|roller rink)\b/i.test(name))return 'chill'
 if(/\b(cocktail bar|beer station|beer garden bar|red ?bull|tuborg|jagermeister)\b/i.test(name))return 'bar'
 // The Nibiru vendor export uses building polygons for named retail booths.
 if(/^nib-/.test(id(f))&&name)return 'shop'
}

function visitorServices(plan,project,grid,gate){
 const {w,h,unit,index,cell,world,floor}=grid
 const services=[]
 for(const f of plan.features){
  const type=amenity(f)
  if(!type||f.geometry.type!=='Polygon')continue
  const ring=points(f).map(p=>cell(project(p)))
  let area=0
  for(let i=1;i<ring.length;i++)area+=ring[i-1][0]*ring[i][1]-ring[i-1][1]*ring[i][0]
  const sign=Math.sign(area)
  let best=-Infinity,access
  const doors=new Set()
  // Probe outward from each facade, preferring a wide approach. Stop at
  // the first public surface even if it is on the other side of a barrier.
  for(let i=1;i<ring.length;i++){
   const [x,y]=ring[i-1],[u,v]=ring[i]
   const length=Math.hypot(u-x,v-y)
   if(!length)continue
   const nx=sign*(v-y)/length,ny=sign*(x-u)/length
   for(let d=1.5;d<=4;d+=.5){
    const col=(x+u)/2+nx*d,row=(y+v)/2+ny*d
    if(col<0||row<0||col>=w||row>=h)break
    const k=index(col,row)
    if(!floor[k])continue
    if(gate[k]){
     doors.add(k)
     let score=Math.min(15,length*unit)*.15-d
     for(const a of [-3,0,3])for(const b of [-3,0,3])if(gate[k+w*a+b])score++
     if(score>best){best=score;access=k}
    }
    break
   }
  }
  if(access!=null)services.push({point:world(access),kind:type,name:title(f),placeId:id(f),doors:[...doors].map(k=>world(k))})
 }
 return services
}

// A tree entry contains distance + 1 in the high bits and the direction
// used to reach this cell in the low three. Zero means unreachable.
function router(grid,trees){
 const {w,h,cell,index,world,floor,steps}=grid
 const parent=(tree,i)=>i-steps[tree[i]&7]
 // Traverse every grid cell touched by a shortcut. This also keeps points
 // between waypoints usable as the start of a new walk during playback.
 function clear(x,y,u,v){
  let col=Math.round(x),row=Math.round(y)
  const endCol=Math.round(u),endRow=Math.round(v)
  const sx=Math.sign(u-x),sy=Math.sign(v-y)
  const dx=1/Math.abs(u-x),dy=1/Math.abs(v-y)
  let tx=(.5+(col-x)*sx)*dx,ty=(.5+(row-y)*sy)*dy
  while(col!==endCol||row!==endRow){
   if(col!==endCol&&row!==endRow&&Math.abs(tx-ty)<1e-10){
    if(!floor[row*w+col+sx]||!floor[(row+sy)*w+col])return false
    col+=sx;row+=sy;tx+=dx;ty+=dy
   }else if(row===endRow||col!==endCol&&tx<ty){
    col+=sx;tx+=dx
   }else{
    row+=sy;ty+=dy
   }
   if(!floor[row*w+col])return false
  }
  return true
 }
 // A short walk follows a preferred heading. Try a small, repeatable
 // deviation first, then straight ahead, then along either side of a wall.
 // Test the whole leg with the same visibility rule as a longer route.
 const offsets=[0,.42,-.42,.78,-.78,1.15,-1.15,1.55,-1.55]
 const scales=[1,.72,.45,.24,.12]
 function nearby(from,toward,metres,seed=0){
  if(!Array.isArray(from)||!Number.isFinite(metres)||metres<=0)return from
  const [x,y]=cell(from),start=index(x,y)
  if(!(x>=0&&y>=0&&x<w&&y<h)||!floor[start]||!trees.some(t=>t?.[start]))return from
  const dx=toward?.[0]-from[0],dy=toward?.[1]-from[1]
  const bits=Math.imul(Math.trunc(seed*65537),0x9e3779b1)
  const hash=(Math.imul(bits^(bits>>>16),0x85ebca6b)>>>0)/4294967296
  const heading=dx||dy?Math.atan2(dy,dx):hash*Math.PI*2
  const variation=(hash-.5)*.54,side=(hash<.5?-1:1)*(.97+Math.abs(variation)*.11)
  for(const scale of scales){
   const length=metres*scale
   for(let j=-1;j<offsets.length;j++){
    const angle=heading+(j<0?variation:offsets[j]*side)
    const p=[from[0]+Math.cos(angle)*length,from[1]+Math.sin(angle)*length]
    const [u,v]=cell(p)
    if(u>=0&&v>=0&&u<w&&v<h&&floor[index(u,v)]&&clear(x,y,u,v))return p
   }
  }
  return from
 }
 function walk(from,to){
  if(!Array.isArray(from)||!Array.isArray(to))return []
  const [x,y]=cell(from),[u,v]=cell(to)
  if(!(Math.min(x,u)>=0&&Math.max(x,u)<w&&Math.min(y,v)>=0&&Math.max(y,v)<h))return []
  const a=index(x,y),b=index(u,v)
  if(!floor[a]||!floor[b]||!trees.some(t=>t?.[a]&&t[b]))return []
  if(clear(x,y,u,v))return [from,to]

  // Join the two branches at their first common ancestor. Choose the
  // shortest join among the already built trees, never flood-fill per dot.
  let best=Infinity,join,tree
  for(const t of trees){
   if(!t?.[a]||!t[b])continue
   let i=a,j=b,di=t[a]>>>3,dj=t[b]>>>3
   let hops=Math.abs(di-dj)
   if(hops>=best)continue
   while(di>dj){i=parent(t,i);di--}
   while(dj>di){j=parent(t,j);dj--}
   while(i!==j&&hops<best){i=parent(t,i);j=parent(t,j);hops+=2}
   if(hops<best){best=hops;join=i;tree=t}
  }
  if(!tree)return []
  const line=new Array(best+1)
  let start=0,end=best
  for(let i=a;i!==join;i=parent(tree,i))line[start++]=i
  for(let i=b;i!==join;i=parent(tree,i))line[end--]=i
  line[start]=join
  // Skip redundant bends using visibility checks on the eroded walking
  // grid. Test the actual jittered endpoints, not just their cell centres.
  const result=[from]
  let col=x,row=y
  for(let i=0;i<best;){
   if(i>0&&clear(col,row,u,v))break
   let low=i+1,high=best
   while(high-low>1){
    const mid=(low+high)>>>1,k=line[mid]
    if(clear(col,row,k%w,Math.floor(k/w)))low=mid
    else high=mid
   }
   if(low===best)break
   i=low
   col=line[i]%w
   row=Math.floor(line[i]/w)
   result.push(world(line[i]))
  }
  result.push(to)
  return result
 }
 return {walk,nearby}
}

// project maps WGS84 to local metres. Compute geometry and reusable walking
// trees once per saved plan. A cloud supplies destinations, never an entrance.
export function pedestrianLayout(plan,project){
 const targets=anchors(plan),clouds=targets.map(()=>[]),paths=targets.map(()=>[])
 const audienceRows=[[],[],[]],stageCells=[]
 const result={clouds,areas:targets.map(()=>null),common:[],door:null,connected:()=>false,walk:()=>[],nearby:from=>from,route:(from,to)=>paths[from]?.[to]??[],
  services:[],audience:i=>audienceRows[i]??[],walkable:()=>false}
 const positions=targets.filter(Boolean).map(f=>project(center(f)))
 if(!positions.length)return result
 const grid=walkingGrid(plan,project,positions)
 const {w,world,floor,edge,unit,steps}=grid
 result.walkable=(x,y)=>{
  const [u,v]=grid.cell([x,y])
  return u>=0&&u<w&&v>=0&&v<grid.h&&!!floor[grid.index(u,v)]
 }
 const radii=capacities.map(n=>Math.sqrt(n/Math.PI)/unit)
 const zones=targets.map((f,i)=>f?audience(f,project,grid,radii[i]):null)
 const queue=new Int32Array(floor.length),trees=[]
 // Keep passers-by off the concert floors, even when multiple public
 // surfaces overlap or a service point is inside a larger audience area.
 const common=new Uint8Array(floor.length)
 for(let i=0;i<zones.length;i++){
  const zone=zones[i]
  if(!zone||zone.origin<0)continue
  const {origin,front}=zone,x=origin%w,y=Math.floor(origin/w),radius=radii[i]
  const cells=[],inVenue=i<3&&floor[origin]===3
  const tree=trees[i]=new Uint32Array(floor.length)
  queue[0]=origin
  tree[origin]=8
  let tail=1
  for(let head=0;head<tail;head++){
   const k=queue[head],col=k%w,row=Math.floor(k/w)
   if((col-x)**2+(row-y)**2<radius*radius&&front(col,row)&&(!inVenue||floor[k]===3)){
    cells.push(k)
    common[k]=2
   }else if(!common[k]&&floor[k]===2)common[k]=1
   for(let direction=0;direction<8;direction++){
    const step=steps[direction]
    const next=k+step
    if(!floor[next]||tree[next])continue
    // Keep diagonals from slipping through two touching buildings.
    const dy=Math.round(step/w)*w
    if(!floor[k+dy]||!floor[next-dy])continue
    tree[next]=((tree[k]>>>3)+1)*8+direction
    queue[tail++]=next
   }
  }
  if(i<3)stageCells[i]=cells
  else result.areas[i]=cells.length*unit*unit
  if(!cells.length)continue
  let seed=1057+i
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const size=Math.ceil(capacities[i]/3)
  for(let j=0;j<size;j++){
   const spread=Math.min(1,.32+1.35*j/size)
   const k=cells[Math.floor(random()*spread*cells.length)]
   clouds[i].push(edge[k]?world(k):world(k,random()-.5,random()-.5))
  }
 }
 const gate=trees[4]
 if(gate){
  const p=project(center(targets[4])),origin=zones[4].origin
  result.door=grid.index(...grid.cell(p))===origin&&!edge[origin]?p:world(origin)
  result.connected=i=>!!gate[zones[i]?.origin]
  const taken=new Array(floor.length)
  for(let i=0;i<3;i++)if(result.connected(i)){
   audienceRows[i]=audiencePositions(zones[i],stageCells[i],i,grid,taken,result.areas)
  }
  result.services=visitorServices(plan,project,grid,gate)
 }
 Object.assign(result,router(grid,trees))
 for(let i=0;i<zones.length;i++)for(let j=0;j<i;j++){
  if(!trees[i]?.[zones[j]?.origin])continue
  paths[j][i]=result.walk(world(zones[j].origin),world(zones[i].origin))
  paths[i][j]=paths[j][i].slice().reverse()
 }
 // An approach road can extend well past the venue. Keep passers-by near
 // the monitored areas, in the same walking component as the entrance.
 const cols=positions.map(p=>grid.cell(p)[0]),rows=positions.map(p=>grid.cell(p)[1])
 const margin=55/unit
 const left=Math.min(...cols)-margin,right=Math.max(...cols)+margin
 const top=Math.min(...rows)-margin,bottom=Math.max(...rows)+margin
 let count=0
 for(let i=0;i<common.length;i++){
  if(common[i]!==1||targets[4]&&!gate?.[i])continue
  const x=i%w,y=Math.floor(i/w)
  if(x>=left&&x<=right&&y>=top&&y<=bottom)queue[count++]=i
 }
 // Deterministic partial shuffle, bounded independently of attendance.
 let seed=127
 for(let i=0;i<Math.min(count,18000);i++){
  seed=Math.imul(seed,1664525)+1013904223>>>0
  const j=i+Math.floor(seed/4294967296*(count-i))
  result.common.push(world(queue[j]))
  queue[j]=queue[i]
 }
 return result
}
