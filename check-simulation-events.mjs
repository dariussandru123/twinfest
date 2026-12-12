import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const source=buildSync({stdin:{resolveDir:process.cwd(),contents:`
 export * from './src/festival/simulation-events'
 export * from './src/festival/conditions'
 export {approachPoints} from './src/festival/rail-map'
 export * from './src/festival/trains.js'
 export * from './src/festival/forecast'
 export {initial} from './src/geo'
 export {twinGeometry} from './src/festival/twin-geometry'
`},write:false,bundle:true,format:'cjs',platform:'node',loader:{'.geojson':'json'}})
const mod={exports:{}}
new Function('module',source.outputFiles[0].text)(mod)
const {simulationEvents,playbackEvents,nextStop,forecast,passage,initial,twinGeometry,closedAt,queueSize,pauseSeconds}=mod.exports
const t={day:0,name:'T101',id:'1',time:'16:35',before:2,after:1}
const day={event:{day1:69000,open:'16:00',close:'05:00'},day:0,slots:['Main','B','C','Bar','Gate','Lane'],
 shows:[{day:0,id:'show',name:'A',s:0,score:5,start:995,end:1070}],
 weather:[{minute:960,kind:'clear',temp:22},{minute:995,kind:'rain',temp:18}],
 trains:[t,{...t,id:'2',time:'16:37'},{...t,id:'3',time:'00:01'},{...t,id:'4',time:'12:00'}]}
const result=forecast(day)
const {timeline}=simulationEvents(result)
assert.equal(pauseSeconds,4)
assert.equal(nextStop(timeline,992.4,992.99),null)
assert.equal(nextStop(timeline,992.9,997)[0].minute,993)
assert.equal(nextStop(timeline,993,994),null)
const simultaneous=nextStop(timeline,994,995)
for(const kind of ['rail','weather','live'])assert.ok(simultaneous.some(e=>e.kind===kind))
assert.equal(nextStop(timeline,994,995),simultaneous)
const {weatherPreset,weatherLevel}=mod.exports
assert.deepEqual(weatherPreset('heat',1020),{kind:'heat',temp:33})
assert.deepEqual(weatherPreset('extreme',1320),{kind:'heat',temp:39})
assert.ok(weatherPreset('rain',1440).temp<weatherPreset('rain',960).temp)
assert.equal(weatherLevel({kind:'heat',temp:38}),'extreme')
const weatherTimeline=simulationEvents(forecast({...day,weather:[
 {minute:960,kind:'heat',temp:33},{minute:1020,kind:'heat',temp:38},
 {minute:1080,kind:'heat',temp:39},{minute:1140,kind:'rain',temp:20},{minute:1200,kind:'storm',temp:17}
]})).timeline
const notice=t=>weatherTimeline.get(t)?.find(n=>n.kind==='weather')
assert.equal(notice(960).pause,false)
assert.match(notice(1020).title,/Caniculă extremă/)
assert.equal(notice(1020).pause,true)
assert.equal(notice(1080),undefined)
assert.equal(notice(1140).pause,false)
assert.equal(notice(1200).pause,true)
assert.equal(closedAt(result.barriers,995).end,998)
assert.equal(closedAt(result.barriers,998),undefined)
assert.equal(timeline.get(998)[0].kind,'clear')
assert.ok(!timeline.get(996)?.some(e=>e.kind==='clear'))
assert.equal(timeline.get(1439)[0].kind,'rail')
assert.equal(timeline.get(1441)[0].kind,'rail')
assert.equal(timeline.get(1442)[0].kind,'clear')
assert.ok(!timeline.has(718))
assert.ok(queueSize(result,997)>queueSize(result,995))
assert.equal(queueSize(result,1030),0)
assert.equal(passage(t).minute,995)
const shape=twinGeometry(initial).rail
assert.equal(shape.crossings.length,2)
assert.ok(shape.point[0]<0&&shape.point[1]<0)
const positions=t=>mod.exports.approachPoints(shape,result,t)
assert.equal(shape.approaches.length,2)
assert.ok(positions(995).some(p=>p.waiting))
assert.ok(positions(997).filter(p=>p.waiting).length>positions(995).filter(p=>p.waiting).length)
for(let t=993;t<998;t+=.01){
 const points=positions(t)
 assert.ok(points.every(p=>Math.abs(p.distance)>6))
 assert.ok(points.every(p=>p.pos.every(Number.isFinite)))
}
assert.ok(positions(998.15).some(p=>Math.abs(p.distance)<6))
assert.deepEqual(positions(995),positions(995))

const motion={countFrame(estimate){
 const minute=estimate.minute
 const v=({961:80,962:99,963:100,964:104,965:75,966:40,967:85})[minute]??0
 return {...estimate,hot:[962,963,964].includes(minute)?[{id:'x',name:'X',sustained:85}]:[],zones:[{index:0,v,name:'A',n:v}]}
}}
const check=simulationEvents(result,motion).timeline
assert.equal(check.get(965)[0].kind,'soon')
assert.deepEqual([...check.keys()].filter(k=>k<970&&check.get(k).some(e=>e.kind==='busy')),[961,963])
assert.equal(check.get(963).length,2)
assert.equal(check.get(961)[0].kind,'busy')
assert.equal(nextStop(check,960,962),null)
assert.equal(nextStop(check,960,964)[0].minute,963)
assert.equal(nextStop(check,963,964),null)
assert.ok(check.get(963).some(e=>e.zone===-1&&!e.pause))
const tick=playbackEvents(check,960,964)
assert.deepEqual(tick.stop.filter(e=>e.pause).map(e=>e.minute),[963])
assert.deepEqual(tick.notices.filter(e=>!e.pause).map(e=>e.minute),[963,961])
assert.deepEqual(playbackEvents(check,963,964).notices,[])
console.log('OK: train crossing geometry, overnight closures, overlapping services, shared stops and pressure changes')
