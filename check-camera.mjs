import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {resolveConfig} from './openrouter.mjs'
import {cameraRoute} from './camera-api.mjs'
import {cameraRevision} from './src/festival/camera-profile.js'
import {matchesDronePhoto} from './src/festival/drone-reference.js'
import esbuild from 'esbuild'

// Real loopback HTTP, fake provider and isolated test configuration only.
const local=resolveConfig('OPENROUTER_API_KEY=test-only\nOPENROUTER_MODEL=gis/only',{})
assert.equal(local.imageModel,'openai/gpt-image-2.6-sunburst')
assert.equal(resolveConfig('OPENROUTER_IMAGE_MODEL=img/override',{OPENROUTER_IMAGE_MODEL:'img/env'}).imageModel,'img/override')
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvFZAAAAABJRU5ErkJggg=='
const webp='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const scene={
  site:{plan:'NIBIRU',nibiru:true,mainStage:true},
  units:'metres, [east,north,up] from target centre',
  camera:{position:[0,28,8],lookAt:[0,7,0],horizontalFov:78,aspect:'16:9',mount:'pole'},
  target:{kind:'stage',name:'Center Stage',height_m:3.6,footprint:[[-5,-2],[5,-2],[5,2],[-5,2],[-5,-2]]},
  nearby:[{kind:'path',height_m:0,path:[[5,12],[13,4]]}]
}
const first={scene,source:{id:'CAM 01',zone:0,sector:0,drone:false},at:0,mode:'rgb',
  reference:png,previous:null,elapsed:null,count:2435,occupancy:79,zonePeople:39440,zoneCapacity:50000,sectorCount:16}
const interval=20*60
const next={...first,at:interval,previous:webp,elapsed:interval,previousMode:'rgb'}
const drone={
  source:{id:'Dronă 01',drone:true,zone:null,sector:null},mode:'thermal',at:interval,
  reference:png,previous:webp,previousMode:'thermal',elapsed:interval,count:45800,occupancy:76,
  areas:[{name:'Center Stage',position:[0,0],people:39440,capacity:50000},
    {name:'Scena 01',position:[70,20],people:6360,capacity:10000},
    {name:'Aleea centrală',position:[40,-5],people:null,capacity:3000}],
  scene:{
    ...scene,site:{plan:'Imported two-stage plan',nibiru:false,overview:true},
    camera:{...scene.camera,mount:'drone',position:[0,20,180],lookAt:[0,0,0]},
    target:{kind:'festival',name:'Întregul festival',height_m:0,footprint:[[-100,-60],[100,-60],[100,60],[-100,60],[-100,-60]]},
    nearby:[scene.target,...scene.nearby,{kind:'stage',height_m:4,footprint:[[65,18],[75,18],[75,22],[65,22],[65,18]]}]
  }
}
const success=()=>Response.json({data:[{b64_json:webp.split(',')[1],media_type:'image/webp'}]})
let mock=success,settings=local
const calls=[]
const server=createServer((req,res)=>cameraRoute(req,res,()=>settings,(url,options)=>{
  calls.push({url,headers:options.headers,body:JSON.parse(options.body)})
  return mock(options)
}))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const endpoint=origin+'/api/camera'
const post=(body,from=origin)=>fetch(endpoint,{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)})
try{
  const config=await (await fetch(endpoint)).json()
  const {profileId}=config
  assert.match(profileId,/^[a-f0-9]{24}$/)
  assert.deepEqual(config,{configured:true,profileId,interval,revision:cameraRevision})
  assert.equal((await post(first,'http://other.test')).status,403)
  settings={...local,key:''}
  assert.equal((await post(first)).status,503)
  settings=local
  for(const delta of [{scene:{}},{scene:{...scene,target:{...scene.target,height_m:-1}}},
    {mode:'thermal'},{...next,previousMode:'thermal'},{...next,mode:'thermal'},
    {source:{...first.source,zone:null,sector:null}},{areas:drone.areas},{scene:{...scene,site:{overview:true}}},
    {mode:'bad'},{sectorCount:0},{zonePeople:-5},{reference:null},{reference:'https://example.test/a.jpg'},
    {previous:webp,reference:'https://example.test/b.jpg'},{previous:'data:image/svg+xml;base64,xxxx'}]){
    assert.equal((await post({...first,...delta})).status,400)
  }
  for(const delta of [
    {scene},{reference:null},{source:first.source},{source:{...drone.source,id:'Dronă 02'}},
    {source:{...drone.source,zone:0,sector:0}},{zonePeople:1000},{zoneCapacity:2000},{sectorCount:1},
    {scene:{...drone.scene,site:scene.site}},{scene:{...drone.scene,target:scene.target}},
    {scene:{...drone.scene,camera:scene.camera}},{count:-1},{occupancy:-1},
    {areas:Array(7).fill(drone.areas[0])},{areas:[null]},{areas:[{...drone.areas[0],position:[1]}]},
    {areas:[{...drone.areas[0],people:-1}]},{areas:[{...drone.areas[0],capacity:0}]}
  ])assert.equal((await post({...drone,...delta})).status,400)
  assert.equal((await post({...first,reference:'x'.repeat(9*1024*1024)})).status,413)
  assert.equal((await post({...first,model:'other/model'})).status,409)
  assert.equal((await post({...first,profileId:'stale'})).status,409)
  assert.equal(calls.length,0)
  assert.deepEqual(await (await post(first)).json(),{image:webp})
  const initial=calls[0]
  assert.equal(initial.url,'https://openrouter.ai/api/v1/images')
  assert.equal(initial.headers.Authorization,'Bearer test-only')
  assert.equal(initial.body.model,local.imageModel)
  assert.equal(initial.body.aspect_ratio,'16:9')
  assert.equal(initial.body.resolution,undefined)
  assert.equal(initial.body.response_format,undefined)
  assert.equal(initial.body.quality,'high')
  assert.equal(initial.body.output_format,'webp')
  assert.equal(initial.body.input_references.length,1)
  assert.match(initial.body.prompt,/Beach, Please! Festival at NIBIRU resort, Costinești/)
  assert.match(initial.body.prompt,/Center Stage.*sector 1 of 16/)
  assert.match(initial.body.prompt,/"zonePeople":39440/)
  assert.match(initial.body.prompt,/"sectorPeople":2435/)
  assert.match(initial.body.prompt,/shoulder-to-shoulder/)
  assert.match(initial.body.prompt,/full native resolution/)
  assert.match(initial.body.prompt,/Replace all flat graphics/)
  assert.match(initial.body.prompt,/Resolve individual heads/)
  assert.equal(initial.body.input_references[0].image_url.url,png)
  assert.match(initial.body.prompt,/22:30:00/)
  assert.match(initial.body.prompt,/RGB/)
  assert.ok(initial.body.prompt.includes(JSON.stringify(scene)))
  assert.deepEqual(await (await post(next)).json(),{image:webp})
  assert.deepEqual(calls[1].body.input_references.map(r=>r.image_url.url),[png,webp])
  assert.match(calls[1].body.prompt,/Image 1 is the current GIS projection/)
  assert.match(calls[1].body.prompt,/Image 2 is the previous visible-light frame/)
  assert.match(calls[1].body.prompt,/RGB/)
  assert.match(calls[1].body.prompt,/22:50:00/)
  assert.match(calls[1].body.prompt,/previous visible-light frame/)
  assert.match(calls[1].body.prompt,/1200 seconds later/)
  assert.ok(calls[1].body.prompt.includes(JSON.stringify(scene)))

  // An explicitly configured Gemini model can use its own chat endpoint.
  settings={...local,imageModel:'google/gemini-3.1-flash-image'}
  assert.notEqual((await (await fetch(endpoint)).json()).profileId,profileId)
  mock=()=>calls.at(-1).url.endsWith('/images')?Response.json({error:{message:'Endpoint not found'}},{status:404}):
    Response.json({choices:[{message:{images:[{image_url:{url:png}}]}}]})
  assert.deepEqual(await (await post(drone)).json(),{image:png})
  assert.equal(calls.length,4)
  assert.equal(calls[3].url,'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(calls[2].body.resolution,undefined)
  assert.deepEqual(calls[3].body.image_config,{aspect_ratio:'16:9'})
  const content=calls[3].body.messages[0].content
  assert.match(content[0].text,/drone camera/)
  assert.match(content[0].text,/white-hot/)
  assert.match(content[0].text,/Image 1 is the current GIS projection/)
  assert.doesNotMatch(content[0].text,/previous thermal frame|Image 2/)
  assert.equal(calls[2].body.input_references[0].image_url.url,png)
  assert.equal(content[1].image_url.url,png)
  settings=local

  // Pre-render a complete drone sequence without sleeping between requests.
  mock=success
  let prior=null
  for(let i=0;i<15;i++){
    const frame={...drone,profileId,at:i*interval,elapsed:i?interval:null,previous:prior,previousMode:i?'thermal':null}
    const response=await post(frame)
    assert.equal(response.status,200)
    const payload=calls.at(-1).body
    assert.equal(payload.input_references[0].image_url.url,png)
    assert.equal(payload.input_references.length,i?2:1)
    if(prior)assert.equal(payload.input_references[1].image_url.url,prior)
    assert.doesNotMatch(payload.prompt,/Beach, Please! Festival|real aerial reference/)
    assert.match(payload.prompt,/entire festival site inside a single aerial frame/)
    assert.doesNotMatch(payload.prompt,/sectorPeople|zonePeople|sectorNumber|sectorCount|shoulder-to-shoulder/)
    const {screenLandmarks, ...info}=JSON.parse(payload.prompt.split('\n').at(-1))
    assert.equal(screenLandmarks.length,2)
    assert.deepEqual(screenLandmarks[0],{kind:'stage',name:'Center Stage',
      polygon:[[.5174,.4853],[.4826,.4853],[.4826,.5098],[.5174,.5098],[.5174,.4853]]})
    assert.deepEqual(info,{cameraId:drone.source.id,coveredPeople:drone.count,coveredOccupancyPercent:drone.occupancy,
      areas:drone.areas,gis:drone.scene})
    assert.match(payload.prompt,/Image 1 is the current GIS projection/)
    assert.match(payload.prompt,/Preserve every empty gap as bare terrain/)
    assert.match(payload.prompt,/strictly within its mapped stage polygon/)
    assert.match(payload.prompt,/Blue marks stage roofs/)
    assert.match(payload.prompt,/Replace all flat graphics/)
    assert.match(payload.prompt,/full native resolution/)
    assert.match(payload.prompt,/No rows of dots/)
    assert.ok(payload.prompt.length<=16000)
    if(i)assert.match(payload.prompt,/Image 2 is the previous thermal frame for surface details only/)
    assert.match(payload.prompt,/white-hot/)
    if(i)assert.match(payload.prompt,/1200 seconds later/)
    prior=(await response.json()).image
  }
  assert.match(calls.at(-1).body.prompt,/03:10:00/)
  assert.equal((await post({...first,scene:{...scene,site:{plan:'Another site',nibiru:false}}})).status,200)
  assert.doesNotMatch(calls.at(-1).body.prompt,/Beach, Please|Costinești|NIBIRU/)
  assert.equal((await post({...drone,mode:'rgb'})).status,200)
  assert.match(calls.at(-1).body.prompt,/previous thermal frame/)
  assert.match(calls.at(-1).body.prompt,/Visible RGB/)
  assert.match(calls.at(-1).body.prompt,/natural sensor grain/)
  assert.match(calls.at(-1).body.prompt,/natural soil and grass textures/)
  assert.match(calls.at(-1).body.prompt,/entire festival site inside a single aerial frame/)
  assert.equal((await post({...drone,previousMode:'rgb'})).status,200)
  assert.match(calls.at(-1).body.prompt,/previous visible-light frame/)
  assert.match(calls.at(-1).body.prompt,/white-hot/)
  // Use the full plan so the geographic applicability test, the 64 KiB
  // scene budget and the prompt budget run on the real list of features.
  const built=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import {initial,validate} from './src/geo'
    import {cameraScene} from './src/festival/camera-scene'
    export const panorama=cameraScene(validate(initial),{drone:true})`},
    loader:{'.geojson':'json'},write:false,bundle:true,platform:'node',format:'cjs'})
  const mod={exports:{}}
  new Function('module','exports',built.outputFiles[0].text)(mod,mod.exports)
  const {panorama}=mod.exports
  assert.ok(matchesDronePhoto(panorama))
  assert.ok(!matchesDronePhoto(drone.scene))
  const original=readFileSync(new URL('./public/media/nibirudroneimg.png',import.meta.url))
  assert.equal(original.toString('hex',0,8),'89504e470d0a1a0a')
  assert.deepEqual([original.readUInt32BE(16),original.readUInt32BE(20)],[1672,941])
  const benchmark='data:image/png;base64,'+original.toString('base64')
  const camera={...drone,scene:panorama,mode:'rgb',previous:null,previousMode:null,elapsed:null}
  const before=calls.length
  for(const body of [{...first,benchmark:webp},{...camera,benchmark:webp},{...camera,benchmark:png},
   {...camera,benchmark:'https://example.test/untrusted.webp'},{...camera,benchmark:'data:image/webp;base64,AAAA'}])
   assert.equal((await post(body)).status,400)
  assert.equal(calls.length,before)
  assert.equal((await post(camera)).status,200)
  const edited=calls.at(-1).body
  assert.deepEqual(edited.input_references.map(r=>r.image_url.url),[png,benchmark])
  assert.match(edited.prompt,/Beach, Please! Festival.*Black Sea coast/)
  assert.match(edited.prompt,/Image 2 is the real aerial reference/)
  assert.match(edited.prompt,/Use Image 2 as the photographic base/)
  assert.match(edited.prompt,/Correct every offset/)
  assert.equal(JSON.parse(edited.prompt.split('\n').at(-1)).gis.rows.length,380)
  assert.ok(edited.prompt.length<=16000&&!edited.prompt.includes(benchmark))
  mock=()=>Response.json({data:[{b64_json:benchmark.split(',')[1]}]})
  assert.equal((await post(camera)).status,422,'never analyse an unchanged reference')
  const following={...drone,scene:panorama}
  const output='data:image/jpeg;base64,/9j/AAH/2Q=='
  mock=()=>Response.json({data:[{b64_json:output.split(',')[1]}]})
  assert.equal((await post(following)).status,200)
  assert.deepEqual(calls.at(-1).body.input_references.map(r=>r.image_url.url),[png,benchmark,webp])
  assert.match(calls.at(-1).body.prompt,/Image 3 is the previous thermal frame/)
  assert.match(calls.at(-1).body.prompt,/Discard RGB/)
  assert.equal((await post({...following,mode:'rgb'})).status,200)
  assert.deepEqual(calls.at(-1).body.input_references.map(r=>r.image_url.url),[png,benchmark])
  const changed={...camera,scene:{...panorama,nearby:panorama.nearby.filter(f=>f.kind!=='parking')}}
  assert.equal((await post(changed)).status,200)
  assert.equal(calls.at(-1).body.input_references[1].image_url.url===benchmark,true)
  assert.match(calls.at(-1).body.prompt,/Borrow photographic texture only/)
  settings={...local,imageModel:'google/gemini-3.1-flash-image'}
  mock=()=>calls.at(-1).url.endsWith('/images')?Response.json({error:{message:'Endpoint not found'}},{status:404}):
   Response.json({choices:[{message:{images:[{image_url:{url:output}}]}}]})
  assert.equal((await post(following)).status,200)
  for(const refs of [calls.at(-2).body.input_references,calls.at(-1).body.messages[0].content.slice(1)])
   assert.deepEqual(refs.map(r=>r.image_url.url),[png,benchmark])
  settings=local
  mock=success
  const imported={...drone.scene,site:{plan:'Another site',nibiru:false,overview:true}}
  assert.equal((await post({...drone,scene:imported,areas:[],count:null,occupancy:null})).status,200)
  assert.doesNotMatch(calls.at(-1).body.prompt,/Beach, Please|Costinești|NIBIRU/)
  assert.match(calls.at(-1).body.prompt,/entire festival site inside a single aerial frame/)
  // Empty fields must stay empty after deleting the stages in the active plan.
  const noStages={...imported,nearby:scene.nearby}
  assert.equal((await post({...drone,scene:noStages,areas:[]})).status,200)
  assert.deepEqual(JSON.parse(calls.at(-1).body.prompt.split('\n').at(-1)).screenLandmarks,[])
  assert.match(calls.at(-1).body.prompt,/No stages or stage lighting on this plan/)
  // Providers may return a different supported raster than the one requested.
  // Keep the entire original payload and identify its format from the bytes.
  mock=()=>Response.json({data:[{b64_json:png.split(',')[1],media_type:'image/webp'}]})
  assert.deepEqual(await (await post({...drone,mode:'rgb'})).json(),{image:png})
  mock=success

  for(const [cause,expected] of [
    ['string_too_long: maximum length 32000',/prea lungă/],
    ['invalid_image_format',/referință/],
    ['unsupported parameter: resolution',/Setările/],
    ['content_policy_violation',/restricțiilor/],
    ['unknown problem',/400/]
  ]){
    const before=calls.length
    mock=()=>Response.json({error:{message:'Provider error',metadata:{raw:JSON.stringify({error:{message:cause+' '+local.imageModel+' test-only'}})}}},{status:400})
    const result=await post(first)
    assert.equal(result.status,400)
    const {error}=await result.json()
    assert.match(error,expected)
    assert.doesNotMatch(error,/test-only|openai|openrouter|sunburst|image_model/i)
    assert.equal(calls.length,before+1)
  }
  for(const status of [401,402,403,404,429,503]){
    const before=calls.length
    mock=()=>Response.json({error:{message:'privacy policy test-only'}},{status})
    const response=await post(first)
    assert.equal(response.status,status===404||status===503?502:status)
    assert.doesNotMatch(await response.text(),/test-only|openai|openrouter|sunburst|image_model/i)
    assert.equal(calls.length,before+1)
  }
  mock=()=>Response.json({data:[{url:'https://example.test/signed'}]})
  assert.equal((await post(first)).status,422)
  mock=()=>{throw new DOMException('test-only','TimeoutError')}
  assert.match((await (await post(first)).json()).error,/3 minute/)

  let release,notify
  const started=new Promise(resolve=>{notify=resolve})
  mock=()=>new Promise(resolve=>{release=resolve;notify()})
  const pending=post(first)
  await started
  mock=success
  try{
    assert.equal((await post(first)).status,429)
    assert.equal((await post(drone)).status,200)
  }finally{release(success())}
  assert.equal((await pending).status,200)
  const droneStarted=new Promise(resolve=>{notify=resolve})
  mock=()=>new Promise(resolve=>{release=resolve;notify()})
  const thermal=post(drone)
  await droneStarted
  mock=success
  try{
    assert.equal((await post({...drone,mode:'rgb'})).status,429)
  }finally{release(success())}
  assert.equal((await thermal).status,200)
  assert.equal((await post(first)).status,200)
  console.log('OK: 15 frames, full-site RGB/LWIR drone, profile isolation, private errors and simulated image service failures')
}finally{
  server.close()
  server.closeAllConnections()
}
