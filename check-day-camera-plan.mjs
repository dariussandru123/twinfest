import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const script=buildSync({
 stdin:{contents:`
  export {dayCameraPlan} from './src/festival/day-camera-plan'
  export {forecast} from './src/festival/forecast'
  export {initialWeather} from './src/festival/conditions'
  export {loadTrains} from './src/festival/trains.js'
  export {zoneNames} from './src/festival/plan'
  export {initial,validate} from './src/geo'
 `,resolveDir:process.cwd()},
 platform:'node',bundle:true,format:'cjs',loader:{'.geojson':'json'},write:false
})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {dayCameraPlan,forecast,initialWeather,loadTrains,zoneNames,initial,validate}=mod.exports
const plan=validate(initial),slots=zoneNames(plan)
const event={open:'16:00',close:'05:00',day1:'69000',day2:'82000',day3:'74000'}
const shows=[
 {id:'a',day:0,s:0,name:'Main',start:1260,end:1380,score:1,pop:{score:98}},
 {id:'b',day:0,s:1,name:'Rock',start:1260,end:1380,score:3},
 {id:'c',day:0,s:2,name:'Show',start:1435,end:1450,score:4,kind:'event'},
 {id:'d',day:1,s:2,name:'Tomorrow',start:1260,end:1380,score:5},
 {id:'e',day:0,s:2,name:'Unplaced',start:null,end:null,score:5}
]
const forecasts=initialWeather(),trains=loadTrains()
const run=(options={})=>dayCameraPlan({event,plan,slots,shows,forecasts,trains,...options})
const result=run(),{frames}=result
const at=(time,r=result)=>r.frames.find(f=>f.time===time)
const sum=(list,key)=>list.reduce((n,f)=>n+f[key],0)
assert.equal(result.open,960)
assert.equal(result.close,1740)
assert.equal(result.attendance,69000)
assert.deepEqual(frames.map(f=>f.minute),Array.from({length:40},(_,i)=>960+20*i))
assert.equal(at('00:00').minute,1440)
assert.equal(at('16:00').total,0)
assert.equal(at('05:00').total,0)
assert.equal(sum(frames,'entering'),result.attendance)
assert.equal(sum(frames,'leaving'),result.attendance)

const source=forecast({event,slots,shows,trains,day:0,weather:forecasts[0]})
for(const [i,f] of frames.entries()){
 const samples=source.frames.filter(s=>s.minute>(frames[i-1]?.minute??-1)&&s.minute<=f.minute)
 assert.equal(f.total,samples.at(-1).total)
 for(const key of ['entering','leaving'])assert.equal(f[key],sum(samples,key))
 assert.equal(f.total,(frames[i-1]?.total??0)+f.entering-f.leaving)
 assert.equal(f.zones.length,6)
 assert.equal(f.areas.length,6)
 assert.equal(f.occupancy,Math.round(100*sum(f.zones,'n')/sum(f.zones,'cap')))
 for(const z of f.zones){
  const a=f.areas[z.index]
  assert.equal(a.name,slots[z.index])
  assert.equal(a.people,z.n)
  assert.equal(a.capacity,z.cap)
  assert.equal(a.position.length,2)
  assert.ok(a.position.every(Number.isFinite))
  assert.deepEqual(a.position,frames[0].areas[z.index].position)
 }
}

assert.deepEqual(at('20:20').acts.map(a=>a.phase),['soon','soon'])
assert.deepEqual(at('21:00').acts.map(a=>[a.stage,a.score,a.phase]),[[0,98,'live'],[1,50,'live']])
assert.ok(at('21:00').zones[0].n>at('21:00').zones[1].n)
assert.deepEqual(at('23:00').acts.map(a=>a.phase),['ended','ended'])
assert.deepEqual(at('00:00').acts,[{stage:2,name:'Show',score:70,start:1435,end:1450,kind:'event',phase:'live'}])
assert.deepEqual(at('00:40').acts,[])
const shifted=run({shows:shows.map(a=>a.id==='a'?{...a,start:1380,end:1435}:a)})
assert.ok(at('21:00',shifted).zones[0].n<at('21:00').zones[0].n)
assert.equal(at('20:00').weather.kind,'rain')
assert.equal(at('22:00').weather.kind,'cloudy')
const clear=run({forecasts:[[{minute:960,kind:'clear',temp:23}]]})
assert.deepEqual(at('20:00',clear).weather,{kind:'clear',temp:23})
// The 20:00 sample covers arrivals from 19:40 to 20:00. Rain starts at
// 20:00, so the first camera interval affected by it ends at 20:20.
assert.equal(at('20:00',clear).entering,at('20:00').entering)
assert.notEqual(at('20:20',clear).entering,at('20:20').entering)
assert.ok(Math.abs(at('20:20').entering/at('20:20',clear).entering-1)<.05)

assert.deepEqual(at('16:40').trains,[{name:trains[0].name,minute:995,start:993,end:996}])
assert.equal(at('02:00').trains[0].minute,1545)
assert.deepEqual(at('05:00').trains,[])
const noRail=run({trains:[]})
assert.ok(noRail.frames.every(f=>!f.trains.length))
assert.ok(at('16:40',noRail).entering>at('16:40').entering)
assert.equal(at('17:00',noRail).total,at('17:00').total)
assert.deepEqual(run({event:{...event,day2:'100'},shows:shows.filter(s=>!s.day),
 trains:trains.filter(t=>!t.day),forecasts:[forecasts[0]]}),result)
assert.equal(run({event:{...event,day1:'10000'}}).attendance,10000)
const short=run({event:{...event,open:'23:53',close:'00:16'}})
assert.deepEqual(short.frames.map(f=>f.time),['23:53','00:13','00:16'])
assert.equal(sum(short.frames,'leaving'),short.attendance)
assert.equal(short.frames.at(-1).total,0)
console.log('Day 1 camera plan OK: 40 frames, GIS, weather, acts, rail and midnight.')
