import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import esbuild from 'esbuild'

const source=`
 export {initial} from './src/geo'
 export {UI} from './src/festival/ui'
 export {allows} from './src/festival/access'
 export {frameInterval} from './src/festival/camera-profile'
 export {Live} from './src/festival/terrain'
 export {Cameras} from './src/festival/camera-view'
 export {createStudio,frameKey} from './src/festival/frame-stream'
 export {photoCells} from './src/festival/photo-geo'
 export {locatedAnalysis,photoSnapshot} from './src/festival/photo-analysis'
 export {zoneNames,projectPlan} from './src/festival/plan'
 export {snapshot} from './src/festival/monitoring'`
const {outputFiles}=esbuild.buildSync({stdin:{contents:source,resolveDir:process.cwd()},
 platform:'node',bundle:true,packages:'external',loader:{'.geojson':'json','.css':'empty'},write:false,format:'cjs'})
const mod={exports:{}}
new Function('require','module','exports',outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const {initial:plan,UI,allows,frameInterval,Live,Cameras,createStudio,frameKey,photoCells,
 locatedAnalysis,photoSnapshot,zoneNames,projectPlan,snapshot}=mod.exports
const slots=zoneNames(plan),monitor=snapshot(0,slots),{id}=monitor.drone
const rgb=frameKey(id,'rgb'),thermal=frameKey(id,'thermal'),period=frameInterval*1000
const calls=[],flush=()=>new Promise(resolve=>setImmediate(resolve))
let time=0,timer,finish
// Simulate different request durations so two exposures overlap briefly.
// The generator and the vision service are both replaced, including the guide.
const studio=createStudio({
 plan,slots,start:0,now:()=>time,makeGuide:()=>'projected-guide',
 later:(callback,delay)=>timer={callback,at:time+delay},cancel:()=>{timer=null},
 request:async frame=>{
  assert.equal(frame.benchmark,undefined,'The backend supplies the original photograph')
  assert.equal(frame.reference,'projected-guide')
  calls.push(frame)
  time+=calls.length===1?2500:500
  return 'mock-frame-'+calls.length
 },
 analyze:async ({scene,source,benchmark,reference})=>{
  assert.equal(benchmark,undefined)
  assert.equal(reference,'projected-guide')
  const cells=photoCells(scene,source,plan)
  const result=locatedAnalysis({aligned:calls.length!==3,photographic:calls.length!==4,
   cells:[{id:1,level:calls.length===1?1:3,confidence:.85},{id:2,level:2,confidence:.69},
    {id:3,level:0,confidence:.7}]},cells)
  if(calls.length===5)return new Promise(resolve=>{finish=()=>resolve(result)})
  time+=100
  return result
 }
})
async function advance(){
 assert.equal(timer?.at,calls.length*period)
 time=timer.at
 timer.callback()
 await flush()
}
const layer=(at=time)=>photoSnapshot(studio.getCaptures(),at)
const last=key=>studio.getSnapshot()[key].history.at(-1)
const rgbRun=studio.begin(id,'rgb',10,'mock')
await flush()
assert.equal(last(rgb).usedBenchmark,true)
assert.equal(layer(2599),null)
assert.deepEqual(layer().points.map(p=>[p.id,p.level]),[[1,1],[3,0]])
assert.equal(layer().expiresAt,2500+period)
assert.equal(layer(2500+period),null)
studio.stop(rgb)
await rgbRun

const run=studio.begin(id,'thermal',10,'mock')
await advance()
assert.equal(calls[1].previous,'mock-frame-1')
assert.equal(layer(time-1).points[0].mode,'rgb')
assert.deepEqual(layer().points.map(p=>[p.source,p.mode,p.level]),[[id,'thermal',3],[id,'thermal',0]])
assert.equal(layer().expiresAt,500+2*period)
assert.equal(layer(layer().expiresAt),null)

// Operators can see the same simulated observations without acquiring the
// administrator's billable camera controls. Never combine both heat layers.
function render(Page,role,photoData=layer()){
 const user={role},can=grant=>allows(user,grant)
 assert.ok(can('live'))
 const value={user,can,active:[],event:plan,plan,monitor,studio,captures:studio.getCaptures(),photoData}
 return renderToStaticMarkup(h(UI.Provider,{value},h(Page)))
}
const [x,y]=projectPlan(plan).project(layer().points[0].point)
for(const role of ['admin','operator']){
 const html=render(Live,role)
 assert.match(html,/aria-pressed="true">Imagini AI/)
 assert.ok(html.includes('translate('+x+' '+y+')'))
 assert.match(html,/Densitate simulată · 2 puncte/)
 assert.match(html,/Dens · încredere 85%/)
 assert.doesNotMatch(html,/url\(#heat/)
 assert.equal(render(Cameras,role).includes('Simulează cadre AI'),role==='admin')
}
assert.match(render(Live,'operator',null),/url\(#heat/)

await advance()
assert.equal(last(thermal).analysis.status,'misaligned')
assert.equal(layer(),null)
const captures=studio.getCaptures()
studio.seek(thermal,0)
assert.equal(studio.getCaptures(),captures)
assert.equal(layer(),null)
assert.equal(layer(period+600).points[0].mode,'thermal')
await advance()
assert.equal(calls[3].previous,null)
assert.equal(last(thermal).analysis.status,'quality')
await advance()
assert.equal(calls[4].previous,null)
assert.equal(last(thermal).analysis.status,'pending')
studio.stop(thermal)
assert.equal(last(thermal).analysis.status,'interrupted')
finish() // A late successful response must not re-publish a cancelled analysis.
await run
assert.equal(studio.getCaptures()[thermal].history.at(-1).analysis.status,'interrupted')
assert.equal(layer(),null)
studio.dispose()
console.log('OK: simulated GIS density, capture times, expiry, switching sensors, rejected frames, cancellation and live roles')
