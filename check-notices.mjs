import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const mod={exports:{}}
const script=buildSync({stdin:{resolveDir:process.cwd(),contents:`
  export {showNotices} from './src/festival/show-notices'
  export {forecast} from './src/festival/forecast'
`},platform:'node',bundle:true,format:'cjs',write:false})
new Function('module',script.outputFiles[0].text)(mod)
const {showNotices,forecast}=mod.exports
const headliner={id:'a',s:0,name:'Artist A',start:1275,end:1395,pop:{score:92}}
const acts=[{id:'m',s:0,name:'Ceremonia de deschidere',kind:'event',start:1060,end:1080,score:3},
  headliner,{id:'b',s:1,name:'Artist B',start:1210,end:1300,score:3},
  {id:'c',s:0,name:'Show de drone',kind:'event',start:1395,end:1410,score:4},
  {id:'d',s:2,name:'Artist D',start:1420,end:1500,score:4}]
const result={open:960,close:1740,acts,trains:[{id:'train',name:'T103',time:'01:50',direction:'departure',gateMinute:1520}]}
const sample=(minute,n)=>({minute,entering:0,leaving:0,railIn:0,railOut:0,
  zones:['Center Stage','Scena 01','Scena 02',null,'Intrare','Alee'].flatMap((name,index)=>
    name?[{index,name,n,v:Math.round(n/10)}]:[])})
function notices(minute,n=500,extra={}){
  const prev=sample(Math.floor(minute)-5,400)
  const frame={...sample(minute,n),...extra}
  return showNotices({...result,frames:[prev,frame]},frame)
}

assert.deepEqual(notices(959),[])
assert.match(notices(960,0)[0].text,/Ceremonia de deschidere la 17:40/)
assert.equal(notices(1060)[0].kind,'moment')
const soon=notices(1245.5)[0]
assert.equal(soon.kind,'soon')
assert.match(soon.title,/Headliner · Artist A în 30 min/)
assert.match(soon.text,/îndreaptă spre Center Stage/)
assert.equal(notices(1274.9)[0].key,soon.key)
assert.doesNotMatch(notices(1250,350)[0].text,/îndreaptă/)
assert.match(notices(1275)[0].title,/Artist A · Live/)
const ceremony=notices(1395,320)
assert.equal(ceremony[0].kind,'moment')
assert.match(ceremony[0].text,/retrage/)
assert.equal(ceremony.filter(n=>n.zone===0).length,1)
assert.equal(notices(1440)[0].kind,'live')
assert.equal(notices(1500,120)[0].kind,'end')
assert.ok(!notices(1501,120).some(n=>n.kind==='end'))
assert.ok(!notices(1505,120).some(n=>n.kind==='end'))
assert.doesNotMatch(JSON.stringify(notices(1505,550)),/dispersează/)
assert.equal(notices(1520,400,{railOut:50}).length,0)
assert.equal(notices(1520,400,{railOut:0}).length,0)
assert.equal(notices(1740,0)[0].kind,'exit')
assert.deepEqual(notices(1275,1000,{zones:[]}),[])
assert.equal(notices(1350,1100).find(n=>n.zone===5).kind,'busy')
assert.deepEqual(notices(1245.5)[0],soon)

// Scenario previews must announce the shifted time, not the saved lineup.
const input={event:{open:'16:00',close:'05:00',day1:'20000'},day:0,slots:['Center Stage','Scena 01','Scena 02',null,'Intrare','Alee'],
  shows:[headliner,acts[2]].map(a=>({...a,day:0}))}
const original=forecast(input),shifted=forecast({...input,variant:0})
const noticeAt=(run,minute)=>showNotices(run,run.frames.find(f=>f.minute===minute)).find(n=>n.zone===1)
assert.equal(noticeAt(original,1210).kind,'live')
assert.equal(noticeAt(shifted,1210).kind,'soon')
assert.equal(noticeAt(shifted,1225).kind,'live')
console.log('OK: map notices for opening, artists, arrivals, special moments, dispersal, trains and replay')
