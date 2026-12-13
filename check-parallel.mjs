import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'
import {createCanvas} from '@napi-rs/canvas'
import {Worker} from 'node:worker_threads'
import {once} from 'node:events'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

const js=buildSync({stdin:{contents:`
 export * from './src/festival/parallel'
 export * from './src/festival/parallel-runner'
 export * from './src/festival/analytics'
 export {forecast} from './src/festival/forecast'
 export {demoLineup,UI} from './src/festival/ui'
 export {clash,fromDemo} from './src/festival/lineup'
 export {defaultEvent} from './src/festival/event-defaults'
 export {initialWeather} from './src/festival/conditions'
 export {loadTrains} from './src/festival/trains.js'
`,resolveDir:process.cwd(),loader:'jsx'},platform:'node',bundle:true,loader:{'.geojson':'json','.css':'empty'},write:false,packages:'external',format:'cjs'})
const mod={exports:{}}
new Function('require','module','exports',js.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const api=mod.exports
const slots=['Main','Rock','Dance','Bar','Gate','Lane']
const shows=api.fromDemo(api.demoLineup)
const options={event:api.defaultEvent,day:0,shows,slots,weather:api.initialWeather()[0],trains:api.loadTrains(),limit:24,spread:30,varyWeather:true,seed:1}
// Both the normal page and the old report route mount this component.
const opening=renderToStaticMarkup(React.createElement(api.UI.Provider,{value:{
 ...options,simDay:0,stages:slots.slice(0,3),forecasts:api.initialWeather()
}},React.createElement(api.ParallelSimulations)))
assert.match(opening,/aria-pressed="true"[^>]*>.*?Vezi simulările.*?disabled="".*?Compară programele.*?disabled="".*?Rezultate/s)
assert.match(opening,/type="submit"[^>]*>.*?Start<\/button>/s)
assert.match(opening,/216 simulări/)
assert.doesNotMatch(opening,/Testăm programele|<canvas|Orele propuse|Vezi rezultatele|Simulare nouă/)
const saved=structuredClone(options)
const exp=api.experiment(options)
const {programs,context}=exp
assert.equal(programs.length,24)
assert.equal(context.cases.length,9)
assert.deepEqual(context.cases.map(c=>c.planned),[48300,69000,89700,48300,69000,89700,48300,69000,89700])
assert.deepEqual(programs,api.experiment(options).programs)
assert.notDeepEqual(programs,api.experiment({...options,seed:2}).programs)
for(const day of [0,1,2]){
 const {programs,open,close}=api.experiment({...options,day,limit:36})
 assert.equal(programs.length,36)
 assert.equal(new Set(programs.map(p=>p.shows.map(s=>s.start).join(','))).size,36)
 for(const program of programs){
  assert.equal(program.shows.length,shows.filter(s=>s.day===day).length)
  for(const s of program.shows){
   const initial=shows.find(a=>a.id===s.id)
   assert.equal(s.s,initial.s)
   assert.equal(s.day,day)
   assert.ok(s.start>=open&&s.end<=close)
   assert.equal(s.end-s.start,initial.end-initial.start)
   assert.ok(!api.clash(program.shows,s))
   if(s.kind==='event')assert.deepEqual(s,initial)
  }
 }
}
const results=await new Promise((resolve,reject)=>api.runExperiment(exp,()=>{},resolve,reject))
const {rows,best,base,order}=results
assert.equal(rows.flatMap(r=>r.trials).length,216)
assert.deepEqual(base.trials[1],api.measure(api.forecast(options)))
assert.notDeepEqual(base.trials[1].trace,base.trials[4].trace)
assert.notDeepEqual(base.trials[1].trace,base.trials[7].trace)
assert.ok(best.avg<base.avg)
assert.equal(best.avg,Math.min(...rows.map(r=>r.avg)))
const peakWinner=api.rankPrograms(rows,true).best
assert.equal(peakWinner.max,Math.min(...rows.map(r=>r.max)))
assert.notEqual(peakWinner.id,best.id)
assert.equal(peakWinner.extreme.peak.v,peakWinner.max)
assert.ok(order.every((r,i)=>!i||r.avg>=order[i-1].avg))
for(const row of rows){
 assert.equal(row.avg,row.trials.reduce((n,t)=>n+t.full,0)/9)
 for(const t of row.trials){
  assert.equal(t.trace.length,157)
  assert.equal(t.busiest.length,t.trace.length)
  assert.equal(t.busiest[0],null)
  assert.equal(t.busiest[(t.peak.minute-exp.open)/5],t.peak.index)
  assert.equal(t.peak.v,Math.max(...t.trace))
  assert.equal(t.full,t.trace.filter(v=>v>=100).length*5)
  assert.ok(t.publicPeak<=t.attendance)
 }
}
assert.deepEqual(saved,options)
const partial=api.measure({frames:[0,5,8].map(minute=>({minute,total:30,zones:[0,1].map(index=>({index,n:15,v:150,cap:10}))}))})
assert.equal(partial.full,8)
const single={...options,spread:0,varyWeather:false,shows:[{...shows[0],start:960,end:1740}]}
const fixed=api.experiment(single)
assert.equal(fixed.programs.length,1)
assert.equal(fixed.context.cases.length,1)
assert.ok(api.experiment({...single,shows:[]}).error)
assert.ok(api.experiment({...single,slots:[]}).error)
assert.ok(api.experiment({...options,shows:[...single.shows,shows[1]]}).error)
assert.equal(api.summarize(programs.slice(0,2),[base.trials,base.trials]).best.id,0)

// The bundled browser worker must agree with the cooperative local path.
const workerScript=buildSync({entryPoints:['src/festival/parallel-worker.js'],minify:true,bundle:true,write:false,format:'iife'}).outputFiles[0].text
const worker=new Worker(`
 const {parentPort}=require('node:worker_threads')
 global.self={postMessage:msg=>parentPort.postMessage(msg)};
 ${workerScript}
 parentPort.on('message',data=>self.onmessage({data}))
`,{eval:true})
try{
 const reply=once(worker,'message')
 worker.postMessage({context,programs:[programs[best.id]]})
 const [message]=await reply
 assert.equal(message.id,best.id)
 assert.deepEqual(message.trials,best.trials)
}finally{await worker.terminate()}

const render=(component,props={})=>renderToStaticMarkup(React.createElement(component,{exp,results,stages:slots.slice(0,3),...props}))
const wall=render(api.Wall)
assert.equal((wall.match(/<canvas/g)||[]).length,24)
const summary=render(api.Findings)
assert.match(summary,/Orele propuse/)
assert.match(summary,/Ora actuală.*Ora propusă/s)
assert.match(summary,/Descarcă CSV/)
assert.match(summary,/Cel mai aglomerat moment/)
assert.match(summary,/persoane nu ar avea loc/)
assert.match(summary,/Cât timp sunt scenele pline/)
assert.match(summary,/Varianta 4/)
assert.match(summary,/data-change="1"/)
assert.doesNotMatch(summary,/P05|Durată minimă|Vârf minim|la limită|<table/)
const alternative=render(api.Findings,{byPeak:true})
assert.match(alternative,/Varianta 8/)
assert.match(alternative,/data-change="-1"/)
const ranking=render(api.Ranking,{...results,byPeak:false})
assert.match(ranking,/Toate programele/)
assert.equal((ranking.match(/<tr data-best=/g)||[]).length,24)
assert.match(wall,/Vezi rezultatele/)
assert.match(wall,/69\.000 \(estimare\)/)
const detail=render(api.TrialDetail,{selection:{row:best,initial:2,index:110}})
assert.match(detail,/01:10, a doua zi/)
assert.match(detail,/Programul zilei/)
assert.match(detail,/89\.700/)
const schedule=render(api.TrialDetail,{selection:{row:best,scheduleOnly:true}})
assert.match(schedule,/Început.*Sfârșit/s)
assert.doesNotMatch(schedule,/lab-detail-graph/)
assert.equal((schedule.match(/class="lab-artist"/g)||[]).length,best.shows.length)
const tied=api.summarize(programs.slice(0,2),[base.trials,base.trials])
const unchanged=render(api.Findings,{results:tied})
assert.match(unchanged,/Niciuna dintre variantele testate/)
assert.doesNotMatch(unchanged,/Orele propuse|Cu 0 minute/)
assert.doesNotMatch(wall+summary+detail+ranking+alternative,/NaN|undefined|Infinity/)
const fixedResults=api.summarize(fixed.programs,[api.simulateProgram(fixed.context,fixed.programs[0].shows)])
assert.match(render(api.Findings,{exp:fixed,results:fixedResults}),/Nu există loc pentru alte variante/)
const canvas=createCanvas(180,55)
canvas.clientWidth=180
canvas.clientHeight=55
api.drawGraph(canvas,exp,best.trials[1],results.ceiling)
assert.ok(canvas.getContext('2d').getImageData(0,0,180,55).data.filter((a,i)=>i%4===3&&a>100).length>100)
console.log('OK: 216 parallel trials, schedule constraints, weather, ranking, worker parity, charts and summaries')
