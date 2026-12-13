import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const script=buildSync({
 stdin:{contents:`export {initial} from './src/geo'
   export {crowdLayout,twinGeometry} from './src/festival/twin-geometry'
   export {pedestrianLayout} from './src/festival/pedestrians'
   export {capacities} from './src/festival/monitoring'`,resolveDir:process.cwd()},
 platform:'node',bundle:true,format:'cjs',write:false,loader:{'.geojson':'json'}
})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {initial,twinGeometry,crowdLayout,pedestrianLayout,capacities}=mod.exports
const geometry=twinGeometry(initial)
const buildStart=performance.now()
const demo=crowdLayout(initial,geometry)
const buildTime=performance.now()-buildStart
assert.ok(Math.hypot(...demo.door.map((v,i)=>v-geometry.landmarks[4][i]))<2)
for(let i=0;i<6;i++){
 assert.ok(demo.connected(i))
 assert.ok(Number.isFinite(demo.areas[i])&&demo.areas[i]>0,'Missing walkable area for live zone '+i)
 assert.equal(demo.clouds[i].length,Math.ceil(capacities[i]/3))
 for(let j=0;j<i;j++){
  assert.ok(demo.route(i,j).length>=2)
  assert.deepEqual(demo.route(i,j),demo.route(j,i).slice().reverse())
 }
}
const samples=[...demo.clouds,demo.common,[demo.door]]
const distance=([x,y],[u,v])=>Math.hypot(u-x,v-y)
// A growing crowd should fill the public side, near spots first. Check
// minimum spacing with small spatial bins, including neighbouring stages.
const groups=new Map()
const audiences=[0,1,2].map(i=>demo.audience(i))
for(const [i,places] of audiences.entries()){
 assert.ok(places.length>[1500,300,600][i])
 assert.equal(places,demo.audience(i))
 const stage=geometry.landmarks[i],quarter=Math.floor(places.length/4)
 const mean=rows=>rows.reduce((s,p)=>s+distance(p,stage),0)/rows.length
 assert.ok(mean(places.slice(0,quarter))<mean(places.slice(-quarter))*.6)
 for(const [j,p] of places.entries()){
  assert.ok(demo.walkable(...p))
  if(j%25===0)assert.ok(demo.walk(demo.door,p).length>=2)
  const key=Math.floor(p[0]/3)*10000+Math.floor(p[1]/3)
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
   for(const q of groups.get(key+x*10000+y)||[])assert.ok(distance(p,q)>[2.3,1.3,2.1][i])
  }
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(p)
 }
}
assert.deepEqual(new Set(demo.services.map(s=>s.kind)),new Set(['bar','toilet','food','chill','topup','shop','desk']))
assert.equal(new Set(demo.services.map(s=>s.placeId)).size,demo.services.length)
assert.ok(demo.services.length>=186)
assert.equal(demo.facilities.length,demo.services.length)
for(const s of demo.services){
 assert.ok(s.placeId&&s.name&&!/VIP|tehnic|backstage/i.test(s.name))
 if(/top-up/i.test(s.name))assert.equal(s.kind,'topup')
 assert.ok(demo.walkable(...s.point)&&demo.walk(demo.door,s.point).length>=2)
}
assert.ok(geometry.landmarks.slice(0,3).every(p=>!demo.walkable(...p)))
assert.ok(!demo.walkable(1e6,1e6))
console.log('OK: '+audiences.map(list=>list.length).join('/')+' audience positions and '+demo.services.length+' public amenities. Layout built in '+buildTime.toFixed(1)+' ms')
// Time only the short walk lookup. Avoid a wall-clock assertion on shared
// machines. Validate every segment separately through the full path API.
const moves=Array.from({length:5000},(_,i)=>{
 const a=samples[i%7],b=samples[(i>>4)%8]
 return [a[3799*i%a.length],b[843*i%b.length],3+i%23,i]
})
const start=performance.now()
const nearby=moves.map(([p,q,n,i])=>demo.nearby(p,q,n,i))
const ms=performance.now()-start
let full=0
for(const [i,dest] of nearby.entries()){
 const [from,toward,n]=moves[i]
 assert.deepEqual(dest,demo.nearby(from,toward,n,i))
 assert.equal(demo.walk(from,dest).length,2)
 const d=distance(from,dest)
 assert.ok(d<=n+1e-8)
 if(d>n-1e-8)full++
}
assert.ok(full>.8*moves.length)
console.log('OK: '+moves.length+' deterministic short walks in '+ms.toFixed(1)+' ms')
for(let i=0;i<1000;i++){
 const a=samples[i%8],b=samples[(i>>4)%8]
 const from=a[(3799*i)%a.length],to=b[(843*i+4)%b.length]
 const path=demo.walk(from,to)
 assert.ok(path.length>=2)
 assert.deepEqual(path[0],from)
 assert.deepEqual(path.at(-1),to)
 assert.ok(path.every(p=>p.every(Number.isFinite)))
 const midway=path[0].map((v,j)=>(v+path[1][j])/2)
 assert.deepEqual(demo.walk(midway,to)[0],midway)
}

// Synthetic metre grid. A stage, a building and a hole in the ground mask
// must all stay clear, even where scattered points are jittered within cells.
const box=(x,y,u,v)=>[[x,y],[u,y],[u,v],[x,v],[x,y]]
const polygon=(kind,...rings)=>({properties:{kind,id:kind},geometry:{type:'Polygon',coordinates:rings}})
const site=polygon('zone',box(0,0,100,100),box(60,5,74,60))
const stage=polygon('stage',box(14,48,20,52))
const gate={properties:{id:'gate',kind:'exit'},geometry:{type:'LineString',coordinates:[[92,46],[92,54]]}}
const layout=wall=>pedestrianLayout({features:[site,stage,gate,wall]},p=>p)
const obstacle=polygon('obstacle',box(38,20,56,85))
const test=layout(obstacle)
const valid=([x,y])=>x>=0&&y>=0&&x<=100&&y<=100&&
 !(x>14&&x<20&&y>48&&y<52)&&!(x>38&&x<56&&y>20&&y<85)&&!(x>60&&x<74&&y>5&&y<60)
assert.ok(test.clouds[0].length&&test.clouds[4].length)
assert.ok(test.clouds.every(cloud=>cloud.every(valid)))
assert.ok(test.common.length&&test.common.every(valid))
assert.deepEqual(test.clouds,layout(obstacle).clouds)
assert.ok(test.audience(0).length>0&&test.audience(0).every(valid))
assert.deepEqual(test.audience(0),layout(obstacle).audience(0))
assert.ok(test.walkable(23,66)&&!test.walkable(42,32)&&!test.walkable(68,23))
assert.deepEqual(test.door,[92,50])
assert.ok(test.connected(0))
assert.ok(test.route(4,0).length>2)
function assertWalkable(route){
 assert.ok(route.length>=2)
 for(let i=1;i<route.length;i++){
  const [x,y]=route[i-1],[u,v]=route[i]
  for(let k=0;k<=200;k++)assert.ok(valid([x+(u-x)*k/200,y+(v-y)*k/200]))
 }
}
assertWalkable(test.route(4,0))
const open=[12,10],toward=[40,10]
const destinations=Array.from({length:24},(_,i)=>test.nearby(open,toward,12,i))
assert.ok(new Set(destinations.map(p=>p.join())).size>20)
for(const dest of destinations){
 assert.ok(dest[0]>open[0]+11&&Math.abs(distance(open,dest)-12)<1e-8)
 assertWalkable([open,dest])
}
for(const [from,goal] of [[[29,41],[62,41]],[[80,35],[50,35]],[[10,50],[30,50]]]){
 for(let i=0;i<32;i++){
  const dest=test.nearby(from,goal,25,i)
  assert.ok(distance(from,dest)>1)
  assertWalkable([from,dest])
  assert.equal(test.walk(from,dest).length,2)
 }
}
assert.deepEqual(test.nearby(open,toward,0,81),open)
const enclosed=pedestrianLayout({features:[polygon('zone',box(0,0,2,2))]},p=>p)
assert.deepEqual(enclosed.nearby([1,1],[60,0],25,0),[1,1])
for(let i=0;i<100;i++){
 const p=test.clouds[0][i],q=test.common[i%test.common.length]
 assertWalkable(test.walk(test.door,p))
 assertWalkable(test.walk(p,q))
 assertWalkable(test.walk(q,test.door))
}
const divided=layout(polygon('obstacle',box(38,0,56,100)))
assert.deepEqual(divided.route(4,0),[])
assert.deepEqual(divided.audience(0),[])
assert.ok(!divided.connected(0)&&divided.connected(4))
assert.ok(divided.common.length&&divided.common.every(p=>p[0]>=56))
assert.deepEqual(divided.walk(divided.door,divided.clouds[0][0]),[])
assert.deepEqual(test.walk(test.door,[40,34]),[]) // building
assert.deepEqual(test.walk(test.door,[65,30]),[]) // hole
const staff=polygon('service',box(79,35,87,42))
staff.properties.name='Tehnic'
const stall=polygon('food',box(78,73,86,79))
const separated=pedestrianLayout({features:[site,gate,staff,stall,polygon('toilet',box(5,15,12,25)),
 polygon('obstacle',box(38,0,56,100))]},p=>p)
assert.deepEqual(separated.services.map(s=>s.kind),['food'])
const [sx,sy]=separated.services[0].point
assert.ok(separated.walkable(sx,sy)&&!(sx>=78&&sx<=86&&sy>=73&&sy<=79))
assert.ok(distance([82,76],[sx,sy])<9)
const noGate=pedestrianLayout({features:[site,stage]},p=>p)
assert.equal(noGate.door,null)
assert.deepEqual(noGate.audience(0),[])
assert.ok(!noGate.connected(0))
assert.deepEqual(noGate.walk(noGate.door,noGate.clouds[0][0]),[])
assert.ok(pedestrianLayout({features:[stage]},p=>p).clouds.every(c=>!c.length))
console.log('OK: GIS crowd samples, walking between arbitrary points, obstacles, missing and disconnected entrances')
