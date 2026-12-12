import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const script=buildSync({
  stdin:{contents:`export {initial} from './src/geo'
    export {twinGeometry} from './src/festival/twin-geometry'
    export {defaultLanes} from './src/festival/lane-plan'
    export {pedestrianLayout} from './src/festival/pedestrians'
    export {makeEntrance} from './src/festival/entrance'`,resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'cjs',write:false,loader:{'.geojson':'json'}
})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {initial,twinGeometry,defaultLanes,pedestrianLayout,makeEntrance}=mod.exports
const geometry=twinGeometry(initial)
const {project}=geometry
const lanes=defaultLanes(initial,geometry)
const plan={...initial,features:initial.features.filter(f=>
  f.properties.kind!=='walkable_slow'&&f.properties.surface!=='terasă')}
const layout=pedestrianLayout(plan,project)
const open=960
for(const [index,id] of ['nib-156','nib-008'].entries()){
  const inside=lanes.find(l=>l.gate===index).points[1]
  const gate=plan.features.find(f=>f.properties.id===id)
  const [a,b]=gate.geometry.coordinates.map(project)
  const {width,crossing,queue}=makeEntrance(gate,project,layout,inside)
  const x=b[0]-a[0],y=b[1]-a[1]
  const side=([u,v])=>(x*(v-a[1])-y*(u-a[0]))/width
  assert.ok(Math.abs(width-gate.properties.width_m)<.1)
  const offsets=[]
  const arrivals=Array.from({length:240},(_,id)=>{
    const point=crossing(id)
    assert.deepEqual(point,crossing(id))
    assert.ok(layout.walkable(...point)&&Math.abs(side(point))<1e-8)
    assert.ok(layout.walk(point,inside).length>=2)
    offsets.push(Math.hypot(point[0]-a[0],point[1]-a[1]))
    return {id,n:4+id%10,enter:open+(id+.5)/30,stops:[{point}]}
  })
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>.8*width)
  const first=queue(arrivals,open,open)
  assert.ok(first.length>24)
  const priorDistance=new Map()
  for(let tick=0;tick<800;tick++){
    const t=open+tick/100
    for(const p of queue(arrivals,t,open)){
      const {stops,enter,n}=arrivals[p.id]
      assert.equal(p.n,n)
      assert.ok(t<enter&&p.alpha>0&&p.alpha<=1)
      assert.ok(layout.walkable(p.x,p.y))
      assert.ok(side([p.x,p.y])*side(inside)<0,'Queue must remain outside')
      const [u,v]=stops[0].point,d=Math.hypot(p.x-u,p.y-v)
      const before=priorDistance.get(p.id)
      if(before!=null)assert.ok(d<before&&before-d<.41)
      priorDistance.set(p.id,d)
    }
  }
  for(const {id,enter,stops} of arrivals){
    const last=queue(arrivals,enter-1e-6,open).find(p=>p.id===id)
    assert.ok(last&&Math.hypot(last.x-stops[0].point[0],last.y-stops[0].point[1])<.001)
    assert.ok(!queue(arrivals,enter,open).some(p=>p.id===id))
  }
  assert.deepEqual(queue(arrivals,open+8,open),[])
  assert.deepEqual(queue(arrivals,open,open),first)
}
// An unmapped exterior at a secondary gate must not move admissions to
// the main gate or draw a queue through a barrier.
const boundary=makeEntrance({geometry:{type:'LineString',coordinates:[[0,0],[12,0]]}},p=>p,
  {door:[35,55],walkable:(x,y)=>y>=0,walk:(a,b)=>[a,b]},[6,10])
const p=boundary.crossing(3)
assert.ok(p[0]>0&&p[0]<12&&p[1]===0)
assert.deepEqual(boundary.queue([{id:3,n:5,enter:open+.5,stops:[{point:p}]}],open,open),[])
console.log('OK: both GIS entrances, queue approach on walkable ground, crossing continuity and replay')
