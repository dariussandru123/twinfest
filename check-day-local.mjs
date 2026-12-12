import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {buildSync} from 'esbuild'
import {defaultDayPlan} from './day-defaults.mjs'
import {dronePhotoPath} from './src/festival/drone-reference.js'

const script=buildSync({entryPoints:['src/festival/day-local.js'],platform:'node',bundle:true,format:'cjs',write:false})
const mod={exports:{}}
new Function('module',script.outputFiles[0].text)(mod)
const {readLocalDay,saveLocalDay}=mod.exports
const plan={...defaultDayPlan,frames:defaultDayPlan.frames.slice(0,3)}
const entries=new Map(),progress=[],loads=[],draws=[]
let writes=0
const cache={
 async read(key){return structuredClone(entries.get(key))},
 async write(key,value){
  assert.ok(!key.includes('|'))
  assert.equal(value.limit,value.history.length)
  writes++
  entries.set(key,structuredClone(value))
 }
}
const options={plan,cache,
 load:async path=>{loads.push(path);return path},
 makeCanvas:()=>({
  toBlob(done,type,quality){
   assert.equal(type,'image/webp')
   assert.equal(quality,.91)
   queueMicrotask(()=>done(new Blob([this.frame],{type})))
  }
 }),
 renderer(canvas,opening,original,day,thermalImage){
  assert.equal(canvas.width,1672)
  assert.equal(canvas.height,941)
  assert.equal(opening,'media/day-opening.png')
  assert.equal(original,dronePhotoPath)
  assert.equal(thermalImage,'media/day-thermal.png')
  assert.equal(day.frames.length,3)
  return (frame,mode)=>{
   canvas.frame=mode+'-'+frame.minute
   draws.push(canvas.frame)
  }
 },
 onProgress:n=>progress.push(n)
}

assert.equal(await readLocalDay(cache),null)
assert.equal(await saveLocalDay({...options,shouldStop:()=>true}),null)
assert.deepEqual(loads,[])
const first=await saveLocalDay(options)
assert.deepEqual(loads,['media/day-opening.png',dronePhotoPath,'media/day-thermal.png'])
assert.deepEqual(draws,plan.frames.flatMap(f=>['rgb-'+f.minute,'thermal-'+f.minute]))
assert.deepEqual(progress,[1,2,3])
assert.equal(writes,1)
for(const [i,{url,thermalUrl,...slot}] of first.frames.entries()){
 assert.deepEqual(slot,plan.frames[i])
 assert.equal(await resolveObjectURL(url).text(),'rgb-'+slot.minute)
 assert.equal(await resolveObjectURL(thermalUrl).text(),'thermal-'+slot.minute)
}
first.release()
first.release()
assert.ok(first.frames.every(f=>!resolveObjectURL(f.url)&&!resolveObjectURL(f.thermalUrl)))
const restored=await readLocalDay(cache)
assert.notEqual(first.frames[0].url,restored.frames[0].url)
assert.ok(restored.frames.every(f=>[f.url,f.thermalUrl].every(url=>resolveObjectURL(url)?.type==='image/webp')))

// The first local release only stored RGB blobs, without a second URL.
const legacyRecord=structuredClone(entries.values().next().value)
for(const item of legacyRecord.history)delete item.thermal
const legacy=await readLocalDay({read:async()=>legacyRecord})
assert.ok(legacy.frames.every(f=>resolveObjectURL(f.url)&&!('thermalUrl' in f)))
legacy.release()

// Cancellations, a failed WebP conversion and a rejected write must leave
// the original album intact, even if the last frame had already finished.
const edited={...plan,frames:plan.frames.map(f=>({...f,weather:{kind:'storm',temp:20}}))}
const initialDraws=draws.length
assert.equal(await saveLocalDay({...options,plan:edited,shouldStop:()=>draws.length>initialDraws}),null)
assert.equal(draws.length,initialDraws+1)
assert.deepEqual(progress,[1,2,3])
await assert.rejects(saveLocalDay({...options,makeCanvas:()=>({toBlob(done,type){
 done(this.frame.startsWith('thermal')?null:new Blob([this.frame],{type}))
}})}),/WebP/)
assert.deepEqual(progress,[1,2,3])
for(const after of [1,3]){
 let count=0
 assert.equal(await saveLocalDay({...options,plan:edited,onProgress:n=>count=n,shouldStop:()=>count===after}),null)
 assert.equal(count,after)
}
await assert.rejects(saveLocalDay({...options,makeCanvas:()=>({toBlob:done=>done(null)})}),/WebP/)
await assert.rejects(saveLocalDay({...options,cache:{write:async()=>{throw Error('quota')}}}),/salva albumul/)
assert.equal(writes,1)
const intact=await readLocalDay(cache)
assert.deepEqual(intact.frames[0].weather,plan.frames[0].weather)
assert.equal(await resolveObjectURL(intact.frames[0].thermalUrl).text(),'thermal-960')
intact.release()
const replacement=await saveLocalDay({...options,plan:edited})
assert.equal(entries.size,1)
assert.equal(writes,2)
const latest=await readLocalDay(cache)
assert.deepEqual(latest.frames[0].weather,edited.frames[0].weather)
replacement.release()
latest.release()
assert.ok(restored.frames.every(f=>resolveObjectURL(f.url)&&resolveObjectURL(f.thermalUrl)))
restored.release()
console.log('Local day album OK: paired RGB/thermal WebP, legacy albums, cancellation and atomic replacement.')
