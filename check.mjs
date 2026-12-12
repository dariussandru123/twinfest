import esbuild from 'esbuild'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
function bundle(entry){
const {outputFiles}=esbuild.buildSync({stdin:{contents:entry,resolveDir:process.cwd(),loader:'jsx'},platform:'node',bundle:true,loader:{'.geojson':'json','.css':'empty'},write:false,packages:'external',format:'cjs'})
const mod={exports:{}}
new Function('require','module','exports',outputFiles[0].text)(require,mod,mod.exports)
return mod.exports
}
const {initial,validate,create,reshape,center,transform,kind}=bundle('export * from "./src/geo"')
const input=validate(initial)
assert.equal(input.features.length,380)
assert.equal(new Set(input.features.map(f=>f.properties.id)).size,380)
assert.equal(input.features.filter(f=>kind(f)==='stage').length,3)
const test=create('stage',[28.64,43.96],4)
const moved=transform(reshape(test,2,15),([x,y])=>[x+.002,y+.005])
assert.equal(moved.properties.area_m2,4*test.properties.area_m2)
assert.ok(Math.abs(center(moved)[0]-28.642)<1e-8)
const next=validate({...input,features:[...input.features,moved]})
assert.equal(next.features.length,381)
next.features.pop()
assert.deepEqual(validate(JSON.parse(JSON.stringify(next))),input)
assert.throws(()=>validate({type:'FeatureCollection',features:[{}]}))
const {readPlan}=bundle('export * from "./src/imports"')
const parse=(text,name)=>readPlan(new File([text],name))
const demo=await parse(fs.readFileSync('public/data/site.geojson'),'site.geojson')
assert.equal(demo.plan.features.length,380)
assert.equal(demo.estimated,0)
const csv=await parse('nume;tip;lat;lon\n"Scena; A";scenă;44,5;28,7\nPoarta;exit;44,51;28,72','demo.csv')
assert.equal(csv.estimated,2)
assert.equal(kind(csv.plan.features[0]),'stage')
assert.equal(csv.plan.features[1].geometry.type,'LineString')
assert.equal(csv.plan.features[0].properties.name,'Scena; A')
assert.equal((await parse('{"type":"MultiPoint","coordinates":[[23,45],[22,44]]}','demo.json')).plan.features.length,2)
await assert.rejects(parse('lat,lon\n91,27','demo.csv'))
await assert.rejects(parse('{"type":"Polygon","coordinates":[[[0,0],[1,1]]]}','demo.geojson'))
const {context,propose}=bundle('export * from "./src/gis"')
const base=csv.plan
const req=context(base,base.features[0].properties.id,'Mută scena la 20 m nord')
assert.equal(req.selected,0)
assert.equal(req.catalog.length,2)
assert.equal(JSON.stringify(req).includes('coordinates'),false)
const op={action:'edit',target:0,anchor:-1,east:0,north:20,scale:1,degrees:0,height:-1,name:'',kind:''}
const sceneRequest=context(input,null,'Mută Scena 02 20 m spre nord')
const requested=input.features.findIndex(f=>f.properties.name==='Scena 02')
const other=input.features.findIndex(f=>f.properties.name==='Center Stage')
const indices=new Set(sceneRequest.catalog.map(row=>row[0]))
assert.equal(sceneRequest.selected,requested)
assert.equal(sceneRequest.catalog.length,1)
assert.equal(sceneRequest.catalog[0][0],requested)
assert.throws(()=>propose(input,{operations:[{...op,target:requested,north:-20}]},indices,sceneRequest),/deplasării/)
assert.equal(context(input,null,'Mută Scena 02 cu 20 m spre nord și adaugă un bar').catalog.length,380)
assert.throws(()=>propose(input,{operations:[{...op,target:other,anchor:other}]},indices,sceneRequest),/alt element/)
const movedStage=propose(input,{operations:[{...op,target:requested}]},indices,sceneRequest)
assert.equal(movedStage.after[0].properties.name,'Scena 02')
assert.ok(Math.abs((center(movedStage.after[0])[1]-center(input.features[requested])[1])*111320-20)<.001)
assert.deepEqual(movedStage.next.features[other],input.features[other])
const runOps=(...operations)=>propose(base,{operations,message:'Plan'},new Set([0,1]))
const proposal=runOps(op,{...op,action:'add',kind:'bar',target:-1,anchor:0,east:40,north:0},
 {...op,action:'copy',scale:2,degrees:30,height:7,name:'Nou'},{...op,action:'delete',target:1})
assert.equal(proposal.next.features.length,3)
assert.equal(proposal.old.length,2)
assert.equal(kind(proposal.after[1]),'bar')
assert.equal(proposal.after[2].properties.name,'Nou')
assert.equal(proposal.after[2].properties.height_m,7)
assert.ok(Math.abs((center(proposal.after[0])[1]-44.5)*111320-20)<.001)
assert.equal(base.features.length,2)
assert.equal(center(base.features[0])[1],44.5)
for(const bad of [{action:'run'},{target:7},{scale:-1},{north:6000},{kind:'bad'},{anchor:64}])
 assert.throws(()=>runOps({...op,...bad}))
assert.throws(()=>runOps(op,op))
assert.throws(()=>runOps(...[0,1].map(target=>({...op,target,action:'delete'}))))
console.log('OK: import GeoJSON / CSV, AI operations, original unchanged, invalid edits rejected')
const {within,perimeter}=bundle('export * from "./src/perimeter"')
const rectangle=(w,s,e,n)=>[[w,s],[e,s],[e,n],[w,n],[w,s]]
const polygon=(...coordinates)=>({geometry:{type:'Polygon',coordinates}})
const square=rectangle(0,0,10,10)
const notch=[[0,0],[10,0],[10,10],[6,10],[6,3],[4,3],[4,10],[0,10],[0,0]]
assert.ok(within(polygon(square),[[square]]))
assert.ok(!within(polygon(rectangle(2,2,8,7)),[[notch]]))
assert.ok(!within(polygon(rectangle(2,2,8,7)),[[square,rectangle(4,4,5,5)]]))
assert.ok(!within({geometry:{type:'LineString',coordinates:[[1,7],[9,7]]}},[[notch]]))
assert.ok(within(polygon(square),[[rectangle(0,0,5,10)],[rectangle(5,0,10,10)]]))
assert.ok(!within(polygon(square),[[rectangle(0,0,4.99,10)],[rectangle(5,0,10,10)]]))
const zone=input.features.findIndex(f=>f.properties.id==='surf-125')
const zoneId=input.features[zone].properties.id
const zoneReq=context(input,zoneId,'Adaugă 12 baruri în stânga jos în zona selectată')
const zoneIds=new Set(zoneReq.catalog.map(row=>row[0]))
const grid=Array.from({length:12},(_,i)=>({...op,action:'add',target:-1,anchor:zone,kind:'bar',
  name:'BAR '+(17+i),east:-90+22*(i%4),north:-120+30*Math.floor(i/4),height:3.6}))
const bars=propose(input,{operations:grid},zoneIds,zoneReq)
assert.equal(bars.adjusted,true)
assert.equal(bars.after.length,12)
assert.ok(bars.after.every(f=>within(f,[input.features[zone].geometry.coordinates])))
assert.ok(Math.abs((center(bars.after[4])[1]-center(bars.after[0])[1])*111320-30)<.01)
const allIndices=new Set(input.features.map((f,i)=>i))
assert.throws(()=>propose(input,{operations:grid},zoneIds,{...zoneReq,prompt:'La 120 m sud'}),/depășește/)
assert.throws(()=>propose(input,{operations:[{...grid[0],scale:20}]},zoneIds,zoneReq),/depășește/)
const del={...op,action:'delete',target:other}
const cleanZone=context(bars.next,zoneId,'Șterge barurile din zona selectată')
assert.ok(!cleanZone.catalog.some(row=>row[0]===other))
assert.throws(()=>propose(input,{operations:[del]},allIndices,cleanZone),/depășește/)
assert.throws(()=>propose(input,{operations:[{...del,target:zone}]},allIndices,cleanZone),/delimitează/)
const insideDelete={...del,target:input.features.length}
const cleanIds=new Set(cleanZone.catalog.map(row=>row[0]))
assert.equal(propose(bars.next,{operations:[insideDelete]},cleanIds,cleanZone).next.features.length,391)
assert.throws(()=>propose(bars.next,{operations:[insideDelete,del]},new Set([...cleanIds,other]),cleanZone))
assert.equal(bars.next.features.length,392)
assert.throws(()=>propose(bars.next,{operations:[insideDelete]},cleanIds,zoneReq),/nesolicitată/)
const far={...grid[0],east:2200}
assert.throws(()=>propose(input,{operations:[far]},allIndices),/depășește/)
assert.throws(()=>propose(input,{operations:[{...op,target:requested,north:2500}]},allIndices),/depășește/)
assert.throws(()=>propose(input,{operations:[{...op,action:'copy',target:requested,north:2500}]},allIndices),/depășește/)
console.log('OK: terrain union, concavity, holes, surf-125 grid 12/12, strict distances, atomic deletes')
global.window={innerWidth:1280,maplibregl:require('maplibre-gl')}
const {default:App}=bundle('export {default} from "./src/app.jsx"')
const html=require('react-dom/server').renderToStaticMarkup(require('react').createElement(App))
assert.ok(html.includes('380 elemente')&&html.includes('Asistent GIS')&&html.includes('NIBIRU'))
console.log('OK: 380 features, create/resize/rotate/move, round trip, validation, initial React render')

// Simulated per-frame counts, fresh coverage and overlap handling.
const video=bundle('export * from "./src/festival/monitoring"')
const reading=(id,t,count,sector=0)=>({id,t,count,zone:0,sector})
const estimates=video.aggregate([
  reading('pole',0,98),reading('pole',5,900),reading('pole',10,100),
  reading('pole',10,100),reading('drone',10,110),
  reading('next',5,52,1),reading('expired',-6,500,2),reading('future',11,30,3)
],10)
assert.equal(estimates.get('0/0'),105)
assert.equal(estimates.get('0/1'),52)
assert.equal(estimates.size,2)
const areaNames=['A','B','C','D','E','F']
const liveSample=video.snapshot(0,areaNames)
assert.equal(liveSample.online,31)
assert.equal(liveSample.zones[5].n,null)
assert.equal(liveSample.total,liveSample.covered.reduce((n,z)=>n+z.n,0))
assert.equal(video.snapshot(0,[null,null,null,null,null,'F']).total,null)
assert.equal(video.snapshot(5,areaNames).sources[0].t,5)
assert.equal(video.snapshot(5,areaNames).sources.find(d=>d.drone).t,0)
assert.equal(video.snapshot(10,areaNames).sources.find(d=>d.drone).t,10)
assert.notEqual(liveSample.total,video.snapshot(5,areaNames).total)
assert.equal(video.historyFor(liveSample,15,0).at(-1).total,liveSample.zones[0].n)
assert.equal(video.historyFor(liveSample,5,5).length,0)
for(const duration of [5,15,60]){
  const series=video.historyFor(liveSample,duration)
  assert.equal(series.at(-1).total,liveSample.total)
  assert.equal(series[0].total,video.snapshot(-duration*60,areaNames.slice(0,5)).total)
}
console.log('OK: frame intervals, smoothing, overlap, stale and missing coverage, comparable history')
// The same application serves GIS and the event pages, including offline.
const {App:Festival,projectPlan,stageNames}=bundle(`
  export {App} from "./src/festival/App"
  export {projectPlan,stageNames} from "./src/festival/plan"
`)
const renderPage=initialPage=>require('react-dom/server').renderToStaticMarkup(
  require('react').createElement(Festival,{initialPage}))
const login=renderPage()
assert.match(login,/Alege un profil/)
assert.equal((login.match(/name="account"/g)||[]).length,4)
assert.doesNotMatch(renderPage('teren'),/Asistent GIS/)
const demoAs=id=>{global.sessionStorage={getItem:key=>key==='festival-twin:demo-user'?id:null}}
demoAs('invalid')
assert.match(renderPage('configurare'),/Alege un profil/)
demoAs('daria')
assert.doesNotMatch(renderPage('acasa'),/href="#(teren|echipa|configurare|simulare|scenarii)"/)
assert.doesNotMatch(renderPage('program'),/Adaugă artist|Importă programul/)
assert.doesNotMatch(renderPage('camere'),/Adaugă sursă/)
assert.match(renderPage('teren'),/Evoluția publicului/)
demoAs('luca')
assert.match(renderPage('scenarii'),/Compară scenarii/)
assert.doesNotMatch(renderPage('simulare'),/Deschide Teren GIS/)
assert.doesNotMatch(renderPage('alerte'),/Preferințe/)
demoAs('andrei')
assert.match(renderPage('teren'),/Asistent GIS/)
assert.match(renderPage('program'),/Adaugă artist/)
assert.doesNotMatch(renderPage('echipa'),/Adaugă membru/)
demoAs('mara')
assert.match(renderPage('echipa'),/Adaugă membru/)
console.log('OK: demo login, invalid session, four role profiles, route and action permissions')
const landing=renderPage()
assert.match(landing,/data-theme="light"/)
assert.match(landing,/role="switch" aria-checked="false"/)
assert.doesNotMatch(landing.match(/<aside[^>]*id="festival-nav".*?<\/aside>/s)[0],/Asistent AI|Ajutor/)
assert.match(landing,/class="event-tools".*?aria-label="Asistent AI".*?aria-label="Ajutor"/s)
try{
  global.localStorage={getItem:key=>key==='festival-twin:theme'?'dark':null}
  const night=renderPage()
  assert.match(night,/data-theme="dark"/)
  assert.match(night,/role="switch" aria-checked="true"/)
  assert.match(renderPage('teren'),/data-theme="dark"/)
}finally{delete global.localStorage}
assert.match(landing,/href="#acasa" aria-current="page"/)
assert.ok(landing.includes('Evoluția publicului')&&!landing.includes('Asistent GIS'))
assert.ok(renderPage('teren').includes('Asistent GIS'))
assert.ok(renderPage('configurare').includes('Secțiunea de configurat'))
assert.doesNotMatch(renderPage('configurare'),/>0[1-8](?:<| · )/)
const pages=Array.from(landing.matchAll(/href="#([a-z]+)"/g),match=>match[1])
assert.equal(new Set(pages).size,11)
for(const name of pages){
  const screen=renderPage(name)
  assert.match(screen,new RegExp('href="#'+name+'"[^>]*aria-current="page"'))
  assert.doesNotMatch(screen,/NaN|undefined|Infinity/)
  assert.doesNotMatch(screen,/venituri|sponsori|vânzări|încasări|bilete scanate|mil\. lei/i)
}
assert.equal(projectPlan(input).polygons.length,380)
assert.equal(projectPlan(input).markers.filter(Boolean).length,6)
assert.equal(stageNames(input)[0],'Center Stage')
const projected=projectPlan(input).markers[2]
assert.ok(projectPlan(movedStage.next).markers[2].y < projected.y)
const imported=create('stage',[25,45],1)
imported.properties.name='Test stage'
try{
  global.localStorage={getItem:()=>JSON.stringify({...input,name:'Venue test',features:[imported]})}
  for(const page of ['teren','acasa','program','simulare','live']){
    const markup=renderPage(page)
    assert.ok(markup.includes('Venue test'))
    if(page!=='teren')assert.ok(markup.includes('Test stage'))
    assert.doesNotMatch(markup,/NaN|undefined|Infinity/)
  }
  global.localStorage={getItem:()=>JSON.stringify({...input,features:[create('parking',[25,45],1)]})}
  assert.ok(renderPage('simulare').includes('Lipsesc zonele'))
  assert.ok(renderPage('live').includes('nu include scene'))
  for(const name of ['acasa','camere','raport','alerte']){
    assert.doesNotMatch(renderPage(name),/NaN|undefined|Infinity/)
  }
}finally{delete global.localStorage}
delete global.sessionStorage
console.log('OK: integrated GIS + 10 event pages, shared plan, updated stage, custom imports')

// Check the background switch without network calls or a live CARTO account.
const {setBase}=bundle('export * from "./src/map"')
const layers=[{id:'floor'}], sources={elements:{}}
const map={
 getStyle:()=>({layers,sources}),
 getPitch:()=>46,
 setGlyphs:()=>{},
 addSource:(key,src)=>{sources[key]=src},
 getSource:key=>sources[key],
 removeSource:key=>{delete sources[key]},
 addLayer:(layer,before)=>layers.splice(layers.findIndex(x=>x.id===before),0,layer),
 removeLayer:key=>layers.splice(layers.findIndex(x=>x.id===key),1),
 fire:(_,e)=>{throw e.error}
}
const originalFetch=global.fetch
try{
 global.fetch=async url=>{
   assert.equal(url,'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json')
   return Response.json({glyphs:'https://example.test/{fontstack}/{range}.pbf',sources:{carto:{type:'vector'}},layers:[
     {id:'roads',type:'line',source:'carto','source-layer':'roads'},
     {id:'labels',type:'symbol',source:'carto',layout:{'text-font':['Regular']}}
   ]})
 }
 setBase(map,'Străzi')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(sources['street-carto'].type,'vector')
 assert.equal(layers.at(-1).id,'floor')
 for(const name of ['artery','shore','city3d','towns','road-text','black-sea']){
   assert.ok(layers.some(l=>l.id==='street-'+name))
 }
 setBase(map,'Satelit')
 assert.deepEqual(layers.map(l=>l.id),['photo','floor'])
 setBase(map,'Străzi')
 setBase(map,'Plan')
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(layers,[{id:'floor'}])
 assert.deepEqual(sources,{elements:{}})
 console.log('OK: CARTO vector style, satellite, cancelled layer load and offline plan')
}finally{global.fetch=originalFetch}

// Exercise the real HTTP handler with a simulated provider, without spending credits.
const {aiRoute,resolveConfig}=await import('./openrouter.mjs')
const {createServer}=await import('node:http')
const local=resolveConfig('OPENROUTER_API_KEY=local-test\nOPENROUTER_MODEL=openai/gpt-6.3-astra',
 {OPENROUTER_API_KEY:'other-test',OPENROUTER_MODEL:'unknown/model'})
assert.equal(local.model,'openai/gpt-6.3-astra')
assert.equal(local.key,'local-test')
const testServer=createServer((req,res)=>aiRoute(req,res,()=>local))
await new Promise(resolve=>testServer.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+testServer.address().port
const post=(payload,source=origin)=>originalFetch(origin+'/api/gis',{method:'POST',
 headers:{origin:source,'Content-Type':'application/json'},body:JSON.stringify(payload)})
try{
 const status=await (await originalFetch(origin+'/api/gis')).json()
 assert.equal(status.configured,true)
 assert.equal(JSON.stringify(status).includes('local-test'),false)
 assert.equal((await post(req,'http://other.test')).status,403)
 assert.equal((await post({prompt:'test'})).status,400)
 global.fetch=async (url,options)=>{
   assert.equal(url,'https://openrouter.ai/api/v1/chat/completions')
   assert.equal(options.headers.Authorization,'Bearer local-test')
   assert.equal(JSON.parse(options.body).model,local.model)
   assert.equal('temperature' in JSON.parse(options.body),false)
   assert.equal(JSON.parse(options.body).response_format.type,'json_schema')
   return Response.json({choices:[{message:{content:JSON.stringify({message:'Propunere',operations:[op]})}}]})
 }
 const edits=await (await post(req)).json()
 assert.deepEqual(edits.operations,[op])
 global.fetch=async()=>new Response(null,{status:401})
 assert.equal((await post(req)).status,401)
 global.fetch=async()=>Response.json({error:{message:'No endpoints for requested parameters'}},{status:404})
 const unavailable=await post(req)
 assert.equal(unavailable.status,502)
 const problem=await unavailable.json()
 assert.ok(problem.error.includes('OpenRouter')&&problem.error.includes(local.model)&&problem.error.includes('JSON Schema'))
 let calls=0
 global.fetch=async (url,options)=>{
   calls++
   const request=JSON.parse(options.body)
   assert.equal(request.model,local.model)
   if(request.response_format)return Response.json({error:{message:'No endpoints for requested parameters'}},{status:404})
   assert.ok(request.messages[0].content.includes('Return only valid JSON'))
   return Response.json({choices:[{message:{content:JSON.stringify({message:'Ok',operations:[op]})}}]})
 }
 assert.deepEqual((await (await post(req)).json()).operations,[op])
 assert.equal(calls,2)
 console.log('OK: GPT-6.3 request, JSON fallback, exact named stage and 20 m north')
 const {gisRequest}=bundle('export * from "./src/gis-service"')
 global.location={protocol:'http:',origin}
 global.fetch=async()=>Response.json({error:'OpenRouter (404)'},{status:404})
 await assert.rejects(gisRequest(),/OpenRouter \(404\)/)
 global.fetch=async()=>new Response(null,{status:404})
 await assert.rejects(gisRequest(),/Ruta AI/)
 console.log('OK: OpenRouter config priority, simulated completion, auth failure and provider vs local 404')
}finally{
 global.fetch=originalFetch
 testServer.close()
 delete global.location
}

// General AI assistant: the snapshot from the demo state, then the streaming route with a simulated provider.
{
 const A=bundle(`
  export {assistantContext} from "./src/festival/assistant"
  export {fromDemo} from "./src/festival/lineup"
  export {demoLineup,demoIssues} from "./src/festival/ui"
  export {snapshot} from "./src/festival/monitoring"
  export {zoneNames,stageNames} from "./src/festival/plan"
  export {initial} from "./src/geo"
  export {accounts} from "./src/festival/access"
 `)
 const monitor=A.snapshot(300,A.zoneNames(A.initial))
 const ctx=A.assistantContext({user:A.accounts[0],sections:[['acasa','Panou general']],page:'Panou general',
  event:{name:'NIBIRU',dates:'16 – 18 iulie 2027',place:'Costinești',total:'150000',day1:'69000',day2:'82000',day3:'74000',open:'16:00',close:'05:00'},
  plan:A.initial,stages:A.stageNames(A.initial),shows:A.fromDemo(A.demoLineup),monitor,issues:A.demoIssues(monitor),status:{},
  members:A.accounts,variants:[],saved:[],scenario:0,config:{step:0,details:{}}})
 assert.equal(ctx.program.seturi.length,49)
 assert.ok(ctx.program.verificari.pesteCapacitate.some(t=>t.startsWith('Martin Garrix')))
 assert.equal(ctx.acum.peScene[0].acum,'Martin Garrix (21:15–23:15)')
 assert.equal(ctx.utilizator.pages[0].id,'acasa')
 assert.ok(JSON.stringify(ctx).length<100000)
 const {assistantRoute}=await import('./assistant.mjs')
 const server=createServer((req,res)=>assistantRoute(req,res,()=>local))
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const at='http://127.0.0.1:'+server.address().port
 const ask=(body,source=at)=>originalFetch(at+'/api/assistant',{method:'POST',headers:{origin:source,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const question={messages:[{role:'user',content:'Ce alerte sunt?'}],context:{eveniment:{nume:'NIBIRU'}}}
 const stream=lines=>new Response(new ReadableStream({start(c){for(const l of lines)c.enqueue(new TextEncoder().encode(l+'\n\n'));c.close()}}),{headers:{'Content-Type':'text/event-stream'}})
 try{
  assert.equal((await (await originalFetch(at+'/api/assistant')).json()).model,local.model)
  assert.equal((await ask(question,'http://other.test')).status,403)
  assert.equal((await ask({messages:[{role:'assistant',content:'x'}],context:{}})).status,400)
  let sent
  global.fetch=async(url,options)=>{
   assert.equal(url,'https://openrouter.ai/api/v1/chat/completions')
   sent=JSON.parse(options.body)
   return stream([': OPENROUTER PROCESSING','data: {"choices":[{"delta":{"content":"Două "}}]}','data: {"choices":[{"delta":{"content":"alerte."},"finish_reason":"stop"}]}','data: [DONE]'])
  }
  const lines=(await (await ask(question)).text()).trim().split('\n').map(l=>JSON.parse(l))
  assert.deepEqual(lines.map(l=>l.delta??(l.done&&'done')),['Două ','alerte.','done'])
  assert.equal(sent.stream,true)
  assert.equal(sent.model,local.model)
  assert.ok(sent.messages[0].role==='system'&&sent.messages[0].content.includes('"NIBIRU"'))
  global.fetch=async()=>stream(['data: {"error":{"message":"down"},"choices":[{"finish_reason":"error"}]}'])
  assert.ok(JSON.parse(await (await ask(question)).text()).error.includes('OpenRouter'))
  global.fetch=async()=>new Response(null,{status:402})
  assert.equal((await ask(question)).status,402)
  console.log('OK: assistant snapshot of the demo, streamed answer, provider error mid-stream and before it')
 }finally{
  global.fetch=originalFetch
  server.close()
 }
}

// Lineup: CSV import, days and stages, overlaps, round trip, popularity, crowd estimates, demo lineup.
{
const L=bundle('export * from "./src/festival/lineup"')
const days=['Vineri, 16 iulie','Sâmbătă, 17 iulie','Duminică, 18 iulie'],stages=['Center Stage','Scena 01','Scena 02']
assert.equal(L.minutes('22:30'),1350);assert.equal(L.minutes('01:15'),1515);assert.equal(L.minutes('5.59'),1799)
assert.equal(L.minutes('25:00'),null);assert.equal(L.minutes('abc'),null);assert.equal(L.clockText(1515),'01:15')
assert.deepEqual(['2','sâmbătă','Duminica','16 iulie','2027-07-18','Ziua 3','luni','5'].map(v=>L.dayIndex(v,days)),[1,1,2,0,2,2,null,null])
assert.deepEqual(['center stage','2','Scena 02','scena 01','Main',''].map(v=>L.stageIndex(v,stages)),[0,1,2,1,null,null])
const csv='﻿Artist;Zi;Scenă;Început;Sfârșit;Gen\n"Smiley; live";2;Center Stage;22:00;23:30;pop\nINNA;2;center stage;23:00;00:30;dance\n'+
 ';1;Scena 01;20:00;21:00;\nGolan;3;Scena 9;21:00;22:00;\nVama;1;Scena 02;23:00;22:00;\nPriku;1;2;20:00;;\nRaresh;Vineri;Scena 01;;;\nCosmin;1;Scena 01;02:00;07:00;\n'
const read=L.readLineup(csv,{days,stages})
assert.deepEqual(read.sets.map(s=>s.name),['Smiley; live','INNA','Golan','Vama','Priku','Raresh','Cosmin'])
const smiley=read.sets[0],inna=read.sets[1]
assert.deepEqual([smiley.day,smiley.s,smiley.start,smiley.end,smiley.genre],[1,0,1320,1410,'pop'])
assert.equal(inna.start,null)
assert.ok(read.problems.some(p=>p.line===3&&p.text.includes('suprapune')))
assert.ok(read.problems.some(p=>p.line===4&&p.text.includes('Lipsește')))
assert.ok(read.problems.some(p=>p.text.includes('Scena 9')))
assert.equal(read.sets[2].s,null)
assert.ok(read.problems.some(p=>p.text.startsWith('Vama')&&p.text.includes('înaintea')))
assert.equal(read.sets[4].start,null)
assert.deepEqual([read.sets[5].day,read.sets[5].s,read.sets[5].start],[0,1,null])
assert.ok(read.problems.some(p=>p.text.startsWith('Cosmin')&&p.text.includes('iese din program')))
assert.throws(()=>L.readLineup('zi,scena\n1,2\n',{days,stages}),/coloana artist/)
assert.throws(()=>L.readLineup('artist\n"Open\n',{days,stages}),/Ghilimele/)
const back=L.readLineup(L.toCSV(read.sets,{stages}),{days,stages}).sets
assert.deepEqual(back.map(s=>[s.name,s.day,s.s,s.start,s.end]),read.sets.map(s=>[s.name,s.day,s.s,s.start,s.end]).sort((a,b)=>(a[1]??9)-(b[1]??9)||(a[2]??9)-(b[2]??9)||(a[3]??0)-(b[3]??0)))
assert.equal(L.readLineup(L.template(stages),{days,stages}).sets.length,6)
const P=bundle('export * from "./src/festival/popularity"')
assert.equal(P.popularity({fans:1e7}),100);assert.equal(P.popularity({fans:1000}),0);assert.equal(P.popularity({fans:0}),0)
assert.equal(P.popularity({fans:1e5,listeners:1e6}),63);assert.equal(P.popularity({}),null)
assert.deepEqual([0,1,20,21,100].map(P.attraction),[1,1,1,2,5])
assert.equal(P.pull(70,70),1);assert.ok(Math.abs(P.pull(45,70)-10**-.5)<1e-12)
const profiled=L.withProfile({...read.sets[1]},{found:true,name:'INNA',popularity:80,deezer:{deezer:288252,fans:1885294,picture:'p',link:'l'},lastfm:{found:true,listeners:2e6,tags:['dance']}})
assert.deepEqual([profiled.pop.score,profiled.score,profiled.pop.deezer.id],[80,4,288252])
assert.equal(L.planningScore({score:3}),50);assert.equal(L.planningScore({}),null)
const pool=[{id:'a',name:'A',day:null,s:null,start:null,end:null},{id:'b',name:'B',day:0,s:0,start:1200,end:1320},{id:'c',name:'C',day:null,s:null,start:null,end:null}]
assert.equal(L.clash([pool[1]],{...pool[1],id:'x',start:1300,end:1400}).id,'b')
// Crowds: the day's headliner draws 90% of the day; 10× fewer fans (25 points) draw about a third of that.
const act=(id,s,start,end,score,day=0)=>({id,name:id,day,s,start,end,score,pop:null})
const people=[100000,50000]
let crowd=L.crowds([act('H',0,1300,1400,5),act('A',1,1100,1200,4),act('U',null,null,null,3)],people)
assert.deepEqual([crowd.get('H').count,crowd.get('H').headliner,crowd.get('A').count,crowd.get('A').headliner,crowd.has('U')],[90000,true,35850,false,false])
// While the headliner plays, an overlapping act gets only who is left; its peak comes once the headliner ends.
crowd=L.crowds([act('H',0,1300,1400,5),act('B',1,1300,1400,4),act('C',2,1350,1450,4)],people)
assert.deepEqual(['H','B','C'].map(id=>crowd.get(id).count),[90000,10000,35850])
// Acts with the same pull share the crowd, and no one is the headliner. Days are counted separately.
crowd=L.crowds([act('X',0,1300,1400,5),act('Y',1,1300,1400,5),act('Z',0,1300,1400,3,1)],people)
assert.deepEqual([crowd.get('X').count,crowd.get('Y').count,crowd.get('X').headliner,crowd.get('Z').count,crowd.get('Z').headliner],[50000,50000,false,45000,true])
// A measured popularity wins over the manual attraction; unknown popularity counts as attraction 3.
crowd=L.crowds([act('H',0,1300,1400,5),{...act('M',1,1100,1200,1),pop:{score:90}},act('N',2,1200,1300,null)],people)
assert.deepEqual([crowd.get('M').count,crowd.get('N').count],[90000,14250])
assert.deepEqual(L.attendance({total:'150000',day1:'69.000',day2:'',day3:'x'}),[69000,150000,150000])
assert.deepEqual(L.attendance({}),[150000,150000,150000])
// Special moments: a 'tip' column that survives a CSV round trip, manual pull, never the headliner.
const tpl=L.readLineup(L.template(stages),{days,stages}).sets
assert.deepEqual(tpl.filter(L.isEvent).map(s=>[s.name,s.score]),[['Foc de artificii',3]])
assert.deepEqual(L.readLineup(L.toCSV(tpl,{stages}),{days,stages}).sets.filter(L.isEvent).map(s=>s.name),['Foc de artificii'])
crowd=L.crowds([act('H',0,1300,1400,4),{...act('F',0,1400,1415,5),kind:'event'}],people)
assert.deepEqual([crowd.get('F').headliner,crowd.get('F').count,crowd.get('H').headliner],[false,90000,false])
// Popularity bands: 80+, 60–79, 40–59, under 40; unknown counts as attraction 3.
assert.deepEqual([{pop:{score:85}},{pop:{score:60}},{score:3},{pop:{score:10}},{}].map(L.tier),[0,1,2,3,2])
const demo=L.fromDemo([[1,0,1275,1395,'Martin Garrix','EDM',5]])
assert.deepEqual(demo.map(s=>[s.id,s.name,s.day,s.s,s.start,s.end,s.score,s.source]),[['demo27-0','Martin Garrix',1,0,1275,1395,5,'demo']])
try{
  let stored=JSON.stringify({type:'FeatureCollection',features:[]})
  global.localStorage={getItem:()=>stored,setItem:(k,v)=>{stored=v}}
  assert.equal(L.loadLineup('demo'),'demo')
  L.saveLineup([{...smiley},{name:'',day:1},{name:'X',start:1300,end:1200,day:9}])
  const loaded=L.loadLineup('demo')
  assert.deepEqual(loaded.map(s=>[s.name,s.day,s.start]),[['Smiley; live',1,1320],['X',null,null]])
  // The old invented demo artists are replaced by the current demo; artists added by hand stay.
  L.saveLineup([{id:'demo-0-3',name:'Evan Kross',day:0,s:0,start:1080,end:1155},{id:'demo-1-0',name:'Luna Rae',day:1,s:1,start:1095,end:1185}])
  assert.equal(L.loadLineup('demo'),'demo')
  L.saveLineup([{id:'demo-0-3',name:'Evan Kross',day:0,s:0,start:1080,end:1155},{id:'own',name:'Own act',day:1}])
  assert.deepEqual(L.loadLineup([{id:'demo27-0',name:'Martin Garrix'}]).map(s=>s.name),['Martin Garrix','Own act'])
  // A demo saved before version 2 gets the demo moments once, where they fit.
  stored=JSON.stringify({version:1,sets:[{id:'demo27-0',name:'Irina Rimes',day:0,s:0,start:1080,end:1155}]})
  const withMoments=L.fromDemo([[0,0,1080,1155,'Irina Rimes','pop',2],[0,0,1060,1080,'Ceremonia de deschidere','ceremonie',3,'event'],[0,0,1100,1120,'Ciocnire','',3,'event']])
  assert.deepEqual(L.loadLineup(withMoments).map(s=>s.name),['Irina Rimes','Ceremonia de deschidere'])
  L.saveLineup(L.loadLineup(withMoments))
  assert.deepEqual([JSON.parse(stored).version,L.loadLineup(withMoments).length],[2,2])
}finally{delete global.localStorage}
console.log('OK: lineup CSV (days, stages, overlaps, bad rows), CSV round trip, popularity, crowd estimates, moments, bands, attendance, demo lineup, saved lineup')
}

// Artist lookups with simulated providers. Keys never appear in answers.
{
const {artistRoute,fold}=await import('./artists.mjs')
const {createServer}=await import('node:http')
const realFetch=globalThis.fetch
const env={LASTFM_API_KEY:'lf-secret-test',OPENROUTER_API_KEY:'or-secret-test'}
const server=createServer((req,res)=>artistRoute(req,res,async()=>env))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
const get=path=>realFetch(base+path).then(async r=>({status:r.status,body:await r.json(),text:''}))
let calls=[]
try{
  global.fetch=async url=>{
    calls.push(String(url))
    if(String(url).includes('search/artist'))return Response.json({data:[{id:2,name:'Carla Dreams Tribute',nb_fan:10},{id:5439470,name:"Carla's Dreams",nb_fan:80911,picture_medium:'img',link:'dz'}]})
    if(String(url).includes('audioscrobbler'))return String(url).includes('Nobody')?Response.json({error:6,message:'not found'}):Response.json({artist:{name:"Carla's Dreams",url:'lf',stats:{listeners:'250000',playcount:'9000000'},tags:{tag:[{name:'pop'},{name:'moldova'}]}}})
    return Response.json({error:{message:'unexpected'}})
  }
  assert.equal(fold("Carla's  Dreams"),'carla s dreams')
  const status=await get('/api/artists/status')
  assert.deepEqual(status.body,{lastfm:true,openrouter:true})
  assert.equal((await get('/api/artists/search?q=a')).status,400)
  const found=await get('/api/artists/search?q=carla')
  assert.equal(found.body.results.length,2);assert.equal(found.body.results[1].fans,80911)
  const prof=await get('/api/artists/profile?name='+encodeURIComponent("carla's dreams"))
  assert.deepEqual([prof.body.found,prof.body.approx,prof.body.deezer.deezer,prof.body.lastfm.listeners],[true,false,5439470,250000])
  assert.ok(prof.body.popularity>40&&prof.body.popularity<70)
  assert.ok(calls.some(u=>u.includes('api_key=lf-secret-test')))
  for(const r of [status,found,prof])assert.equal(JSON.stringify(r.body).includes('secret'),false)
  const n=calls.length
  await get('/api/artists/profile?name='+encodeURIComponent("Carla's Dreams"))
  assert.equal(calls.length,n,'profile answers are cached')
  global.fetch=async url=>String(url).includes('audioscrobbler')?Response.json({error:6}):Response.json({data:[]})
  const none=await get('/api/artists/profile?name=Nobody%20Here')
  assert.deepEqual([none.body.found,none.body.popularity],[false,null])
  global.fetch=async()=>{throw Error('offline')}
  assert.equal((await get('/api/artists/search?q=offline%20test')).status,502)

  console.log('OK: Deezer search, profile match + Last.fm + cache, not found, offline')
}finally{global.fetch=realFetch;server.close()}
}

// Keys live only in .env / .env.openrouter (git-ignored). Fail if one leaks into any other file,
// including the built pages, or if .gitignore stops covering the env files.
{
const {parseEnv}=await import('node:util')
assert.ok(fs.readFileSync('.gitignore','utf8').split(/\r?\n/).includes('.env*'),'.gitignore trebuie să conțină .env*')
const secrets=['.env','.env.openrouter'].flatMap(name=>{try{return Object.values(parseEnv(fs.readFileSync(name,'utf8')))}catch{return []}})
  .filter(v=>typeof v==='string'&&v.length>=12)
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>
  e.name==='node_modules'||e.name==='.git'||e.name.startsWith('.env')?[]:e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name])
const leaks=[]
for(const file of walk('.')){
  if(fs.statSync(file).size>30e6)continue
  const text=fs.readFileSync(file,'latin1')
  if(/sk-or-v1-[A-Za-z0-9]{20,}/.test(text))leaks.push(file+' (cheie OpenRouter)')
  if(secrets.some(v=>text.includes(v)))leaks.push(file+' (valoare din .env)')
}
assert.deepEqual(leaks,[],'Chei găsite în afara fișierelor .env: '+leaks.join(', '))
console.log('OK: keys only in git-ignored .env files ('+secrets.length+' local values checked, built pages included)')
}
