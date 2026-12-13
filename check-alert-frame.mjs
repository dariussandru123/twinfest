import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {buildSync} from 'esbuild'
import {cameraRoute} from './camera-api.mjs'
import {resolveConfig} from './openrouter.mjs'

// Real plan, projection and loopback HTTP. Keep the provider and browser
// storage local to this test, even when running alongside the other checks.
const build=buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import {initial,validate} from './src/geo'
 export const plan=validate(initial)
 export {snapshot} from './src/festival/monitoring'
 export {zoneNames} from './src/festival/plan'
 export {twinGeometry} from './src/festival/twin-geometry'
 export {captureAlert,incidentDate} from './src/festival/alert-capture'
 export {renderAlert} from './src/festival/alert-render'
 export {cameraScene} from './src/festival/camera-scene'
 export {polePreview,poleRequest} from './src/festival/camera-preview'
 export {createStudio} from './src/festival/frame-stream'
 export {cameraStill} from './src/festival/camera-still'
 export {createIncidentImages} from './src/festival/incident-images'
 export {AlertFrame} from './src/festival/alert-frame'
 export {paintThermalDetail} from './src/festival/thermal-render'
 export {vegetationSpots} from './src/festival/thermal-spots'
 export {makeHazard} from './src/festival/hazards'
 export {UI} from './src/festival/ui'
 export {PoleScreen,PoleTile} from './src/festival/pole-camera'
 export {trackIssues} from './src/festival/alert-rules'
 export {alertSignals} from './src/festival/use-alert-log'
`},loader:{'.geojson':'json','.css':'empty'},write:false,bundle:true,platform:'node',format:'cjs',packages:'external'})
const mod={exports:{}}
const doc={createElement(){const canvas=createCanvas(1,1);canvas.ownerDocument=doc;return canvas}}
new Function('module','exports','require','document','Path2D',build.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url),doc,Path2D)
const {plan,snapshot,zoneNames,twinGeometry,captureAlert,incidentDate,renderAlert,cameraStill,trackIssues,alertSignals}=mod.exports
const geometry=twinGeometry(plan),monitor=snapshot(15,zoneNames(plan))
monitor.live={demo:true,minute:1350,frame:{weather:{kind:'clear',temp:22},total:46220}}
const bar=monitor.zones[3]
bar.v=95
const queue=alertSignals(monitor,geometry).find(a=>a.zone===3)
const [first]=trackIssues([],[queue],{},50)
assert.equal(first.capture.incident.kind,'queue')
assert.equal(first.capture.incident.site,'BAR 09')
assert.equal(first.capture.incident.time,'22:30:15')
assert.equal(first.capture.incident.date,'2027-07-16')
assert.equal(first.capture.source.id,'CAM 27')
bar.v=110
const [later]=trackIssues([first],alertSignals({...monitor,at:80},geometry),{},80)
assert.equal(later.capture,first.capture)
assert.equal(later.capture.incident.occupancy,95)
assert.equal(incidentDate('31 decembrie 2027 – 2 ianuarie 2028',1),'2028-01-01')
assert.equal(incidentDate('2028-02-28',1),'2028-02-29')
assert.equal(incidentDate('01.10.2027 - 02.10.2027',0),'2027-10-01')
const settings=resolveConfig('',{OPENROUTER_API_KEY:'test-only'})
const generated='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const calls=[]
let status=200
const server=createServer((req,res)=>cameraRoute(req,res,()=>settings,(url,opts)=>{
 calls.push(JSON.parse(opts.body))
 return Response.json({data:[{b64_json:generated.split(',')[1]}]},{status})
}))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const post=(frame,path='/api/camera/alert')=>fetch(origin+path,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(frame)})
try{
 const frame=renderAlert(plan,geometry,first.capture)
 assert.equal(frame.scene.camera.mount,'pole')
 assert.match(frame.reference,/^data:image\/jpeg;base64,/)
 assert.equal((await post(frame,'/api/camera')).status,400)
 assert.equal((await post({...frame,at:0})).status,400)
 assert.equal((await post({...frame,model:'other/route'})).status,409)
 assert.equal((await post({...frame,incident:{...frame.incident,kind:'custom'}})).status,400)
 assert.equal(calls.length,0)
 const saved=new Map()
 const cache={keys:async()=>[...saved.keys()],read:async k=>saved.get(k),write:async(k,v)=>saved.set(k,v)}
 const request=async frame=>(await (await post(frame)).json()).image
 assert.equal(await cameraStill(frame,false,{cache,request}),null)
 const results=await Promise.all([1,2].map(()=>cameraStill(frame,true,{cache,request})))
 assert.deepEqual(results,[generated,generated])
 assert.equal(await cameraStill(frame,true,{cache,request}),generated)
 assert.equal(calls.length,1)
 assert.equal(saved.size,1)
 assert.equal(calls[0].model,'google/gemini-3.1-flash-image-preview')
 assert.match(calls[0].prompt,/BAR 09/)
 assert.match(calls[0].prompt,/22:30:15/)
 assert.match(calls[0].prompt,/pole CCTV/)
 for(const [kind,zone] of [['rail',7],['signal',5],['storm',null],['rain',3],['hot',3],['fight',0],['drop',1],['cap',1]]){
  const site=monitor.zones.find(z=>z.index===zone)?.name??'Tot festivalul'
  const capture=captureAlert({key:'exercise:'+kind+'-'+zone,exercise:true,when:'00:30:10',zone,site,sector:2},monitor,geometry)
  const body=renderAlert(plan,geometry,capture)
  if(kind==='fight')assert.equal(body.source.sector,2)
  if(kind==='rail')assert.deepEqual(body.scene.camera.lookAt.slice(0,2),geometry.rail.point.map((v,i)=>Math.round(v*(i?-10:10))/10))
  assert.equal(body.source.drone,!['cap','fight'].includes(kind))
  assert.equal(body.mode,kind==='hot'?'thermal':'rgb')
  assert.equal((await post(body)).status,200,kind)
  if(kind==='hot'){
   const before=calls.length
   assert.equal((await post({...body,incident:{...body.incident,kind:'person'}})).status,400)
   assert.equal(calls.length,before)
  }
  assert.equal(calls.at(-1).input_references.length,1)
  assert.match(calls.at(-1).prompt,/2027-07-17/)
 }
 // A selected pole renders its own lens locally. Only an explicit still
 // request can reach the provider, and it cannot start a series.
 const {cameraScene,polePreview,poleRequest,createStudio}=mod.exports
 const all=monitor.sources.filter(s=>!s.drone)
 const lenses=all.map(source=>cameraScene(plan,source))
 assert.equal(new Set(lenses.map(scene=>JSON.stringify(scene.camera))).size,30)
 const source=bar.sources[0],pole=lenses[all.indexOf(source)]
 const at=-23400
 const preview=polePreview(pole,{sector:source.sector,at,occupancy:bar.v,weather:'rain'})
 const body=poleRequest(pole,preview,source,bar,at,'rain')
 const start=calls.length
 const studio=createStudio({plan,slots:zoneNames(plan),cache,request:async payload=>{
  const result=await post(payload,'/api/camera')
  assert.equal(result.status,200)
  return (await result.json()).image
 }})
 assert.deepEqual(studio.getStills(),{})
 assert.equal(calls.length,start)
 const pending=studio.takeStill(body)
 assert.equal(studio.getStills()[source.id].pending,true)
 await Promise.all([pending,studio.takeStill(body)])
 assert.equal(calls.length,start+1)
 assert.equal(studio.getStills()[source.id].image,generated)
 assert.ok(!studio.getStills()['CAM 01'])
 assert.deepEqual(studio.getSnapshot(),{})
 assert.deepEqual(studio.getCaptures(),{})
 assert.deepEqual(calls.at(-1).input_references.map(r=>r.image_url.url),[preview])
 assert.match(calls.at(-1).prompt,/fixed wide-angle camera mounted high on a pole/)
 assert.match(calls.at(-1).prompt,/16:00:00/)
 assert.match(calls.at(-1).prompt,/Rain\./)
 assert.match(calls.at(-1).prompt,/CAM 27/)
 assert.equal((await post({...body,previous:generated},'/api/camera')).status,400)
 assert.equal((await post({...body,mode:'thermal'},'/api/camera')).status,400)
 await studio.takeStill(body)
 assert.equal(calls.length,start+1)
 studio.dispose()
 console.log('OK: 30 pole lenses, one manual RGB still, frozen source, image reuse and no automatic analysis')
 // Trigger on first detection, with no camera dialog or subscriber open.
 const images=mod.exports.createIncidentImages({cache,request})
 const fresh={...first,id:'new',capture:{...first.capture,incident:{...first.capture.incident,time:'22:30:25'}}}
 const count=calls.length
 images.prepare({...fresh,id:'old',restored:true},plan,geometry)
 assert.equal(images.get('old'),undefined)
 const lookup=cameraStill(renderAlert(plan,geometry,fresh.capture),false,{cache,request})
 images.prepare(fresh,plan,geometry)
 images.prepare({...later,id:fresh.id},plan,geometry)
 assert.equal(images.get('new').loading,true)
 const done=new Promise(resolve=>{
  const off=images.subscribe(()=>{
   const value=images.get('new')
   if(value&&!value.loading){off();resolve(value)}
  })
 })
 const ready=await done
 await lookup
 assert.equal(ready.image,generated)
 assert.equal(ready.frame.incident.time,'22:30:25')
 assert.match(calls.at(-1).prompt,/22:30:25/)
 images.prepare(fresh,plan,geometry)
 assert.equal(images.get('new'),ready)
 assert.equal(await cameraStill(ready.frame,false,{cache,request}),generated)
 assert.equal(calls.length,count+1)
 const {UI,PoleScreen,PoleTile}=mod.exports
 const context={monitor,plan,liveGeometry:geometry,incidentImages:images,active:[fresh],can:()=>true,
  studio:createStudio({plan,slots:zoneNames(plan),cache,request})}
 const view=(component,props)=>renderToStaticMarkup(h(UI.Provider,{value:context},h(component,props)))
 // A person alert skips the AI queue and cache, even when the journal
 // predates the local-only view and contains a previously generated image.
 const {AlertFrame,paintThermalDetail,vegetationSpots,makeHazard}=mod.exports
 const hazard=makeHazard('person',3,()=>.25,{spots:vegetationSpots(plan)})
 const detection=at=>alertSignals({...snapshot(at,zoneNames(plan),[hazard]),live:monitor.live},geometry).find(a=>a.thermal)
 const [person]=trackIssues([],[detection(15)],{},100)
 const [updated]=trackIssues([person],[detection(55)],{},140)
 assert.notEqual(updated.thermal.temp,person.thermal.temp)
 assert.deepEqual(updated.capture,person.capture)
 images.prepare(person,plan,geometry)
 assert.equal(images.get(person.id),undefined)
 const old={...updated,restored:true,capture:{...person.capture,thermal:undefined,counts:undefined}}
 for(const item of [updated,old]){
  const html=view(AlertFrame,{item:{...item,id:fresh.id}})
  assert.equal(html.match(/<canvas/g)?.length,2)
  assert.match(html,/Zoom termic ×5/)
  assert.match(html,/22:30:15/)
  assert.match(html,/Fără mișcare de 12 s/)
  assert.ok(html.includes('≈'+String(person.thermal.temp).replace('.',',')+' °C'))
  assert.doesNotMatch(html,/<img|Simulare AI|Se generează/)
 }
 const ir=createCanvas(640,360)
 paintThermalDetail(ir,person.thermal)
 const pixels=ir.getContext('2d').getImageData(0,0,640,360).data
 let warm=0
 for(let i=0;i<pixels.length;i+=4)if(pixels[i]>180&&pixels[i]===pixels[i+2])warm++
 assert.ok(warm>500&&warm<15000)
 console.log('OK: local IR person detection, frozen readings, no provider request or cached AI overlay')
 const props={source,z:bar,info:{scene:pole}}
 const display=view(PoleScreen,{...props,view:'auto'})
 assert.ok(display.includes(generated))
 assert.match(display,/Incident · Simulare AI/)
 assert.match(display,/22:30:25/)
 assert.doesNotMatch(display,/Generează cadrul AI/)
 assert.ok(view(PoleTile,{z:bar}).includes(generated))
 assert.ok(!view(PoleTile,{z:monitor.zones[0]}).includes(generated))
 const model=view(PoleScreen,{...props,view:'model'})
 assert.ok(!model.includes(generated))
 assert.ok(model.includes('Generează cadrul AI'))
 context.studio.dispose()
 assert.equal(calls.length,count+1)
 console.log('OK: one background image at detection, same pole tile and dialog, no replay or reopen charges')
 // A burst keeps at most two requests in flight. A failed request retains
 // its own projection and releases a slot without needing to open a view.
 let running=0,peak=0,started=0
 const burst=mod.exports.createIncidentImages({cache,request:async payload=>{
  started++
  peak=Math.max(peak,++running)
  await new Promise(resolve=>setImmediate(resolve))
  running--
  if(payload.incident.time==='22:30:31')throw Error('offline')
  return generated
 }})
 const events=[31,32,33].map(n=>({...fresh,id:'incident'+n,capture:{...fresh.capture,
  incident:{...fresh.capture.incident,time:'22:30:'+n}}}))
 const finished=new Promise(resolve=>{
  const off=burst.subscribe(()=>{
   if(events.every(item=>burst.get(item.id)?.loading===false)){off();resolve()}
  })
 })
 for(const item of events)burst.prepare(item,plan,geometry)
 await finished
 assert.ok(peak<=2)
 assert.equal(started,3)
 assert.equal(burst.get('incident31').error,'offline')
 assert.match(burst.get('incident31').frame.reference,/^data:image\/jpeg/)
 assert.equal(burst.get('incident32').image,generated)
 assert.equal(burst.get('incident33').image,generated)
 console.log('OK: concurrent alerts, failed generation keeps the local projection, queue resumes')
 status=429
 const before=calls.length
 assert.equal((await post(frame)).status,429)
 assert.equal(calls.length,before+1)
 console.log('OK: alert camera selection, GIS guides, frozen incident dates, offline cache and simulated AI responses')
}finally{
 server.close()
 server.closeAllConnections()
}
