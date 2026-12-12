// The forecast counts a party only once its scheduled crossing takes place.
// The approaching queue is a preview of these same bookings outside the site.
const horizon=1.5 // minutes from the rear of the approach to the barrier
const distance=lead=>lead*(16+8*lead) // slow down for the last few metres
const depths=[distance(horizon),36,30,24,18,12,8,5,3,1]

export function makeEntrance(gateFeature,project,layout,insidePoint){
  const line=gateFeature?.geometry
  const points=line?.type==='LineString'?line.coordinates.map(project):[]
  const a=points[0]??layout.door,b=points.at(-1)??a
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const width=Math.hypot(dx,dy)
  const channels=[],barrier=[]
  const depthAt=new Map()
  // Orient the files using the outgoing aisle, independent of how the GIS
  // editor ordered the gate endpoints. Each file ends on the gate line.
  const side=insidePoint&&Math.sign(dx*(insidePoint[1]-a[1])-dy*(insidePoint[0]-a[0]))
  const nx=side?side*dy/width:0,ny=side?-side*dx/width:0
  function approach(p){
    if(side)for(const d of depths){
      const end=[p[0]+nx*d,p[1]+ny*d]
      if(layout.walkable(...end)&&layout.walk(p,end).length===2)return d
    }
    return 0
  }
  // Check a few lateral positions per channel once. A wall behind the
  // gate shortens the visible queue instead of forcing it through a building.
  const count=Math.max(1,Math.min(10,Math.round(width/3.2)))
  for(let i=0;i<count;i++){
    const positions=[]
    for(const offset of [.5,.38,.62,.44,.56]){
      const t=(i+offset)/count
      const p=[a[0]+t*dx,a[1]+t*dy]
      if(!layout.walkable(...p)||insidePoint&&!layout.walk(p,insidePoint).length)continue
      const depth=approach(p)
      depthAt.set(p,depth)
      if(side&&!depth){barrier.push(p);continue}
      positions.push(p)
    }
    if(positions.length)channels.push(positions)
  }
  function crossing(seed){
    // On a site boundary the exterior may be unmapped. Still cross on
    // this gate rather than falling back to the first gate on the plan.
    if(!channels.length)return barrier.length?barrier[Math.abs(seed)%barrier.length]:layout.door
    // Consecutive groups fill different files, with a small stable lateral
    // displacement that survives scrubbing, pause and replay.
    const u=(Math.imul(seed,0x9e3779b1)>>>0)/4294967296*channels.length
    const file=channels[Math.floor(u)]
    return file[Math.floor((u%1)*file.length)]
  }
  // Match a car-park walk to this exact gate file one minute before
  // admission. The hand-off is on the same curve as the rest of the line.
  function rear(point){
    const d=distance(1)
    if(!side||!(depthAt.get(point)>=d))return null
    return [point[0]+nx*d,point[1]+ny*d]
  }
  function queue(arrivals,minute,open=minute){
    if(!side||!channels.length||!arrivals.length)return []
    const t=Math.max(minute,open)
    let lo=0,hi=arrivals.length
    while(lo<hi){
      const mid=(lo+hi)>>>1
      if(arrivals[mid].enter<=t)lo=mid+1
      else hi=mid
    }
    const waiting=[]
    const end=arrivals.length
    for(let i=lo;i<end;i++){
      const {id,n,enter,stops}=arrivals[i],lead=enter-t
      if(lead>=horizon)break
      if(arrivals[i].viaRail&&lead>1)continue
      const p=stops[0].point
      const depth=depthAt.get(p)??approach(p)
      const d=distance(lead)
      if(d>=depth)continue
      const alpha=arrivals[i].viaRail?1:Math.min(1,(depth-d)/Math.min(depth,5))
      waiting.push({id,n,x:p[0]+nx*d,y:p[1]+ny*d,vx:-nx,vy:-ny,alpha,zone:4,from:4,to:4,travel:false})
    }
    return waiting
  }
  return {width,crossing,queue,rear}
}
