import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

// Bundle the same extensionless modules as the browser, without writing dist.
const script=buildSync({entryPoints:['src/festival/forecast.js'],platform:'node',bundle:true,format:'cjs',write:false})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {forecast,frameAt,weatherComparison}=mod.exports
const event={open:'16:00',close:'05:00',day1:'69000',day2:'82000',day3:'74000'}
const slots=['Main','Rock','Dance','Bar','Gate','Path']
const shows=[
 {id:'a',day:1,s:0,name:'A',start:1260,end:1380,score:5},
 {id:'b',day:1,s:1,name:'B',start:1260,end:1380,score:2},
 {id:'c',day:0,s:2,name:'C',start:1260,end:1380,score:5},
 {id:'d',day:1,s:2,name:'D',start:null,end:null,score:5}
]
const trains=[
 {id:'out',day:1,time:'01:50',direction:'departure',people:680},
 {id:'in',day:1,time:'18:35',direction:'arrival',people:740},
 {id:'other',day:0,time:'17:20',direction:'arrival',people:530},
 {id:'early',day:1,time:'11:30',direction:'arrival',people:820}
]
const run=(options={})=>forecast({event,slots,shows,trains,day:1,...options})
const at=(result,minute)=>result.frames.find(f=>f.minute===minute)
const sum=(result,key)=>result.frames.reduce((a,f)=>a+f[key],0)
function balanced(result){
 let previous=0
 assert.equal(result.frames[0].total,0)
 assert.equal(result.frames[0].entering,0)
 for(const f of result.frames){
  assert.equal(f.total,previous+f.entering-f.leaving)
  assert.ok(f.total>=0&&f.total<=result.attendance)
  assert.equal(f.entering,f.entryBuckets.reduce((sum,n)=>sum+n,0))
  assert.ok(f.entryBuckets.every(n=>n>=0))
  assert.ok(f.zones.every(z=>Number.isSafeInteger(z.n)&&z.n>=0&&Math.abs(z.v-100*z.n/z.cap)<1))
  for(const threshold of [80,100])assert.ok(f.zones.every(z=>(z.v>=threshold)===(z.n*100>=threshold*z.cap)))
  assert.ok(f.zones.reduce((n,z)=>n+z.n,0)<=f.total)
  const mapped=i=>f.zones.some(z=>z.index===i)
  assert.ok(f.flows.every(r=>mapped(r.from)&&mapped(r.to)&&r.from!==r.to&&r.n>0))
  previous=f.total
 }
 assert.equal(previous,0)
 assert.equal(sum(result,'entering'),result.attendance)
 assert.equal(sum(result,'leaving'),result.attendance)
}

const dry=run(),friday=run({day:0}),noRail=run({trains:[]})
assert.deepEqual(dry,run())
assert.equal(dry.frames.length,157)
assert.equal(dry.frames[0].minute,960)
assert.equal(dry.frames.at(-1).minute,1740)
assert.equal(dry.attendance,82000)
assert.equal(friday.attendance,69000)
assert.equal(at(friday,1320).zones[2].show.id,'c')
assert.equal(at(dry,1320).zones[2].n,0)
assert.deepEqual(dry.trains.map(t=>[t.id,t.minute,t.start,t.end]),[['early',690,688,691],['in',1115,1113,1116],['out',1550,1548,1551]])
assert.ok(dry.trains.every(t=>!('people' in t)&&!('direction' in t)))
assert.deepEqual(dry,run({trains:trains.map(t=>({...t,people:90000,direction:'arrival'}))}))
assert.ok(at(dry,1120).entering<at(noRail,1120).entering)
assert.ok(at(dry,1125).entering>at(noRail,1125).entering)
assert.equal(at(dry,1135).total,at(noRail,1135).total)
assert.deepEqual(at(dry,1115),at(noRail,1115))
assert.ok(at(dry,1250).flows.some(f=>f.from===5&&f.to===0))
assert.ok(at(dry,1385).flows.some(f=>f.from===0&&f.to===5))
assert.ok(at(dry,1320).zones[0].n>at(dry,1320).zones[1].n)
const measured=run({shows:[{...shows[0],pop:{score:10}},shows[1]]})
assert.ok(at(measured,1320).zones[0].n<at(measured,1320).zones[1].n)
const tied=run({shows:[shows[0],{...shows[1],score:5}]})
assert.equal(at(tied,1320).zones[0].n,at(tied,1320).zones[1].n)
const late=run({shows:[...shows,{id:'e',name:'E',day:1,s:0,start:1470,end:1620,score:5}]})
assert.ok(at(late,1510).total>at(dry,1510).total)

// Saturday's main-stage sequence, isolated from other stages. Compare
// shares so changes to the gate queue cannot mask a changeover dip.
const consecutive=run({trains:[],shows:[
 [1170,1260,3],[1275,1395,5],[1395,1410,4],[1410,1500,4],[1515,1620,4]
].map(([start,end,score],i)=>({...shows[0],id:String(i),start,end,score,kind:i===2?'event':'artist'}))})
const share=t=>{
 const f=at(consecutive,t)
 return f.zones[0].n/(f.total-f.zones[4].n)
}
// New fans join gradually across the full approach to the headliner.
for(let t=1235;t<=1280;t+=5){
 const gain=share(t)-share(t-5)
 assert.ok(gain>0&&gain<.11)
}
// The audience disperses gradually through the short drone interlude.
for(let t=1395;t<=1415;t+=5){
 const loss=share(t-5)-share(t)
 assert.ok(loss>0&&loss<.16)
}
// Two equally attractive sets retain their shared audience over a short
// break. After the last set, everyone can still disperse within 25 min.
for(let t=1500;t<=1520;t+=5)assert.ok(Math.abs(share(t)-share(1495))<.001)
assert.ok(share(1630)>0&&share(1630)<share(1620))
assert.equal(share(1645),0)
balanced(consecutive)

const wet=run({weather:[{minute:1320,kind:'rain',temp:18}]}),hot=run({weather:[{minute:1320,kind:'heat',temp:36}]})
assert.deepEqual(at(wet,1315),at(dry,1315))
assert.ok(at(wet,1350).total<at(dry,1350).total)
assert.ok(at(wet,1350).zones[0].n<at(dry,1350).zones[0].n)
assert.ok(at(wet,1320).zones[5].n>at(dry,1320).zones[5].n)
assert.ok(at(hot,1350).zones[3].n>at(dry,1350).zones[3].n)
// Same concert, rail timetable and tickets. Only the hour of weather changes.
const weatherFor=(kind,temp)=>[{minute:1260,kind,temp},{minute:1320,kind:'clear',temp:25}]
const hour=(kind,temp)=>run({weather:weatherFor(kind,temp)})
const drizzle=hour('rain',20),warm=hour('heat',33),severeHeat=hour('heat',39),storm=hour('storm',18)
for(const result of [drizzle,warm,severeHeat,storm]){
 balanced(result)
 assert.deepEqual(at(result,1255),at(dry,1255))
 assert.equal(at(result,1260).total,at(dry,1260).total)
}
for(const mild of [drizzle,warm]){
 assert.equal(mild.attendance,dry.attendance)
 assert.ok(at(mild,1315).total>.98*at(dry,1315).total)
 assert.ok(at(mild,1315).zones[0].n>.95*at(dry,1315).zones[0].n)
}
for(const severe of [severeHeat,storm]){
 assert.ok(at(severe,1315).total<.94*at(dry,1315).total)
 assert.ok(at(severe,1315).zones[0].n<.75*at(dry,1315).zones[0].n)
 assert.ok(at(severe,1345).zones[0].n>at(severe,1315).zones[0].n)
}
const fullStorm=run({weather:[{minute:960,kind:'storm',temp:17}]})
balanced(fullStorm)
assert.ok(fullStorm.attendance<.9*dry.attendance&&fullStorm.attendance>.7*dry.attendance)
assert.equal(fullStorm.plannedAttendance,dry.attendance)
const preview=weatherComparison({event,slots,shows,trains,day:1,weather:weatherFor('storm',18)},[],1260,1320)
assert.ok(preview.site< -3&&preview.stages< -25)
assert.deepEqual(weatherComparison({event,slots,shows:[],trains,day:1,weather:[]},[],1260,1320),{site:0,stages:null})

const shifted=run({variant:0}),extra=run({variant:1}),rain=run({variant:2}),staggered=run({variant:3})
assert.equal(shifted.shifted.start,1275)
assert.equal(shows[1].start,1260)
assert.equal(extra.attendance,98400)
assert.equal(at(rain,1320).weather.kind,'rain')
assert.deepEqual(at(rain,1315),at(dry,1315))
assert.ok(at(staggered,965).entering<at(dry,965).entering)

const partial=run({slots:['Main',null,null,null,null,'Path']})
assert.deepEqual(at(partial,1320).zones.map(z=>z.index),[0,5])
const short=run({event:{...event,open:'23:53',close:'00:05'},shows:[],slots:[]})
assert.deepEqual(short.frames.map(f=>f.minute),[1433,1438,1443,1445])
assert.deepEqual(short.frames[1].zones,[])
assert.equal(frameAt(short,null),short.frames[0])
assert.equal(frameAt(short,1444).total,Math.round(short.frames[2].total/2))
assert.equal(frameAt(short,1480),short.frames.at(-1))
const offset=run({shows:[{...shows[0],start:1263,end:1382}, {...shows[1],s:0,start:1382,end:1410}]})
assert.equal(frameAt(offset,1381).zones[0].show.id,'a')
assert.equal(frameAt(offset,1382).zones[0].show.id,'b')
for(let minute=dry.open;minute<=dry.close;minute++){
 const f=frameAt(dry,minute)
 assert.equal(f.minute,minute)
 assert.ok(f.zones.every(z=>z.n>=0&&Number.isInteger(z.n)))
 assert.ok(f.zones.reduce((n,z)=>n+z.n,0)<=f.total)
}
const tiny=run({event:{...event,day2:'57'},weather:[{minute:960,kind:'storm',temp:16}]})
for(const result of [dry,friday,noRail,measured,tied,late,wet,hot,shifted,extra,rain,staggered,partial,short,tiny])balanced(result)
console.log('OK: daily crowd forecast, artist and barrier queues, weather, site coverage, scenarios and conservation')
