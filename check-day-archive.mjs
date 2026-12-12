import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {buildSync} from 'esbuild'
import {dronePhotoData,generateDayFrame} from './camera-api.mjs'
import {dayArchiveRoute} from './day-archive.mjs'
import {defaultImageModel} from './openrouter.mjs'
import {droneId} from './src/festival/camera-profile.js'

// Two independent HTTP listeners share only a temporary archive and a mock provider.
const directory=await mkdtemp(join(tmpdir(),'festival-day-archive-'))
const servers=[]
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvFZAAAAABJRU5ErkJggg=='
const webp='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const source={id:droneId,drone:true,zone:null,sector:null}
const payload=(minute,context={},changes={})=>({minute,frame:{
  source,mode:'rgb',scene:{site:{overview:true,nibiru:true}},reference:png,
  dayContext:{day:0,minute,weather:'senin',train:{arrival:'16:10'},...context},...changes
}})
let calls=0
let generate=async()=>({image:webp})
async function listener(folder=directory){
  const server=createServer((req,res)=>dayArchiveRoute(req,res,{directory:folder,generate:(frame,signal)=>{
    calls++
    return generate(frame,signal)
  }}))
  servers.push(server)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  const endpoint=origin+'/api/day-camera'
  const api=url=>({
    post:(body,headers={},signal)=>fetch(url,{method:'POST',signal,
      headers:{Origin:origin,'Content-Type':'application/json; charset=utf-8',...headers},
      body:typeof body==='string'?body:JSON.stringify(body)}),
    get:minute=>fetch(url+'/'+minute),
    list:async()=>await (await fetch(url)).json()
  })
  return {...api(endpoint),thermal:api(endpoint+'/thermal')}
}

// Exercise the real NIBIRU geometry, demo lineup, weather and railway timetable.
async function checkProvider(){
  const bundle=buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import {initial,validate} from './src/geo'
    import {demoLineup} from './src/festival/ui'
    import {fromDemo} from './src/festival/lineup'
    import {loadTrains} from './src/festival/trains.js'
    import {dayCameraPlan} from './src/festival/day-camera-plan'
    import {cameraScene} from './src/festival/camera-scene'
    const plan=validate(initial)
    const event={open:'16:00',close:'05:00',day1:'69000'}
    export const scene=cameraScene(plan,{drone:true})
    export const day=dayCameraPlan({event,plan,shows:fromDemo(demoLineup),trains:loadTrains()})`},
    loader:{'.geojson':'json'},write:false,bundle:true,platform:'node',packages:'external',format:'cjs'})
  const mod={exports:{}}
  new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
  const {scene,day:{frames,open,close}}=mod.exports
  const make=(d,mode='rgb')=>payload(d.minute,{},{scene,mode,at:((d.minute-1350+1440)%1440)*60,
    count:d.total,areas:d.areas,occupancy:d.occupancy,dayContext:{...d,day:0,open,close}})
  const configured=()=>({key:'test-only',imageModel:defaultImageModel})
  const signal=new AbortController().signal
  let latest,requests=0
  const mock=(url,options)=>{
    requests++
    latest={url,body:JSON.parse(options.body),redirect:options.redirect}
    return Response.json({data:[{b64_json:webp.split(',')[1]}]})
  }
  const {frame}=make(frames[0])
  const d=frame.dayContext
  for(const delta of [
    {at:0},{count:-1},{mode:'other'},{scene:{}},{areas:[null]},{reference:'https://example.invalid/'},
    {dayContext:{...d,weather:{kind:'unknown',temp:23}}},{dayContext:{...d,acts:[null]}},
    {dayContext:{...d,trains:[null]}},{dayContext:{...d,zones:[null]}},{dayContext:{...d,time:'10:00'}}
  ]){
    const bad=await generateDayFrame({...frame,...delta},signal,configured,mock)
    assert.equal(bad.status,400)
    assert.equal(bad.billable,false)
  }
  assert.equal((await generateDayFrame(frame,signal,()=>({}),mock)).billable,false)
  assert.equal((await generateDayFrame(frame,signal,configured,()=>{throw Error('private data')})).status,502)
  assert.equal((await generateDayFrame(frame,signal,configured,()=>Response.json({data:[]}))).status,422)
  assert.equal(requests,0)

  const dir=join(directory,'provider')
  const api=await listener(dir)
  generate=(frame,signal)=>generateDayFrame(frame,signal,configured,mock)
  assert.equal(frames.length,40)
  for(const sample of frames){
    const post=await api.post(make(sample))
    assert.equal(post.status,200,sample.time)
    assert.equal((await post.json()).cached,false)
    const {body,url,redirect}=latest
    assert.equal(url,'https://openrouter.ai/api/v1/images')
    assert.equal(redirect,'error')
    assert.equal(body.n,1)
    assert.deepEqual(body.input_references.map(r=>r.image_url.url),[png,dronePhotoData])
    assert.ok(body.prompt.length<=24000)
    assert.ok(body.prompt.includes('local time '+sample.time+':00'))
    assert.match(body.prompt,/Use Image 2 as the photographic base/)
    if(!sample.total)assert.match(body.prompt,/Empty audience areas/)
    if(sample.weather.kind==='rain')assert.match(body.prompt,/wet reflections/)
    if(sample.time==='16:00')assert.match(body.prompt,/natural daylight/)
    if(sample.time==='00:00')assert.match(body.prompt,/night, practical lamps/)
    if(sample.time==='05:00')assert.match(body.prompt,/blue dawn/)
    const {dayContext,areas,gis}=JSON.parse(body.prompt.split('\n').at(-1))
    assert.equal((gis.rows??gis.nearby).length,380)
    assert.deepEqual(areas,sample.areas)
    for(const key of ['minute','time','total','weather','entering','leaving','acts','trains','zones'])
      assert.deepEqual(dayContext[key],sample[key])
  }
  const reopened=await listener(dir)
  const list=await reopened.list()
  assert.equal(list.frames.length,40)
  assert.deepEqual(list.pending,[])
  for(const sample of frames)assert.equal((await (await reopened.post(make(sample))).json()).cached,true)
  assert.equal(requests,40)

  assert.deepEqual(await api.thermal.list(),{frames:[],pending:[]})
  for(const sample of frames){
    const request=make(sample,'thermal')
    const post=await api.thermal.post(request)
    assert.equal(post.status,200,sample.time)
    const saved=await post.json()
    assert.equal(saved.cached,false)
    assert.equal(saved.frame.url,'/api/day-camera/thermal/'+sample.minute)
    const {prompt,input_references}=latest.body
    assert.deepEqual(input_references.map(r=>r.image_url.url),[png,dronePhotoData])
    assert.ok(prompt.length<=24000)
    assert.ok(prompt.includes('local time '+sample.time+':00'))
    assert.match(prompt,/Long-wave infrared \(LWIR\), monochrome white-hot only/)
    assert.match(prompt,/Discard RGB/)
    assert.doesNotMatch(prompt,/performance lighting|Relight|visible light|wet reflections|optical detail|daylight|twilight|blue dawn|practical lamps|Blue marks/i)
    if(sample.weather.kind==='rain')assert.match(prompt,/Cooler wet ground/)
    if(sample.time==='00:00')assert.match(prompt,/Ground cools toward dawn/)
    const data=JSON.parse(prompt.split('\n').at(-1))
    assert.deepEqual(data.dayContext.weather,sample.weather)
    assert.deepEqual(data.dayContext.trains,sample.trains)
    assert.deepEqual(data.dayContext.acts,sample.acts)
    assert.deepEqual(data.areas,sample.areas)
    assert.equal((await (await reopened.thermal.post(request)).json()).cached,true)
  }
  assert.equal((await reopened.thermal.list()).frames.length,40)
  assert.deepEqual(await reopened.list(),list)
  assert.equal(requests,80)
}

try{
  const a=await listener(),b=await listener()
  assert.deepEqual(await a.list(),{frames:[],pending:[]})
  for(const key of [960,'0960','960/metadata.json','%2e%2e%2fsecret'])
    assert.equal((await a.get(key)).status,404)
  assert.equal((await a.post(payload(960),{Origin:'http://localhost:9000'})).status,403)
  assert.equal((await a.post(payload(960),{'Content-Type':'text/plain'})).status,403)
  assert.equal((await a.post('{')).status,400)
  assert.equal((await a.post(payload(960,{extra:'a'.repeat(32768)}))).status,413)
  assert.equal((await a.post(payload(960,{},{reference:'x'.repeat(1024*1024+1)}))).status,413)
  for(const bad of [
    payload(940),payload(961),payload('960'),payload(1760),payload(960,{day:1}),payload(960,{minute:980}),
    payload(960,{},{mode:'thermal'}),payload(960,{},{scene:{site:{overview:true,nibiru:false}}}),
    payload(960,{},{source:{...source,drone:false}}),payload(960,{},{source:{...source,id:'CAM 01'}}),
    payload(960,{},{reference:'https://example.invalid/guide'}),payload(960,{},{previous:'file:///private'}),
    payload(960,{},{benchmark:png}),payload(960,{},{model:'override'})
  ])assert.equal((await a.post(bad)).status,400)
  assert.equal(calls,0)

  const first=await (await a.post(payload(960))).json()
  assert.equal(first.cached,false)
  assert.equal(first.frame.url,'/api/day-camera/960')
  assert.deepEqual(first.frame.dayContext,payload(960).frame.dayContext)
  assert.ok(first.frame.createdAt>0)
  const replay=await b.post(payload(960,{weather:'changed'},{profileId:'changed'}))
  assert.deepEqual(await replay.json(),{frame:first.frame,cached:true})
  assert.deepEqual(await b.list(),{frames:[first.frame],pending:[]})
  const image=await b.get(960)
  assert.equal(image.headers.get('content-type'),'image/webp')
  assert.equal(image.headers.get('x-content-type-options'),'nosniff')
  assert.equal(image.headers.get('cross-origin-resource-policy'),'same-origin')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),Buffer.from(webp.split(',')[1],'base64'))
  assert.equal(calls,1)

  // Closing a tab must not discard a paid result or permit another generation.
  const started=Promise.withResolvers(),finish=Promise.withResolvers()
  generate=(frame,signal)=>{started.resolve(signal);return finish.promise}
  const client=new AbortController()
  const flight=a.post(payload(1740),{},client.signal)
  const signal=await started.promise
  assert.deepEqual((await b.list()).pending,[1740])
  assert.equal((await b.get(1740)).status,404)
  assert.equal((await b.post(payload(1740))).status,409)
  assert.equal(calls,2)
  client.abort()
  await assert.rejects(flight,{name:'AbortError'})
  finish.resolve({image:webp})
  for(let n=0;n<100&&(await b.list()).pending.length;n++)await delay(20)
  assert.equal(signal.aborted,false)
  assert.equal((await b.get(1740)).status,200)
  assert.equal((await (await b.post(payload(1740))).json()).cached,true)
  assert.equal(calls,2)

  // Only definite rejections can release a reservation.
  generate=async()=>({status:402,error:'Credit insuficient'})
  assert.equal((await a.post(payload(980))).status,402)
  assert.deepEqual((await b.list()).pending,[])
  generate=async()=>({status:503,billable:false})
  assert.equal((await b.post(payload(980))).status,503)
  generate=async()=>({image:webp})
  assert.equal((await a.post(payload(980))).status,200)
  assert.equal((await a.post(payload(1015,{open:970,close:1015}))).status,200)
  assert.deepEqual((await b.list()).frames.map(f=>f.minute),[960,980,1015,1740])

  for(const [minute,handler] of [
    [1000,async()=>{throw new Error('do not leak credentials')}],
    [1020,async()=>({status:502,error:'do not leak credentials'})],
    [1040,async()=>({image:'https://example.invalid/result'})],
    [1060,async()=>({image:png.replace('image/png','image/jpeg')})]
  ]){
    generate=handler
    const before=calls
    const error=await a.post(payload(minute))
    assert.equal(error.status,502)
    const body=await error.json()
    assert.equal(body.pending,true)
    assert.doesNotMatch(body.error,/credentials/)
    assert.equal((await b.post(payload(minute))).status,409)
    assert.equal(calls,before+1)
  }
  assert.deepEqual((await b.list()).pending,[1000,1020,1040,1060])
  // Mode pairing is checked even when an existing slot would be a cache hit.
  const thermal=minute=>payload(minute,{},{mode:'thermal',reference:webp})
  const count=calls
  assert.equal((await b.post(thermal(960))).status,400)
  assert.equal((await b.thermal.post(payload(960))).status,400)
  assert.equal((await b.thermal.get(960)).status,404)
  assert.deepEqual(await b.thermal.list(),{frames:[],pending:[]})
  assert.equal(calls,count)
  generate=async()=>({image:png})
  const t=await (await a.thermal.post(thermal(960))).json()
  assert.equal(t.frame.url,'/api/day-camera/thermal/960')
  assert.equal(t.cached,false)
  assert.deepEqual(await (await b.thermal.post(thermal(960))).json(),{frame:t.frame,cached:true})
  assert.equal(calls,count+1)
  const result=await b.thermal.get(960)
  assert.equal(result.headers.get('content-type'),'image/png')
  const data=Buffer.from(await result.arrayBuffer())
  assert.deepEqual(data,Buffer.from(png.split(',')[1],'base64'))
  assert.deepEqual(await readFile(join(directory,'thermal','960','frame.png')),data)
  assert.equal((await b.get(960)).headers.get('content-type'),'image/webp')
  assert.equal((await a.thermal.post(thermal(1000))).status,200)
  generate=async()=>({status:502})
  assert.equal((await b.thermal.post(thermal(980))).status,502)
  assert.equal((await a.thermal.post(thermal(980))).status,409)
  assert.deepEqual((await b.thermal.list()).pending,[980])
  assert.deepEqual((await a.list()).pending,[1000,1020,1040,1060])
  assert.equal((await a.get(980)).status,200)
  assert.equal(calls,count+3)
  const file=join(directory,'960','frame.webp')
  const bytes=await readFile(file)
  bytes[0]^=1
  await writeFile(file,bytes)
  const before=calls
  assert.equal((await b.get(960)).status,409)
  await b.post(payload(960))
  assert.equal(calls,before)
  await checkProvider()
  console.log('OK: arhive locale separate RGB și termică, 40 de intervale fiecare, redare și protecție la facturare repetată.')
}finally{
  for(const server of servers){server.close();server.closeAllConnections()}
  assert.equal(dirname(resolve(directory)),resolve(tmpdir()))
  assert.ok(basename(directory).startsWith('festival-day-archive-'))
  await rm(directory,{force:true,recursive:true})
}
