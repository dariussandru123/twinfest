import {center,kind,id} from '../geo'
import {anchors,zoneNames} from './plan'

// Places where a warm body would be unusual: inside vegetation (grass and bushes), away from the
// stages and the bar. The drone's thermal camera watches them for the "person in the bushes" hazard.
const MIN_AREA=400,MIN_DISTANCE=60,MAX_PATH=80,LIMIT=6

function metres([lon,lat]){
  const east=111320*Math.cos(lat*Math.PI/180)
  return ([a,b])=>[(a-lon)*east,(b-lat)*111320]
}
function inside([x,y],ring){
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
  }
  return hit
}
function centroid(ring){
  let x=0,y=0,area=0
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i],k=a*d-c*b
    area+=k;x+=(a+c)*k;y+=(b+d)*k
  }
  return area?[x/(3*area),y/(3*area)]:ring[0]
}
const vegetation=f=>kind(f)==='walkable_slow'&&f.properties.surface==='iarbă'&&f.geometry.type==='Polygon'

export function vegetationSpots(plan){
  const names=zoneNames(plan),targets=anchors(plan)
  const crowds=targets.map((f,i)=>f&&i<=3?{index:i,name:names[i],at:center(f)}:null).filter(Boolean)
  if(!crowds.length)return []
  const local=metres(crowds[0].at),near=(p,q)=>{const [a,b]=local(p),[c,d]=local(q);return Math.hypot(a-c,b-d)}
  const paths=plan.features.filter(f=>kind(f)==='walkable').flatMap(f=>(f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates))
  const spots=[]
  for(const f of plan.features.filter(vegetation)){
    const ring=f.geometry.coordinates[0]
    if((f.properties.area_m2??0)<MIN_AREA)continue
    const point=[centroid(ring),center(f)].find(p=>inside(p,ring))
    if(!point)continue
    const closest=crowds.map(c=>({...c,distance:near(point,c.at)})).sort((a,b)=>a.distance-b.distance)[0]
    if(closest.distance<MIN_DISTANCE)continue
    const path=paths.length?Math.min(...paths.map(p=>near(point,p))):null
    // Someone who wandered off a walkway, not a field nobody crosses.
    if(path!=null&&path>MAX_PATH)continue
    spots.push({id:id(f),point,zone:closest.index,near:closest.name,distance:Math.round(closest.distance),path:path==null?null:Math.round(path)})
  }
  return spots.sort((a,b)=>b.distance-a.distance).slice(0,LIMIT)
}
