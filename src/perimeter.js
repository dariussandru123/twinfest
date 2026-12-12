import {bounds,sitePolygons,isArea,id,title,transform} from './geo'

// Coordinates in degrees. Tolerance for coincidence is about 0.01 mm.
const eps=1e-10
const cache=new WeakMap()
function edges(rings){
 const result=[]
 for(const ring of rings)for(let i=1;i<ring.length;i++){
   const [x,y]=ring[i-1],[u,v]=ring[i]
   result.push({x,y,dx:u-x,dy:v-y,left:Math.min(x,u),right:Math.max(x,u),bottom:Math.min(y,v),top:Math.max(y,v)})
 }
 return result
}
function polygon(rings){
 if(cache.has(rings))return cache.get(rings)
 const outline=edges(rings)
 const box=bounds([{geometry:{type:'Polygon',coordinates:rings}}])
 const result={outline,box}
 cache.set(rings,result)
 return result
}
const intersects=([[a,b],[c,d]],[[x,y],[u,v]])=>a<=u+eps&&b<=v+eps&&c>=x-eps&&d>=y-eps
const encloses=([[a,b],[c,d]],[[x,y],[u,v]])=>a<=x+eps&&b<=y+eps&&c>=u-eps&&d>=v-eps

function pointIn({outline},x,y){
 let inside=false
 for(const e of outline){
   if(y<e.bottom-eps||y>e.top+eps)continue
   if(x>=e.left-eps&&x<=e.right+eps&&Math.abs((x-e.x)*e.dy-(y-e.y)*e.dx)<=eps*Math.hypot(e.dx,e.dy))return true
   if(y>=e.bottom&&y<e.top&&x<e.x+(y-e.y)*e.dx/e.dy)inside=!inside
 }
 return inside
}
// Return the parameter on segment a at an intersection with b.
function crossing(a,b){
 if(a.left>b.right||a.right<b.left||a.bottom>b.top||a.top<b.bottom)return
 const det=a.dx*b.dy-a.dy*b.dx
 if(!det)return
 const x=b.x-a.x,y=b.y-a.y
 const t=(x*b.dy-y*b.dx)/det,s=(x*a.dy-y*a.dx)/det
 if(t>=0&&t<=1&&s>=0&&s<=1)return t
}
function lineCovered(path,areas){
 const inside=(x,y)=>areas.some(a=>pointIn(a,x,y))
 for(const e of edges([path])){
   if(!inside(e.x,e.y)||!inside(e.x+e.dx,e.y+e.dy))return false
   const cuts=[0,1]
   for(const area of areas)for(const edge of area.outline){
     const t=crossing(e,edge)
     if(t!=null)cuts.push(t)
   }
   cuts.sort((a,b)=>a-b)
   for(let i=1;i<cuts.length;i++){
     const t=(cuts[i-1]+cuts[i])/2
     if(!inside(e.x+t*e.dx,e.y+t*e.dy))return false
   }
 }
 return true
}
function spans(outline,x){
 const ys=[]
 for(const e of outline)if(e.left<x&&x<e.right)ys.push(e.y+(x-e.x)*e.dy/e.dx)
 ys.sort((a,b)=>a-b)
 const parts=[]
 for(let i=1;i<ys.length;i+=2)parts.push([ys[i-1],ys[i]])
 return parts
}
// Between consecutive vertices and edge crossings the vertical ordering
// cannot change. Check one section of each strip against the union of terrain
// spans. This also catches holes entirely surrounded by a proposed building.
function polygonCovered(rings,areas,[[west,south],[east,north]]){
 const outline=edges(rings)
 const cuts=new Set([west,east])
 const relevant=[]
 for(const group of [outline,...areas.map(a=>a.outline)]){
   for(const e of group){
     if(e.left>east||e.right<west||e.top<south||e.bottom>north)continue
     if(e.left>west)cuts.add(e.left)
     if(e.right<east)cuts.add(e.right)
     relevant.push(e)
   }
 }
 relevant.sort((a,b)=>a.left-b.left)
 for(let i=0;i<relevant.length;i++){
   const a=relevant[i]
   for(let j=i+1;j<relevant.length&&relevant[j].left<=a.right;j++){
     const t=crossing(a,relevant[j])
     if(t>0&&t<1){
       const x=a.x+t*a.dx
       if(x>west&&x<east)cuts.add(x)
     }
   }
 }
 let nonempty=false
 const xs=[...cuts].sort((a,b)=>a-b)
 for(let i=1;i<xs.length;i++){
   if(xs[i]-xs[i-1]<=eps)continue
   const x=(xs[i]+xs[i-1])/2
   const target=spans(outline,x)
   if(!target.length)continue
   const land=areas.flatMap(a=>spans(a.outline,x)).sort((a,b)=>a[0]-b[0])
   for(const [low,high] of target){
     if(high-low<=eps)continue
     nonempty=true
     let end=low
     for(const [a,b] of land){
       if(a>end+eps)break
       end=Math.max(end,b)
       if(end>=high-eps)break
     }
     if(end<high-eps)return false
   }
 }
 return nonempty
}
export function within(f,polygons){
 const box=bounds([f])
 const areas=polygons.map(polygon).filter(a=>intersects(a.box,box))
 if(!areas.length||areas.length===1&&!encloses(areas[0].box,box))return false
 const g=f.geometry
 if(g.type==='LineString')return lineCovered(g.coordinates,areas)
 if(!g.coordinates[0].every(([x,y])=>areas.some(a=>pointIn(a,x,y))))return false
 return polygonCovered(g.coordinates,areas,box)
}
export function perimeter(plan,selected){
 const land=plan.sitePolygons??sitePolygons(plan.features)
 const zone=isArea(selected)?selected:null
 const local=zone?[zone.geometry.coordinates]:null
 const contains=f=>(!local||within(f,local))&&(!land.length||within(f,land))
 return {zone,contains,limited:!!(zone||land.length),
   label:zone?'zona „'+title(zone)+'”':'terenul importat',
   permits:f=>id(f)!==zone?.properties.id&&contains(f)}
}

// Translate the entire approximate layout as one group. Never resize individual
// features, change their spacing or repair only part of a proposal.
export function fitGroup(features,scope){
 const [[w,s],[e,n]]=bounds([scope.zone])
 const [[a,b],[c,d]]=bounds(features)
 const mx=111320*Math.cos((n+s)*Math.PI/360)
 const lowX=(w-a)*mx,highX=(e-c)*mx,lowY=(s-b)*111320,highY=(n-d)*111320
 if(lowX>highX||lowY>highY)return null
 const step=Math.max(1,Math.max(highX-lowX,highY-lowY)/100)
 const offsets=[]
 for(let x=lowX;x<=highX;x+=step)for(let y=lowY;y<=highY;y+=step)offsets.push([x,y])
 offsets.push([(lowX+highX)/2,(lowY+highY)/2])
 offsets.sort(([x,y],[u,v])=>x*x+y*y-u*u-v*v)
 const local=[scope.zone.geometry.coordinates]
 for(const [x,y] of offsets){
   const shift=([u,v,...rest])=>[u+x/mx,v+y/111320,...rest]
   const result=[]
   for(const f of features){
     const moved=transform(f,shift)
     if(!within(moved,local))break
     result.push(moved)
   }
   if(result.length===features.length&&result.every(scope.contains))return {result,x,y}
 }
 return null
}
