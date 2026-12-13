import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'

const script=buildSync({
 stdin:{contents:`export {initial} from './src/geo'
   export * from './src/festival/locations'
   export {approachPoints,parkingTraffic} from './src/festival/rail-map'
   export {demoLineup} from './src/festival/ui'
   export {fromDemo} from './src/festival/lineup'
   export {zoneNames} from './src/festival/plan'
   export {initialWeather} from './src/festival/conditions'
   export {loadTrains} from './src/festival/trains.js'
   export {forecast} from './src/festival/forecast'
   export {crowdMotion} from './src/festival/crowd-motion'
   export {prepareCrowd,preparedEvents} from './src/festival/prepared-crowd'
   export {validateLanes,withLanes,saveLanes,loadLanes} from './src/festival/lanes'
   export {laneRouting} from './src/festival/lane-routing'
   export {pedestrianLayout} from './src/festival/pedestrians'
   export {transformCamera} from './src/festival/map-gestures'
   export {twinGeometry,cameraHome,cameraView} from './src/festival/twin-geometry'`,resolveDir:process.cwd()},
 platform:'node',bundle:true,format:'cjs',packages:'external',write:false,loader:{'.geojson':'json'}
})
const mod={exports:{}}
new Function('module','require',script.outputFiles[0].text)(mod,createRequire(import.meta.url))
const {initial,demoLineup,fromDemo,zoneNames,initialWeather,loadTrains,forecast,
 crowdMotion,pedestrianLayout,twinGeometry}=mod.exports
const event={open:'16:00',close:'05:00',day2:'82000'}
const shows=fromDemo(demoLineup),day=1,weather=initialWeather()[day]
const run=forecast({event,shows,day,weather,trains:loadTrains(),slots:zoneNames(initial)})
const {prepareCrowd,preparedEvents}=mod.exports
const geometry=twinGeometry(initial),{layout,motion}=prepareCrowd(initial,geometry,run)
const {frames,open,close}=run
const {tracks,sample,activity,lanes}=motion
assert.equal(prepareCrowd(initial,twinGeometry(initial),structuredClone(run)).motion,motion)
const distance=(p,q)=>Math.hypot(p.x-q[0],p.y-q[1])
const people=list=>list.reduce((sum,g)=>sum+g.n,0)
assert.equal(sample(open).points.length,0)
assert.equal(sample(close).points.length,0)
// Check individual stalls against the animated tracks, including real-time
// seeks in reverse order and several shops with the same display name.
const {collectPlaces,estimateWait,hitPlace,projectPlaces,visitsByPlace,approachPoints,parkingTraffic}=mod.exports
const places=collectPlaces(geometry,layout.facilities),visits=visitsByPlace(places,tracks)
assert.equal(places.length,212)
assert.equal(places.find(p=>p.id==='nib-146').name,'Padel Court')
assert.equal(places.filter(p=>p.name==='Padel Court').length,2)
assert.ok(places.filter(p=>p.name==='Padel Court').every(p=>p.nearby?.includes('Poarta Acces 1')))
for(const p of places)assert.doesNotMatch([p.name,p.label,p.text].join(' '),/\b(?:nib|surf)-\d+\b/i)
assert.equal(new Set(places.map(p=>p.label)).size,places.length)
assert.equal([...visits.values()].filter(list=>list.length).length,layout.facilities.length)
assert.ok(places.filter(p=>p.kind==='bar').length>20)
const totalAt=(points,test)=>people(points.filter(test))
for(const minute of [close,1280,1120.15,open,1600,1280]){
  const {points}=sample(minute)
  for(const p of places){
    const stats=estimateWait(p,visits,minute)
    assert.equal(stats.here,totalAt(points,g=>g.placeId===p.id&&!g.travel),p.label)
    assert.equal(stats.coming,totalAt(points,g=>g.nextPlaceId===p.id&&g.travel),p.label)
    if(p.period){
      assert.ok(stats.queue>=0&&stats.queue<=stats.here)
      assert.ok(stats.wait>=0&&Number.isInteger(stats.wait))
      if(!stats.here)assert.equal(stats.wait,0)
    }else assert.equal(stats.wait,null)
  }
}
const stall=places.find(p=>p.name==='Gold Baklava')
const events=visitsByPlace([stall],[{n:20,stops:[{depart:1},{at:2,placeId:stall.id,depart:18}]}])
const estimate=t=>estimateWait(stall,events,t)
assert.equal(estimate(1).coming,20)
assert.equal(estimate(1).wait,0)
assert.ok(estimate(2).wait>estimate(5).wait)
assert.equal(estimate(18).here,0)
const [roof]=projectPlaces([stall],{screen:([x,y],z=0)=>[x,y-z]})
assert.equal(hitPlace([roof],roof.x,roof.y),roof)
assert.equal(hitPlace([roof],roof.x,roof.bottom-1),roof)
assert.equal(hitPlace([roof],roof.right+1,roof.y),null)
const lots=projectPlaces(places.filter(p=>p.kind==='parking'),{screen:p=>p})
assert.equal(lots.length,2)
for(const lot of lots)for(const [time,side] of [[open,-1],[close-40,1]]){
  assert.ok(approachPoints(geometry.rail,run,time).some(p=>p.side===side&&p.parking===lot.id&&hitPlace(lots,...p.pos)===lot))
  assert.ok(parkingTraffic(geometry.rail,run,time,lot.id)[side<0?'inbound':'outbound']>0)
}
const market=lanes.filter(l=>l.id.startsWith('market-')||l.id==='garden-route')
assert.equal(market.length,9)
for(const l of market)for(let i=1;i<l.points.length;i++)assert.equal(layout.walk(l.points[i-1],l.points[i]).length,2)
console.log('OK: selectable places, per-stand queue, split parties, roof and wall hits, market routes, parking in both directions')
const arrivals=tracks.filter(track=>track.parent===null)
assert.equal(people(arrivals),run.attendance)
assert.equal(people(tracks.filter(track=>!track.children)),run.attendance)
assert.ok(new Set(arrivals.map(t=>t.n)).size>3)
assert.ok(arrivals.some(t=>t.n>=40)&&arrivals.some(t=>t.n<=12))
const first=sample(tracks[0].enter+.01).points[0]
assert.ok(first.moving&&distance(first,tracks[0].stops[0].point)>.01&&distance(first,tracks[0].stops[0].point)<2)
assert.equal(first.lane,'entry-1')
assert.equal(lanes.filter(l=>l.gate!=null&&l.direction!=='closed').length,2)
assert.ok(sample(open).queue.length>1)
assert.ok(sample(open+1).points.some(p=>p.lane&&p.lane!=='entry-1'))
assert.equal(sample(close).queue.length,0)

// Check every family and its itinerary. Sample a deterministic subset of
// their crossings in time order to also verify the rendered coordinates.
const checks=[],generation=new Uint16Array(tracks.length)
const epsilon=1e-7
for(const [id,track] of tracks.entries()){
 const {n,enter,exit,stops,children,parent}=track
 assert.equal(track.id,id)
 assert.ok(Number.isSafeInteger(n)&&n>0)
 assert.ok(enter>=open&&enter<exit&&exit<=close)
 assert.equal(stops[0].at,enter)
 assert.equal(stops.at(-1).at,exit)
 assert.ok(stops.every((stop,i)=>!i||stop.at>stops[i-1].at))
 for(let i=1;i<stops.length;i++){
  const a=stops[i-1],b=stops[i]
  assert.ok(a.at<=a.depart&&a.depart<=b.at)
  // Measure the actual walk. Stalls close in a straight line may be
  // separated by a block of buildings that requires a long detour.
  const {path}=a.leg
  assert.deepEqual(path[0],a.point)
  assert.deepEqual(path.at(-1),b.point)
  let length=0
  for(let j=1;j<path.length;j++)length+=Math.hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1])
  assert.ok(length<=120*(b.at-a.depart)+1e-6,'Implausible walking pace on route '+id)
 }
 if(parent===null){
  assert.equal(stops[0].zone,4)
  assert.deepEqual(stops[0].point,layout.entrances.find(g=>g.lane.gate===stops[0].gate).crossing(id))
  if(id%13===0)checks.push({t:enter,track,entry:true})
 }else{
  assert.ok(parent<id&&tracks[parent].children.includes(id))
  generation[id]=generation[parent]+1
 }
 if(children){
  assert.equal(children.length,2)
  assert.notEqual(children[0],children[1])
  const branches=children.map(k=>tracks[k])
  assert.equal(people(branches),n)
  for(const child of branches){
   assert.equal(child.parent,id)
   assert.equal(child.enter,exit)
   assert.equal(child.stops[0].zone,stops.at(-1).zone)
   assert.deepEqual(child.stops[0].point,stops.at(-1).point)
  }
  if(id%13===0)checks.push({t:exit,track,split:true})
 }else{
  assert.deepEqual(stops.at(-1).point,layout.entrances.find(g=>g.lane.gate===stops.at(-1).gate).crossing(id))
 }
 if(id%13===0)checks.push({t:exit-epsilon,track})
}
assert.ok(generation.some(g=>g>=2))
for(const {minute} of frames.slice(1,-1)){
 checks.push({t:minute-epsilon,before:true},{t:minute+epsilon,after:true})
 if(minute%15===0)checks.push({t:minute+.2,movement:true})
}
for(const frame of frames)checks.push({t:frame.minute,frame})
const priorX=new Float64Array(tracks.length),priorY=new Float64Array(tracks.length)
const seen=new Uint32Array(tracks.length)
let serial=0,stageHolds=0,crossings=0
for(const {t,track,entry,split,before,after,frame,movement} of checks.sort((a,b)=>a.t-b.t)){
 const {points,occupancy}=sample(t)
 if(track){
  const p=points.find(p=>p.id===track.id)
  if(split){
   assert.equal(p,undefined)
   for(const id of track.children){
    const child=points.find(p=>p.id===id)
    assert.ok(child&&distance(child,track.stops.at(-1).point)<1e-6)
    assert.equal(child.n,tracks[id].n)
   }
  }else{
   const expected=entry?track.stops[0].point:track.stops.at(-1).point
   assert.ok(p&&distance(p,expected)<.001,'Group must reach its gate or split point')
   assert.equal(p.n,track.n)
  }
  continue
 }
 if(frame){
  assert.equal(people(points),frame.total,'Headcount at minute '+t)
  const {areas,walking}=activity(t)
  assert.equal(walking,people(points.filter(p=>p.moving)))
  assert.equal(areas.reduce((sum,z)=>sum+z.here,walking),frame.total)
  for(let i=0;i<3;i++){
   assert.equal(areas[i].here,people(points.filter(p=>p.zone===i)))
   assert.equal(areas[i].incoming,people(points.filter(p=>p.travel&&p.to===i)))
   assert.equal(areas[i].outgoing,people(points.filter(p=>p.travel&&p.from===i)))
  }
 }
 assert.ok(occupancy.every(Number.isFinite))
 serial++
 for(const p of points){
  const group=tracks[p.id]
  assert.ok(group&&group.enter<=t&&t<group.exit&&p.n===group.n&&seen[p.id]!==serial)
  seen[p.id]=serial
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y))
  if((frame||after)&&group.enter<=t-epsilon){
   assert.ok(Math.hypot(p.x-priorX[p.id],p.y-priorY[p.id])<.001,'Teleport at a forecast boundary')
  }
  if(before||frame){priorX[p.id]=p.x;priorY[p.id]=p.y}
  // The criterion is now the group's activity, not a global motion quota.
  if(p.travel){
   assert.ok(p.moving&&Math.hypot(p.vx,p.vy)>0)
   assert.ok(layout.walkable(p.x,p.y))
  }
  if(p.zone<3){
   assert.equal(p.moving,false)
   assert.equal(p.vx,0)
   assert.equal(p.vy,0)
  }
  if(movement&&group.enter<=t-.2){
   const d=Math.hypot(p.x-priorX[p.id],p.y-priorY[p.id])
   if(!p.moving&&p.departure>t&&d===0&&p.zone<3)stageHolds++
   if(p.travel&&d>.1)crossings++
  }
 }
 for(const group of tracks)if(group.enter<=t&&t<group.exit)assert.equal(seen[group.id],serial)
}
assert.ok(crossings>300&&stageHolds>1000)

// Follow real ids through the main Saturday set. The crowd must grow,
// hold its ground while the music plays, then stream away progressively.
const countAt=(t,filter)=>people(sample(t).points.filter(filter))
const main=p=>p.zone===0
const towards=p=>p.travel&&p.to===0
const leaving=p=>p.travel&&p.from===0
assert.ok(countAt(1245,towards)>countAt(1245,leaving))
assert.ok(countAt(1275,main)>countAt(1230,main)*1.5)
const watching=new Map(sample(1310).points.filter(main).map(p=>[p.id,{...p}]))
const during=sample(1380).points.filter(p=>main(p)&&watching.has(p.id))
assert.ok(people(during)>.8*people([...watching.values()]))
for(const p of during){
 const first=watching.get(p.id)
 assert.equal(p.x,first.x)
 assert.equal(p.y,first.y)
}
assert.ok(countAt(1405,leaving)>countAt(1405,towards))
assert.ok(countAt(1395,main)>countAt(1405,main)&&countAt(1405,main)>countAt(1425,main))
for(let minute=1080;minute<1620;minute+=2){
 assert.ok(countAt(minute,p=>p.travel)>0,'No pedestrians on site at '+minute)
}
assert.ok(tracks.some(t=>t.stops.some(s=>s.kind==='food'&&s.name)))
assert.ok(tracks.some(t=>t.stops.some(s=>s.kind==='toilet'&&s.name)))

// Playback reuses mutable point buffers. Keep an independent copy to check
// that moving the cursor in either direction gives exactly the same result.
const t=open+103.25
const snapshot=structuredClone(sample(t))
sample(t+65)
sample(t-40)
assert.deepEqual(sample(t),snapshot)

// An isolated stage still has a forecast, but the walkers cannot enter it.
const box=(kind,x,y,u,v)=>({properties:{kind,id:kind},geometry:{type:'Polygon',
 coordinates:[[[x,y],[u,y],[u,v],[x,v],[x,y]]]}})
const site={features:[box('zone',0,0,100,100),box('stage',14,48,20,52),box('obstacle',38,0,56,100),
 {properties:{id:'gate',kind:'exit'},geometry:{type:'LineString',coordinates:[[92,46],[92,54]]}}]}
const blocked=pedestrianLayout(site,p=>p)
assert.ok(blocked.clouds[0].length&&!blocked.connected(0))
const isolated=forecast({event:{...event,day2:'200'},shows,day,slots:zoneNames(site)})
const detour=crowdMotion(isolated,blocked)
assert.ok(detour.tracks.every(track=>track.stops.every(stop=>stop.point[0]>=56)))
const isolatedPoints=detour.sample(1350).points
assert.ok(isolatedPoints.length&&isolatedPoints.every(p=>p.x>=56&&p.zone!==0))
assert.equal(crowdMotion(isolated,pedestrianLayout({features:site.features.slice(0,-1)},p=>p)),null)

console.log('OK: group splits, gate counts, continuous paths, amenities, gathering, stationary concert audience and gradual departure')

// Regression for the Friday entrance: traffic formerly stayed at a single
// point until the first five-minute interval was already over.
const fri=forecast({event:{...event,day1:69000},shows,day:0,weather:initialWeather()[0],trains:loadTrains(),slots:zoneNames(initial)})
const opening=crowdMotion(fri,layout)
// An admission is one party from the parking road to the first indoor
// junction. Test physical continuity independently of the visible palette.
const outsideAt=t=>approachPoints(geometry.rail,fri,t,opening.railSchedule)
const matched=opening.railSchedule.filter(p=>p.id!=null&&p.join>open&&p.join<open+60)
assert.ok(matched.length>100)
for(const slot of matched){
 const {id,join,unit}=slot
 const before=outsideAt(join-1e-6).find(p=>p.id===id)
 const party=opening.sample(join).queue.find(p=>p.id===id)
 assert.ok(before&&party&&distance(party,before.pos)<.001)
 assert.equal(unit,party.n)
 assert.equal(party.alpha,1)
 assert.ok(!outsideAt(join).some(p=>p.id===id))
 const {enter}=opening.tracks[id]
 const atGate=opening.sample(enter-1e-6).queue.find(p=>p.id===id)
 const admitted=opening.sample(enter).points.find(p=>p.id===id)
 assert.ok(atGate&&admitted&&distance(admitted,[atGate.x,atGate.y])<.001)
 assert.equal(atGate.n,admitted.n)
}
const atBarrier=outsideAt(open+35).filter(p=>p.waiting&&p.side<0)
assert.ok(atBarrier.length>0&&atBarrier.every(p=>p.distance>=6&&p.distance<35))
for(const {start,end} of fri.barriers){
 for(let t=start;t<end;t+=.05){
   assert.ok(outsideAt(t).every(p=>Math.abs(p.distance)>6))
 }
}
for(const {stops} of opening.tracks)for(const stop of stops){
 if(stop.depart>stop.at)assert.ok(layout.clearance(stop.point)>=1.59,'Stationary party in an open lane at '+stop.name)
}
const fridayVisits=visitsByPlace(places,opening.tracks)
for(const kind of ['bar','food']){
 const service=places.filter(p=>p.kind===kind)
 const activeAt=t=>service.map(p=>estimateWait(p,fridayVisits,t))
 assert.ok(activeAt(open).every(s=>!s.here&&!s.wait))
 assert.ok(activeAt(open+15).filter(s=>s.here).length>=5)
 assert.ok(activeAt(open+45).some(s=>s.wait>0&&s.queue>0))
 assert.ok(activeAt(close).every(s=>!s.here&&!s.wait))
}
console.log('OK: continuous car-park admissions, protected crossing, clear walking lanes and active food and bar queues')
const {transformCamera,cameraView,cameraHome}=mod.exports
for(const [w,h] of [[1440,810],[390,565]]){
 const cursor=[w*.32,h*.27]
 const view=cameraView(geometry,cameraHome,w,h)
 const anchor=view.ground(cursor)
 for(const change of [{zoom:4.7},{angle:Math.PI*.2},{flat:true}]){
  const c=transformCamera(geometry,cameraHome,w,h,change,cursor)
  const [x,y]=cameraView(geometry,c,w,h).screen(anchor)
  assert.ok(Math.hypot(x-cursor[0],y-cursor[1])<1e-6)
 }
 for(const g of layout.entrances){
  const [x,y]=cameraView({...geometry,landmarks:[...geometry.landmarks,g.node.p]},cameraHome,w,h).screen(g.node.p)
  assert.ok(x>0&&x<w&&y>0&&y<h)
 }
}
const arriving=opening.tracks.filter(t=>t.parent==null)
const gateOne=people(arriving.filter(t=>t.stops[0].gate===0))
assert.ok(Math.abs(gateOne/fri.attendance-.65)<.01)
for(const {start,end} of fri.barriers){
 const during=arriving.filter(t=>t.enter>=start+3&&t.enter<end+3)
 assert.ok(during.every(t=>t.stops[0].gate===1))
}
for(const minute of [open+3,open+33,open+195,open+345,open+600]){
 const frame=opening.countFrame({...fri.frames[1],minute})
 const {points}=opening.sample(minute)
 assert.equal(frame.gates.length,2)
 assert.equal(frame.gates.reduce((n,g)=>n+g.n,0),frame.zones[4].n)
 for(const g of frame.gates)assert.equal(g.n,people(points.filter(p=>p.lane==='entry-'+(g.gate+1))))
 assert.equal(frame.zones[5].n,people(points.filter(p=>p.lane==='central')))
 assert.equal(frame.zones[5].v>=100,frame.zones[5].density>=3)
 assert.equal(frame.zones[5].v>=80,frame.zones[5].density>=1.5)
}
// Change one popularity score, leaving all admission and stage bookings fixed.
const headliner=fri.acts.find(a=>a.name==='David Guetta')
const floor=layout.graph.stages[headliner.s].p
const near=layout.byKind.get('bar').filter(b=>Math.hypot(b.point[0]-floor[0],b.point[1]-floor[1])<80)
 .map(b=>places.find(p=>p.id===b.placeId))
function nearBarClients(visits){
 let clients=0
 for(let t=headliner.start;t<headliner.end;t++)for(const p of near)clients+=estimateWait(p,visits,t).here
 return clients
}
const low={...fri,acts:fri.acts.map(a=>a===headliner?{...a,pop:{score:10}}:a)}
const lowClients=nearBarClients(visitsByPlace(places,crowdMotion(low,layout).tracks))
assert.ok(lowClients>0&&nearBarClients(fridayVisits)>lowClients*2)
console.log('OK: independent entrances, exact central lane count, density thresholds and local demand at concerts')
const five=opening.sample(open+5).points
const admitted=people(five)
assert.equal(admitted,fri.frames[1].total)
assert.ok(people(five.filter(p=>distance(p,layout.door)<20))<admitted*.25)
assert.equal(opening.countFrame(fri.frames[1]).zones[4].n,people(five.filter(p=>p.lane==='entry-1'||p.lane==='entry-2')))
let moving=0,onLane=0
const branches=new Set()
for(let step=0;step<300;step++){
 const {points,queue}=opening.sample(open+step/10)
 const ids=new Set(points.map(p=>p.id))
 assert.ok(queue.every(p=>!ids.has(p.id)))
 for(const p of points)if(p.moving){
  moving+=p.n
  if(p.lane){onLane+=p.n;branches.add(p.lane)}
 }
}
assert.ok(onLane/moving>.90&&branches.size>=5)
assert.ok(branches.has('entry-1')&&branches.has('entry-2'))
const {validateLanes,withLanes,saveLanes,loadLanes,laneRouting}=mod.exports
const edit=changes=>lanes.map(l=>({...l,...changes[l.id]}))
const config=edit({'entry-1':{direction:'forward'},'entry-2':{direction:'reverse'},promenade:{direction:'closed'}})
assert.equal(validateLanes(edit({'entry-1':{direction:'closed'}}),layout),'')
assert.ok(validateLanes(edit({'entry-1':{direction:'closed'},'entry-2':{direction:'closed'}}),layout))
assert.ok(validateLanes(edit({promenade:{points:[layout.door,[1e7,0]]}}),layout))
assert.equal(validateLanes(config,layout),'')
const diverted=withLanes(initial,geometry,layout,config)
const from={point:diverted.door,node:diverted.entrances[0].node.index,zone:4,gate:0}
const to={point:diverted.graph.stages[0].p,zone:0}
const route=laneRouting(diverted).route(from,to,4,open)
assert.ok(!route.lanes.includes('promenade')&&route.lanes.includes('east'))
const router=laneRouting(layout)
const direct=router.route(from,to,4,open)
assert.ok(direct.lanes.includes('promenade')&&direct.length<route.length)
router.reserve(direct,open,5000)
assert.ok(router.route(from,to,4,open).lanes.includes('east'))
const splitSite=crowdMotion(forecast({event:{...event,day1:450},shows,day:0,slots:zoneNames(initial)}),diverted)
assert.ok(splitSite.tracks.every(t=>t.parent!=null||t.stops[0].gate===0))
assert.ok(splitSite.tracks.every(t=>t.children||t.stops.at(-1).gate===1))
assert.ok(splitSite.tracks.every(t=>t.stops.every(s=>!s.leg?.lanes.includes('promenade'))))
const brief={event:{...event,day1:450,close:'17:15'},shows,day:0,slots:zoneNames(initial)}
const shortRun=forecast(brief)
const base=prepareCrowd(initial,geometry,shortRun)
assert.equal(base.layout,layout)
assert.notEqual(base.motion,motion)
const timeline=preparedEvents(shortRun,base.motion)
const repeat=forecast(brief)
assert.equal(preparedEvents(repeat,prepareCrowd(initial,geometry,repeat).motion),timeline)
const rainy=forecast({...brief,weather:[{minute:960,kind:'rain',temp:16}]})
const wet=prepareCrowd(initial,geometry,rainy)
assert.notEqual(wet.motion,base.motion)
const altered=forecast({...brief,weather:[{minute:960,kind:'rain',temp:16}],shows:[{id:'early',day:0,s:0,name:'Concert',start:965,end:995,score:4}]})
assert.notEqual(prepareCrowd(initial,geometry,altered).motion,wet.motion)
const beforeEdit=prepareCrowd(initial,geometry,shortRun)
saveLanes(initial,geometry,config)
const afterEdit=prepareCrowd(initial,geometry,shortRun)
assert.notEqual(afterEdit.layout,beforeEdit.layout)
assert.notEqual(afterEdit.motion,beforeEdit.motion)
assert.deepEqual(afterEdit.motion.lanes,config)
console.log('OK: reuse across pages, fresh routes on forecast and lane edits')
assert.deepEqual(loadLanes(initial,geometry),config)
console.log('OK: opening, queue separation, local counts, aisle usage, congestion rerouting, gate directions and road closures')
