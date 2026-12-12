import {bounds,center,id,kind,title} from '../geo'

// Sample counts belong to three programme slots. Keep their association when
// the organiser renames or moves a stage. Imported venues use file order.
const demoIds=['nib-350','nib-195','nib-189','nib-115','nib-156','surf-065']
export function anchors(plan){
  const features=plan.features
  const byId=new Map(features.map(f=>[id(f),f]))
  if(demoIds.some(key=>byId.has(key))){
    return demoIds.map((key,i)=>{
      const f=byId.get(key)
      return f&&kind(f)===['stage','stage','stage','bar','exit','walkable'][i]?f:null
    })
  }
  const stages=features.filter(f=>kind(f)==='stage')
  const first=(...types)=>features.find(f=>types.includes(kind(f)))
  return [stages[0],stages[1],stages[2],first('bar','food'),first('exit'),first('path','walkable','zone')]
}
const zoneName=f=>id(f)==='surf-065'&&!f.properties.name?'Aleea centrală':title(f)
export function zoneNames(plan){
  return anchors(plan).map(f=>f?zoneName(f):null)
}
export function stageNames(plan){
  return anchors(plan).slice(0,3).map((f,i)=>f?title(f):'Scenă demo '+(i+1))
}

export function projectPlan(plan){
  const targets=anchors(plan)
  const focus=plan.features.filter(f=>['stage','bar','exit','medical','venue','obstacle'].includes(kind(f)))
  const frame=targets.some(f=>f&&id(f)==='nib-350')&&focus.length>=3?focus:plan.features
  const [[west,south],[east,north]]=bounds(frame)
  const mx=111320*Math.cos((north+south)*Math.PI/360)
  const scale=Math.min(602/Math.max(1,(east-west)*mx),398/Math.max(1,(north-south)*111320))
  const project=([lon,lat])=>[
    Math.round(370+(lon-(east+west)/2)*mx*scale),
    Math.round(265+((north+south)/2-lat)*111320*scale)
  ]
  const polygons=plan.features.map(f=>{
    const polygon=f.geometry.type==='Polygon'
    const rings=polygon?f.geometry.coordinates:[f.geometry.coordinates]
    const d=rings.map(ring=>ring.map((point,i)=>(i?'L':'M')+project(point).join(' ')).join('')+(polygon?'Z':'')).join('')
    return {d,k:kind(f),polygon}
  }).sort((a,b)=>Number(['walkable','walkable_slow'].includes(b.k))-Number(['walkable','walkable_slow'].includes(a.k)))
  const markers=targets.map(f=>{
    if(!f)return null
    const [x,y]=project(center(f))
    return {name:zoneName(f),x,y}
  })
  return {polygons,markers,project}
}
