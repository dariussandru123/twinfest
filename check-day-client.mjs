import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {defaultDayPlan as plan} from './day-defaults.mjs'
import {droneId} from './src/festival/camera-profile.js'

const script=buildSync({entryPoints:['src/festival/day-archive-client.js'],platform:'node',
 bundle:true,format:'cjs',loader:{'.geojson':'json'},write:false})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {readArchive,saveMissing}=mod.exports
const endpoint='/api/day-camera'
const scene={site:{overview:true,nibiru:true}}
const guide='data:image/png;base64,AAAA'
const saved=minute=>({minute,url:endpoint+'/'+minute,dayContext:{minute,day:0},createdAt:1700000000000})
const original={frames:[saved(960),saved(1740)],pending:[980]}
const calls=[],progress=[]
let guides=0,busy=false
function makeGuide(value){
 assert.equal(value,scene)
 guides++
 return guide
}
async function request(url,options){
 assert.equal(url,endpoint)
 assert.equal(options.cache,'no-store')
 assert.equal(busy,false,'Two paid requests are running concurrently')
 busy=true
 await Promise.resolve()
 busy=false
 if(options.method==='GET'){
  assert.equal(options.body,undefined)
  return Response.json(original)
 }
 assert.equal(options.method,'POST')
 assert.equal(options.headers['Content-Type'],'application/json')
 const {minute,frame}=JSON.parse(options.body)
 calls.push(minute)
 const slot=plan.frames.find(f=>f.minute===minute)
 assert.deepEqual(frame,{
  source:{id:droneId,drone:true,zone:null,sector:null},scene,mode:'rgb',
  at:((minute-1350+1440)%1440)*60,count:slot.total,occupancy:slot.occupancy,
  areas:slot.areas,reference:guide,dayContext:{...slot,day:0,open:plan.open,close:plan.close}
 })
 // Another tab may already have saved this slot. Keep the server's metadata.
 return Response.json({frame:saved(minute),cached:minute===1000})
}
const archive=await readArchive(request)
assert.deepEqual(archive,original)
assert.equal(calls.length,0)
const options={plan,scene,archive,request,makeGuide,onProgress:value=>progress.push(value)}
const result=await saveMissing(options)
const missing=plan.frames.slice(2,-1).map(f=>f.minute)
assert.deepEqual(calls,missing)
assert.equal(guides,1)
assert.deepEqual(archive,original)
assert.equal(progress.length,missing.length)
assert.equal(progress[0].frames.length,3)
assert.deepEqual(progress[0].frames[1],saved(1000))
assert.deepEqual(progress.at(-1),result)
assert.deepEqual(result.pending,[980])
assert.deepEqual(result.frames,plan.frames.filter(f=>f.minute!==980).map(f=>saved(f.minute)))
assert.equal(await saveMissing({...options,archive:result}),result)
assert.equal(await saveMissing({...options,shouldStop:()=>true}),archive)
assert.equal(guides,1)
assert.deepEqual(calls,missing)

// Stopping while a POST is in flight must not lose the saved frame.
let stop=false
const stopped=await saveMissing({...options,shouldStop:()=>stop,request:(url,opts)=>{
 stop=true
 return request(url,opts)
}})
assert.deepEqual(stopped.frames,[saved(960),saved(1000),saved(1740)])
assert.equal(calls.length,missing.length+1)

// An ambiguous billable response is reserved. Other failures also stop
// immediately, without retrying the slot or moving on to the next one.
let failures=0
const fail=async()=>{
 failures++
 return Response.json({pending:true,error:'Plată incertă.'},{status:409})
}
await assert.rejects(saveMissing({...options,request:fail}),/Plată incertă/)
assert.equal(failures,1)
assert.deepEqual(progress.at(-1).pending,[980,1000])
const before=progress.length
await assert.rejects(saveMissing({...options,request:async()=>{failures++;throw Error('offline')}}),/Conexiunea/)
await assert.rejects(saveMissing({...options,request:async()=>{failures++;return Response.json({frame:saved(1200)})}}),/incomplet/)
assert.equal(failures,3)
assert.equal(progress.length,before)
await assert.rejects(readArchive(async()=>Response.json({frames:[]})),/incomplet/)
await assert.rejects(readArchive(async()=>new Response('offline',{status:503})),/serverul local/)

// An RGB slot and its thermal counterpart are independent reservations.
const thermalPath=endpoint+'/thermal'
const thermalFrame=minute=>({...saved(minute),url:thermalPath+'/'+minute})
const thermalCalls=[]
async function thermalRequest(url,opts){
 assert.equal(url,thermalPath)
 if(opts.method==='GET')return Response.json({frames:[thermalFrame(1000)],pending:[1020]})
 assert.equal(opts.method,'POST')
 const {minute,frame}=JSON.parse(opts.body)
 thermalCalls.push(minute)
 assert.equal(frame.mode,'thermal')
 assert.equal(frame.reference,guide)
 assert.equal(frame.dayContext.minute,minute)
 return Response.json({frame:thermalFrame(minute)})
}
const thermalArchive=await readArchive(thermalRequest,'thermal')
const thermalOptions={...options,archive:thermalArchive,mode:'thermal',request:thermalRequest}
const thermalResult=await saveMissing(thermalOptions)
assert.deepEqual(thermalCalls,plan.frames.filter(f=>![1000,1020].includes(f.minute)).map(f=>f.minute))
assert.deepEqual(thermalResult.frames,plan.frames.filter(f=>f.minute!==1020).map(f=>thermalFrame(f.minute)))
assert.deepEqual(thermalResult.pending,[1020])
assert.deepEqual(archive,original)
assert.equal(await saveMissing({...thermalOptions,archive:thermalResult}),thermalResult)
await assert.rejects(saveMissing({...thermalOptions,archive}),/incomplet/)
await assert.rejects(saveMissing({...thermalOptions,request:async()=>Response.json({frame:saved(960)})}),/incomplet/)
await assert.rejects(readArchive(async()=>Response.json(original),'thermal'),/incomplet/)
await assert.rejects(readArchive(thermalRequest,'unknown'),/termoviziune/)
assert.equal(thermalCalls.length,38)
console.log('Day archive client OK: independent RGB/thermal, read-only startup, sequential saves, pause and failures. No paid calls.')
