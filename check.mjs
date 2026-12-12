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
