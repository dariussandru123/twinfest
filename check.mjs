import esbuild from 'esbuild'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import './check-carto.mjs'
import './check-camera.mjs'
import './check-alert-frame.mjs'
import './check-day-camera-plan.mjs'
import './check-day-archive.mjs'
import './check-day-client.mjs'
import './check-day-local.mjs'
import './check-day-assets.mjs'
import './check-vision.mjs'
import './check-photo-geo.mjs'
import './check-photo-live.mjs'
import './check-forecast.mjs'
import './check-parallel.mjs'
import './check-pedestrians.mjs'
import './check-notices.mjs'
import './check-simulation-events.mjs'
import './check-motion.mjs'
import './check-entrance.mjs'
import './check-render-crowd.mjs'
import './check-comms.mjs'
import {cameraRevision} from './src/festival/camera-profile.js'
import {afterPagePaint} from './src/festival/page-change.js'
{
 const frames=new Set(),timeouts=new Set(),pages=[]
 const host={
  requestAnimationFrame(fn){frames.add(fn);return fn},cancelAnimationFrame(fn){frames.delete(fn)},
  setTimeout(fn){timeouts.add(fn);return fn},clearTimeout(fn){timeouts.delete(fn)}
 }
 function tick(queue){for(const fn of [...queue]){queue.delete(fn);fn()}}
 const cancel=afterPagePaint(()=>pages.push('camere'),host)
 tick(frames)
 assert.deepEqual(pages,[])
 cancel()
 afterPagePaint(()=>pages.push('alerte'),host)
 tick(frames)
 assert.deepEqual(pages,[])
 tick(frames)
 assert.deepEqual(pages,['alerte'])
 assert.equal(timeouts.size,0)
 afterPagePaint(()=>pages.push('live'),host)
 tick(timeouts)
 tick(frames)
 assert.equal(frames.size,0)
 assert.deepEqual(pages,['alerte','live'])
 console.log('OK: page indicator paints first, pending navigation cancels, background fallback opens once')
}
const require=createRequire(import.meta.url)
function bundle(entry){
const {outputFiles}=esbuild.buildSync({stdin:{contents:entry,resolveDir:process.cwd(),loader:'jsx'},platform:'node',bundle:true,loader:{'.geojson':'json','.css':'empty'},write:false,packages:'external',format:'cjs'})
const mod={exports:{}}
new Function('require','module','exports',outputFiles[0].text)(require,mod,mod.exports)
return mod.exports
}
// Pausing events get the complete announcement. A yellow notice may overlap a stop.
const {MapNotice}=bundle('export {MapNotice} from "./src/festival/twin-map.jsx"')
const renderNotice=(banners,hints,index=0)=>require('react-dom/server').renderToStaticMarkup(
  require('react').createElement(MapNotice,{banners,hints,index,hold:banners.length?{seconds:4}:null}))
const crossing={key:'rail',kind:'rail',zone:9,title:'Barieră coborâtă',text:'T101 · Traversare blocată până la 16:36',pause:true}
const amber={key:'lane',kind:'busy',zone:5,title:'Aglomerație · Aleea centrală',text:'85% ocupare',pause:false}
const concert={key:'live',kind:'live',zone:1,title:'Concert · Live',text:'Scena 02 · Până la 22:30',pause:true}
const railBanner=renderNotice([crossing],[])
assert.match(railBanner,/class="twin-notice"/)
assert.match(railBanner,/T101 · Traversare blocată până la 16:36/)
assert.match(railBanner,/Continuă acum/)
assert.doesNotMatch(railBanner,/class="map-toast"/)
const minorNotice=renderNotice([],[amber])
assert.match(minorNotice,/class="map-toast"/)
assert.doesNotMatch(minorNotice,/class="twin-notice"|Continuă acum/)
const mixedNotices=renderNotice([crossing,concert],[amber],1)
assert.match(mixedNotices,/Scena 02 · Până la 22:30/)
assert.match(mixedNotices,/2 \/ 2/)
assert.match(mixedNotices,/85% ocupare/)
assert.doesNotMatch(mixedNotices,/Barieră coborâtă/)

const {initial,validate,create,reshape,center,transform,kind,title:mapTitle}=bundle('export * from "./src/geo"')
const input=validate(initial)
assert.equal(input.features.length,380)
for(const f of input.features)assert.doesNotMatch(mapTitle(f),/\b(?:nib|surf)-\d+\b/i)
assert.equal(mapTitle({properties:{kind:'service',id:'nib-146',name:'Padel Court · nib-146'}}),'Padel Court')
assert.equal(mapTitle({properties:{kind:'bar',id:'bc7af23f-bdde-4c38-a2b9-7adf7db7fa3a'}}),'Bar')
assert.equal(mapTitle({properties:{kind:'bar',id:'nib-115',name:'BAR 09'}}),'BAR 09')
assert.equal(new Set(input.features.map(f=>f.properties.id)).size,380)
assert.equal(input.features.filter(f=>kind(f)==='stage').length,3)
{
 const {PlaceLayer,collectPlaces,twinGeometry,cameraHome,cameraView,projectPlaces}=bundle(`
   export {PlaceLayer} from './src/festival/place-layer.jsx'
   export {collectPlaces,projectPlaces} from './src/festival/locations.js'
   export {twinGeometry,cameraHome,cameraView} from './src/festival/twin-geometry.js'
 `)
 const geometry=twinGeometry(input)
 const places=collectPlaces(geometry,[])
 const view=cameraView(geometry,cameraHome,1250,800)
 const projected=projectPlaces(places,view)
 function render(props){
   return require('react-dom/server').renderToStaticMarkup(require('react').createElement(PlaceLayer,{
     view,projected,places,minute:1010,labels:[],visits:new Map(),...props
   }))
 }
 const details=render({selected:'nib-146'})
 assert.match(details,/<h3>Padel Court<\/h3>/)
 assert.match(render({hovered:'nib-146'}),/Padel Court/)
 for(const html of [details,render({hovered:'nib-146'}),render({filter:{kind:'',query:''}})]){
   assert.doesNotMatch(html,/\b(nib|surf)-\d+\b/i)
 }
 console.log('OK: clean location titles, map tooltips and directory')
}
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
  reading('pole',10,100),reading('overlap',10,110),
  reading('next',5,52,1),reading('expired',9-video.MAX_AGE,500,2),reading('future',11,30,3)
],10)
assert.equal(estimates.get('0/0'),105)
assert.equal(estimates.get('0/1'),52)
assert.equal(estimates.size,2)
const areaNames=['A','B','C','D','E','F']
const liveSample=video.snapshot(0,areaNames)
const overview=liveSample.drone
assert.equal(liveSample.sources.length,31)
assert.equal(liveSample.online,31)
assert.deepEqual(liveSample.sources.filter(s=>s.drone).map(s=>s.id),['Dronă 01'])
assert.equal(overview.id,'Dronă 01')
assert.equal(overview.zone,null)
assert.equal(overview.sector,null)
assert.equal(overview.count,liveSample.total)
assert.equal(overview.online,true)
assert.ok(liveSample.zones.every(z=>z.sources.every(s=>!s.drone)))
assert.ok(video.observations(0,areaNames).every(f=>f.id!==overview.id))
assert.ok(liveSample.zones.every(z=>z.n!==null),'the calm baseline covers every zone')
assert.equal(liveSample.total,liveSample.covered.reduce((n,z)=>n+z.n,0))
assert.equal(video.snapshot(0,[null,null,null,null,null,'F'],[{id:'s',kind:'signal',camera:29,start:-60,end:90}]).total,null)
assert.equal(video.STEP,5)
assert.equal(video.MAX_AGE,15)
assert.equal(video.snapshot(video.STEP-1,areaNames).sources[0].t,0)
assert.equal(video.snapshot(1199,areaNames).drone.t,0)
assert.equal(video.snapshot(1200,areaNames).drone.t,1200)
assert.equal(video.snapshot(video.STEP,areaNames).sources[0].t,video.STEP)
assert.notEqual(liveSample.total,video.snapshot(video.STEP,areaNames).total)
assert.equal(video.historyFor(liveSample,15,0).at(-1).total,liveSample.zones[0].n)
const lostSample=video.snapshot(0,areaNames,[{id:'s',kind:'signal',camera:29,start:-60,end:90}])
assert.equal(lostSample.zones[5].n,null)
assert.equal(lostSample.online,30)
assert.equal(video.historyFor(lostSample,5,5).length,0)
for(const duration of [5,15,60]){
  const series=video.historyFor(liveSample,duration)
  assert.equal(series.length,61)
  assert.equal(series.at(-1).total,liveSample.total)
  assert.equal(series[0].total,video.snapshot(-duration*60,areaNames).total)
}
console.log('OK: frame intervals, smoothing, overlap, stale and missing coverage, comparable history')

// Demo hazards: each one changes only sensor readings, and the alert rules catch it.
{
  const H=bundle(`
    export * from "./src/festival/hazards"
    export {demoIssues,trackIssues} from "./src/festival/alert-rules"
    export {snapshot} from "./src/festival/monitoring"
    export {vegetationSpots} from "./src/festival/thermal-spots"
    export {initial} from "./src/geo"
  `)
  const areas=['A','B','C','D','E','F'],calm=H.snapshot(600,areas)
  // Person in the bushes: vegetation spots away from the crowds, close to a walkway.
  const spots=H.vegetationSpots(H.initial)
  assert.ok(spots.length>=3,'vegetation spots on the NIBIRU plan: '+spots.length)
  assert.ok(spots.every(s=>s.distance>=60&&s.path<=80&&Number.isInteger(s.zone)&&s.near))
  const person=H.makeHazard('person',1000,()=>0,{spots})
  const personAt=at=>H.demoIssues(H.snapshot(at,areas,[person])).find(i=>i.key==='person-'+spots[0].id)
  assert.equal(personAt(1005),undefined,'a warm signature must stay still before it raises an alert')
  const found=personAt(1025)
  assert.equal(found.level,'Critică')
  assert.equal(found.thermal.spot.id,spots[0].id)
  assert.match(found.desc,/investigheze/)
  assert.equal(personAt(person.end+5),undefined,'the alert clears once the person is found')
  assert.equal(H.hazardRun(7,0,{spots})[0].kind,'person','the person in the bushes opens the run')
  assert.ok(!H.hazardRun(7,0).some(h=>h.kind==='person'),'no vegetation, no person hazard')
  assert.deepEqual(H.demoIssues(calm),[],'no alerts before the hazard starts')
  const keysAt=(hazards,at)=>H.demoIssues(H.snapshot(at,areas,hazards)).map(i=>i.key)
  const mid=r=>()=>r
  const cases=[['surge','cap-1',60],['queue','queue-3',50],['signal','signal-0',40],['emptying','drop-0',20],
    ['fight','fight-1',15],['rain','rain',60],['hotspot','hot-3',50],['storm','storm',30]]
  for(const [kind,key,after] of cases){
    // r=0 picks the first zone/spot/sector option; fights need a sector with two neighbours.
    const hazard={...H.makeHazard(kind,1000,mid(kind==='fight'?.4:0)),...(kind==='signal'?{camera:3}:{})}
    assert.deepEqual(keysAt([hazard],990),[],kind+' is quiet before it starts')
    assert.ok(keysAt([hazard],1000+after).includes(key),kind+' raises '+key+' at +'+after+'s: '+keysAt([hazard],1000+after))
    assert.ok(!keysAt([hazard],hazard.end+240).includes(key),kind+' clears after it ends')
  }
  // The storm evacuates through the exit, so the exit goes over capacity while the drop rule stays quiet.
  const storm=H.makeHazard('storm',1000,mid(0))
  const during=keysAt([storm],1000+145)
  assert.ok(during.includes('cap-4'),'evacuation crowds the exit: '+during)
  assert.ok(!during.some(k=>k.startsWith('drop-')||k.startsWith('fight-')),'evacuation is not reported as a drop: '+during)
  // Heavy rain pushes the covered bar over capacity.
  assert.ok(keysAt([H.makeHazard('rain',1000,mid(1))],1000+250).includes('cap-3'))
  // A run is every hazard once, at increasing times, ending with rain and the storm.
  const run=H.hazardRun(42,500)
  assert.deepEqual(run.map(h=>h.kind).sort(),['emptying','fight','hotspot','queue','rain','signal','storm','surge'])
  assert.deepEqual(run.slice(-2).map(h=>h.kind),['rain','storm'])
  assert.ok(run.every((h,i)=>h.start>500&&(!i||h.start>run[i-1].start)))
  // Demo pacing: the first alert shows within 20 s of pressing the button, and no gap between new alerts exceeds 75 s.
  for(let seed=1;seed<=25;seed++){
    const hazards=H.hazardRun(seed*7919,1000,{spots}),onsets=[]
    let history=[]
    for(let at=1000;at<=hazards.at(-1).start+60;at+=5){
      history=H.trackIssues(history,H.demoIssues(H.snapshot(at,areas,hazards)),{},at*1000)
      for(const i of history)if(!onsets.includes(i.onset/1000))onsets.push(i.onset/1000)
    }
    assert.ok(onsets.length&&onsets[0]-1000<=20,'seed '+seed+': first alert after '+(onsets[0]-1000)+' s')
    const gaps=onsets.slice(1).map((t,i)=>t-onsets[i])
    assert.ok(Math.max(...gaps)<=75,'seed '+seed+': '+Math.max(...gaps)+' s without a new alert')
  }
  // Persistent incidents use wall time for review, never for resolution.
  const issue={key:'crowd-1',id:'crowd-1-960',when:'16:00',level:'Ridicată',desc:'A'}
  const first=H.trackIssues([], [issue],{},1000)
  const id=first[0].id
  const working={[id]:{state:'În lucru',team:'Dispecerat'}}
  const stronger={...issue,id:'crowd-1-962',when:'16:02',level:'Critică',desc:'B'}
  const escalated=H.trackIssues(first,[stronger],working,2000)
  assert.equal(escalated.length,1)
  assert.equal(escalated[0].id,id)
  assert.equal(escalated[0].when,'16:00')
  assert.equal(escalated[0].desc,'B')
  const absent=H.trackIssues(escalated,[],working,3000)
  assert.equal(H.trackIssues(absent,[],working,32999)[0].review,false)
  const review=H.trackIssues(absent,[],working,33000)
  assert.ok(review[0].review)
  const again=H.trackIssues(review,[issue],working,35000)
  assert.equal(again.length,1)
  assert.equal(again[0].id,id)
  assert.equal(again[0].level,'Critică')
  assert.ok(!again[0].review)
  const resolved={[id]:{state:'Rezolvată'}}
  const same=H.trackIssues(again,[issue],resolved,36000)
  assert.equal(same.length,1,'no immediate duplicate after resolution')
  const quiet=H.trackIssues(same,[],resolved,37000)
  const later=H.trackIssues(quiet,[issue],resolved,68000)
  assert.equal(later.length,2)
  assert.notEqual(later[0].id,id)
  assert.equal(later[1].id,id)
  assert.equal(H.trackIssues(first,[],{},9000000).length,1,'no automatic resolution')
  console.log('OK: incident detection, stable alerts, review, manual resolution and recurrence')
}
// Feed the same saved plan into the real camera selector and frame scheduler.
// The provider and the clock are local fixtures. Never make a billable call.
{
 const {createStudio,frameKey,cameraScene,cameraProjection,overviewShapes,zoneNames,UI,CameraDetail}=bundle(`
   export * from "./src/festival/frame-stream"
   export * from "./src/festival/camera-scene"
   export * from "./src/festival/plan"
   export {UI} from "./src/festival/ui"
   export {CameraDetail} from "./src/festival/camera-view"
 `)
 const slots=zoneNames(input)
 const scenes=liveSample.sources.map(s=>cameraScene(input,s))
 assert.equal(new Set(scenes.map(x=>JSON.stringify(x.camera.position))).size,31)
 assert.ok(scenes.every(x=>x.camera.position[2]>0))
 assert.ok(scenes.filter(x=>x.camera.mount==='pole').every(x=>JSON.stringify(x).length<12000))
 assert.ok(scenes[0].target.footprint.length>2)
 assert.ok(scenes[0].target.height_m>0&&scenes[0].nearby.length>0)
 assert.equal(scenes[0].target.name,'Center Stage')
 assert.equal(scenes[0].site.mainStage,true)
 assert.ok(scenes.every(scene=>scene.site.nibiru))
 assert.ok(scenes.every(scene=>scene.nearby.filter(item=>item.kind==='venue').every(item=>item.height_m===0)))
 const customStage=structuredClone(input.features.find(f=>f.properties.id==='nib-350'))
 customStage.properties.id='stage-custom'
 assert.equal(cameraScene({name:'Other site',features:[customStage]},liveSample.sources[0]).site.nibiru,false)
 const panorama=cameraScene(input,overview)
 assert.equal(panorama.camera.mount,'drone')
 assert.equal(panorama.site.overview,true)
 assert.equal(panorama.target.kind,'festival')
 assert.equal(panorama.target.name,'Întregul festival')
 assert.ok(panorama.target.footprint.length>=4)
 assert.equal(panorama.nearby.filter(f=>f.kind==='stage').length,3)
 assert.equal(panorama.nearby.length,input.features.length)
 // Check the actual guide, including rooftops and every vertex omitted from the compact API geometry.
 function checkOverview(plan,scene){
  assert.ok(Buffer.byteLength(JSON.stringify(scene))<=64*1024)
  assert.equal(scene.camera.aspect,'16:9')
  const project=cameraProjection(scene.camera,1024,576),shapes=overviewShapes(scene)
  assert.equal(shapes.length,plan.features.length)
  let vertices=0
  for(const shape of shapes)for(const ring of [shape.footprint||shape.path,...(shape.holes||[])]){
   vertices+=ring.length
   for(const point of ring)for(const height of [0,shape.height_m]){
    const [x,y]=project(point,height)
    assert.ok(x>=0&&x<=1024&&y>=0&&y<=576,'Drone crops '+shape.kind)
   }
  }
  const size=({geometry:g})=>g.type==='Polygon'?g.coordinates.flat().length:g.coordinates.length
  assert.equal(vertices,plan.features.reduce((n,f)=>n+size(f),0))
 }
 checkOverview(input,panorama)
 checkOverview(csv.plan,cameraScene(csv.plan,overview))
 // A hallucinated stage must not light up an empty field. On the site,
 // allow texture while retaining the geometry and the sensor's palette.
 const {blendSite}=bundle('export {blendSite} from "./src/festival/drone-render"')
 const pixels=new Uint8ClampedArray([0,0,0,0,24,24,24,255,90,90,90,255])
 blendSite(pixels,[255,0,210,255,255,0,210,255,110,110,110,255],false)
 assert.deepEqual([...pixels.slice(0,4)],[0,0,0,0])
 assert.ok(pixels[4]<65&&pixels[6]<65)
 assert.ok(pixels[8]>90&&pixels[8]<110)
 const heat=new Uint8ClampedArray([65,65,65,255])
 blendSite(heat,[255,0,210,255],true)
 assert.equal(heat[0],heat[1])
 assert.equal(heat[0],heat[2])
 const boundary=create('zone',[25,45],1)
 boundary.properties.site_boundary=true
 assert.ok(overviewShapes(cameraScene({features:[boundary]},overview))[0].siteBoundary)
 assert.throws(()=>cameraScene({...input,features:[]},liveSample.sources[0]),/GIS/)
 let t=0,finish
 const timers=new Set(),calls=[],cacheRows=new Map()
 const cache={
  keys:async()=>[...cacheRows.keys()],write:async(k,v)=>cacheRows.set(k,v),
  read:async k=>cacheRows.get(k),remove:async k=>cacheRows.delete(k)
 }
 const {promptFor}=await import('./camera-api.mjs')
 const legacyName='private/test-image'
 const profileId=require('node:crypto').createHash('sha256').update(legacyName).digest('hex').slice(0,24)
 const args={plan:input,slots,start:0,now:()=>t,cache,profile:async()=>({profileId}),makeGuide:scene=>'projection-'+scene.camera.mount,
   later:(fn,delay)=>{const entry={fn,delay};timers.add(entry);return entry},cancel:handle=>timers.delete(handle)}
 const generationMs=20*60*1000,replayMs=3000
 const advance=(expectedDelay=generationMs)=>{
  assert.equal(timers.size,1)
  const [timer]=timers
  assert.equal(timer.delay,expectedDelay)
  t+=timer.delay
  timers.delete(timer)
  timer.fn()
 }
 const flush=()=>new Promise(resolve=>setImmediate(resolve))
 async function generate(pending,waits){
  for(let i=0;i<waits;i++){
   await flush()
   advance()
  }
  await pending
 }
 const photo=i=>'data:image/png;base64,'+Buffer.from('photo-'+i).toString('base64')
 const request=async body=>{
  calls.push(body)
  assert.equal(timers.size,0,'no playback before the batch is ready')
  return photo(calls.length)
 }
 const studio=createStudio({...args,request})
 const pole='CAM 01',drone=overview.id,key=frameKey(pole,'rgb')
 const run=()=>studio.getSnapshot()[key]
 assert.equal(calls.length,0)
 assert.throws(()=>studio.begin('Dronă 02','thermal',10),/semnal/)
 assert.throws(()=>studio.begin(pole,'thermal',10),/dronă/)
 for(const n of [1,3,9,16,Infinity])assert.throws(()=>studio.begin(pole,'rgb',n),/15/)
 const ready=studio.begin(pole,'rgb',10,profileId)
 assert.throws(()=>studio.begin(pole,'rgb',10),/deja/)
 await flush()
 assert.equal(run().history[0].image,photo(1))
 assert.equal(run().index,0)
 assert.equal(run().nextAt,generationMs)
 assert.equal(calls.length,1)
 await generate(ready,9)
 assert.equal(calls.length,10)
 assert.equal(calls[0].reference,'projection-pole')
 assert.deepEqual(calls[0].scene,scenes[0])
 assert.equal(calls[0].previous,null)
 assert.equal(calls[0].sectorCount,16)
 assert.equal(calls[0].zonePeople,liveSample.zones[0].n)
 assert.equal(calls[0].zoneCapacity,liveSample.zones[0].cap)
 for(const [i,call] of calls.entries()){
  assert.equal(call.at,i*1200)
  assert.equal(run().history[i].receivedAt,i*generationMs)
  if(i){
   assert.equal(call.previous,photo(i))
   assert.equal(call.elapsed,1200)
   assert.equal(call.reference,'projection-pole')
   assert.equal(call.profileId,profileId)
   assert.ok(!('model' in call))
  }
 }
 assert.equal(run().active,false)
 assert.equal(run().history.length,10)
 assert.equal(run().stored,true)
 for(let i=1;i<=21;i++){
  advance(replayMs)
  assert.equal(run().index,i%10)
 }
 assert.equal(calls.length,10)
 studio.seek(key,8)
 assert.equal(timers.size,0)
 assert.equal(run().index,8)
 const h=require('react').createElement
 const renderFeed=(id,mode)=>{
  const markup=require('react-dom/server').renderToStaticMarkup(
   h(UI.Provider,{value:{studio,monitor:video.snapshot(502,slots),plan:input,can:()=>true}},
    h(CameraDetail,{zone:id===drone?null:0,id,mode})))
  assert.doesNotMatch(markup,/OpenAI|OpenRouter|GPT[- ]Image|Sunburst|model-name/i)
  assert.ok(!markup.includes(profileId)&&!markup.includes(legacyName))
  return markup
 }
 const unstarted=renderFeed(drone,'thermal')
 assert.ok(unstarted.includes('src="media/nibirudroneimg.png"'))
 assert.match(unstarted,/Folosim fotografia la fiecare generare/)
 assert.match(renderFeed(drone,'rgb'),/alt="Fotografie etalon NIBIRU"/)
 assert.doesNotMatch(renderFeed(pole,'rgb'),/nibirudroneimg|fotografia etalon/i)
 assert.match(unstarted,/Fiecare cadru generat consumă credit/)
 assert.match(unstarted,/10 cadre · aprox. 3 h/)
 assert.match(unstarted,/la 20 de minute/)
 const paused=renderFeed(pole,'thermal')
 assert.match(paused,/Generează cadrul AI/)
 assert.match(paused,/Model 3D/)
 assert.doesNotMatch(paused,/Detaliu din imaginea dronei|aerial-window|day-1-thermal/)
 assert.match(paused,/Estimări simulate · 22:38:22/)
 assert.doesNotMatch(paused,/Cadrul 9|Cadru afișat|type="range"|>Pauză<|>Redă</)
 assert.match(paused,/10 cadre generate/)
 assert.match(paused,/Interval de generare · 20 min/)
 assert.match(paused,/Vizualizarea nu consumă credit/)
 assert.doesNotMatch(paused,/>Termoviziune<|Generează seria/)
 studio.play(key)
 advance(replayMs)
 assert.equal(run().index,9)
 studio.pause(key)
 assert.equal(timers.size,0)
 assert.throws(()=>studio.begin(pole,'rgb',10),/deja/)
 const oldProfile=createStudio({...args,request,profile:async()=>({profileId:'other'})})
 await oldProfile.restore()
 assert.deepEqual(oldProfile.getSnapshot(),{})
 const legacy=createStudio({...args,request,cache:{...cache,keys:async()=>[key,'2|'+legacyName+'|'+key],read:async()=>[...cacheRows.values()][0]}})
 await legacy.restore()
 assert.deepEqual(legacy.getSnapshot(),{})
 const previous=createStudio({...args,request,cache:{...cache,
  keys:async()=>['3|'+legacyName+'|30|'+key,'4|'+profileId+'|30|'+key,'4|'+profileId+'|1200|'+key,'5|'+profileId+'|30|'+key],
  read:async()=>[...cacheRows.values()][0]}})
 await previous.restore()
 assert.deepEqual(previous.getSnapshot(),{})
 const restored=createStudio({...args,request})
 await restored.restore()
 assert.equal(restored.getSnapshot()[key].playing,true)
 advance(replayMs)
 assert.equal(restored.getSnapshot()[key].index,1)
 assert.equal(calls.length,10)
 await restored.forget(key)
 assert.equal(cacheRows.size,0)
 assert.equal(timers.size,0)
 await generate(studio.begin(drone,'thermal',15,profileId),14)
 assert.equal(calls[10].previous,null)
 assert.equal(calls[10].reference,'projection-drone')
 assert.deepEqual(calls[10].scene,panorama)
 for(const call of calls.slice(10)){
  assert.equal(call.source.id,drone)
  assert.equal(call.source.zone,null)
  assert.equal(call.source.sector,null)
  const sample=video.snapshot(call.at,slots)
  assert.equal(call.count,sample.total)
  assert.equal(call.occupancy,Math.round(100*sample.total/sample.covered.reduce((n,z)=>n+z.cap,0)))
  assert.deepEqual(call.areas.map(({name,people,capacity})=>[name,people,capacity]),
   sample.zones.map(z=>[z.name,z.n,z.cap]))
  assert.ok(call.areas.every(a=>a.position.length===2&&a.position.every(Number.isFinite)))
  assert.ok(call.sectorCount==null&&call.zonePeople==null&&call.zoneCapacity==null)
 }
 assert.equal(calls[24].previous,photo(24))
 const thermal=renderFeed(drone,'thermal')
 assert.match(thermal,/Întregul festival/)
 assert.match(thermal,/<button[^>]*aria-pressed="true"[^>]*>Termoviziune<\/button>/)
 assert.equal((thermal.match(/<option[^>]*value="Dronă 01"/g)||[]).length,1)
 assert.doesNotMatch(thermal.replace(/<select.*?<\/select>/gs,''),/\bsector\b|Total zonă/i)
 assert.doesNotMatch(thermal,/Dronă 02|NaN|undefined/)
 assert.match(thermal,/15 cadre generate/)
 assert.doesNotMatch(thermal,/Pauză|Cadru afișat|type="range"|>Redă</)
 for(let i=0;i<15;i++)advance(replayMs)
 assert.equal(studio.getSnapshot()[frameKey(drone,'thermal')].index,0)
 studio.pause(frameKey(drone,'thermal'))
 const generatingColor=studio.begin(drone,'rgb',12,profileId)
 assert.equal(calls.length,25,'switching modes shares the drone generation interval')
 advance(generationMs-15*replayMs)
 await generate(generatingColor,11)
 assert.equal(calls[25].previousMode,'thermal')
 assert.equal(calls[25].previous,photo(25))
 assert.equal(calls[25].at,calls[24].at+1200)
 assert.match(renderFeed(drone,'rgb'),/Referință · planul GIS actual/)
 assert.equal(calls[25].mode,'rgb')
 assert.deepEqual(calls[25].scene,panorama)
 // Exercise the real NIBIRU data, not just the small HTTP test fixture.
 assert.ok(JSON.stringify(panorama).length>32000)
 for(const call of calls){
  const prompt=promptFor(call,!!call.previous)
  assert.ok(prompt&&prompt.length<=16000)
  const info=JSON.parse(prompt.split('\n').at(-1))
  if(call.source.drone){
   assert.deepEqual(info.areas,call.areas)
   assert.equal(info.gis.rows.length,380)
   assert.deepEqual(info.screenLandmarks.filter(f=>f.kind==='stage').map(f=>f.name).sort(),['Center Stage','Scena 01','Scena 02'])
   assert.equal(info.gis.rows.filter(row=>info.gis.kinds[row[0]]==='stage').length,3)
   assert.deepEqual(info.gis.camera,panorama.camera)
  }else assert.deepEqual(info.gis,call.scene)
 }
 assert.match(renderFeed(drone,'rgb'),/<button[^>]*aria-pressed="true"[^>]*>Color<\/button>/)
 studio.dispose()
 assert.equal(timers.size,0)
 // Reloading after one frame must preserve it and the source's cooldown,
 // without resuming generation or using the previous camera revision.
 const deadlines=new Map(),saved=new Map(),resumedCalls=[]
 const persistent={...args,request:async body=>{resumedCalls.push(body);return photo(resumedCalls.length)},cache:{
  keys:async()=>[...saved.keys()],write:async(k,v)=>saved.set(k,v),
  read:async k=>saved.get(k),remove:async k=>saved.delete(k),
  reserve:async(id,at,interval)=>{
   if(deadlines.get(id)>at)return deadlines.get(id)
   deadlines.set(id,at+interval)
   return 0
  }
 }}
 const first=createStudio(persistent),rgbKey=frameKey(drone,'rgb')
 const initialRun=first.begin(drone,'rgb',10,profileId)
 await flush()
 first.dispose()
 await initialRun
 assert.equal(saved.size,1)
 const [savedKey]=saved.keys()
 assert.equal(savedKey,cameraRevision+'|'+profileId+'|1200|'+rgbKey)
 assert.deepEqual(JSON.parse(saved.get(savedKey).signature)[2],JSON.parse(JSON.stringify(overviewShapes(panorama))))
 const editedPlan={...input,features:input.features.map(f=>f.properties.id==='nib-350'
  ?transform(f,([x,y])=>[x-.0013,y-.0014]):f)}
 const edited=createStudio({...persistent,plan:editedPlan})
 await edited.restore()
 assert.deepEqual(edited.getSnapshot(),{},'moving Center Stage invalidates even a partially generated drone series')
 edited.dispose()
 t+=123000
 const reopened=createStudio(persistent)
 await reopened.restore()
 const partial=()=>reopened.getSnapshot()[rgbKey]
 assert.equal(partial().active,false)
 assert.equal(partial().playing,false)
 assert.equal(partial().history.length,1)
 assert.equal(partial().limit,10)
 assert.equal(timers.size,0)
 const resumed=reopened.begin(drone,'rgb',10,profileId)
 await flush()
 assert.equal(resumedCalls.length,1)
 assert.equal(partial().nextAt,deadlines.get(drone))
 advance(generationMs-123000)
 await flush()
 assert.equal(resumedCalls.length,2)
 assert.equal(resumedCalls[1].previous,photo(1))
 assert.equal(partial().history.length,2)
 reopened.dispose()
 await resumed
 await reopened.forget(rgbKey)
 assert.equal(saved.size,0)
 assert.equal(timers.size,0)
 // An imported site without fixed cameras still has a drone and no artificial headcount.
 const barePlan={name:'Parking',features:[create('parking',[25,45],1)]}
 const bareSlots=zoneNames(barePlan),bare=video.snapshot(0,bareSlots)
 assert.equal(bare.online,1)
 assert.deepEqual(bare.sources,[bare.drone])
 assert.equal(bare.drone.count,null)
 const bareStudio=createStudio({...args,plan:barePlan,slots:bareSlots,request})
 const bareRun=bareStudio.begin(drone,'thermal',10)
 await flush()
 assert.equal(calls.at(-1).count,null)
 assert.equal(calls.at(-1).occupancy,null)
 assert.deepEqual(calls.at(-1).areas,[])
 checkOverview(barePlan,calls.at(-1).scene)
 bareStudio.dispose()
 await bareRun
 assert.equal(timers.size,0)
 const slow=createStudio({...args,request:()=>new Promise(resolve=>{finish=resolve})})
 const pending=slow.begin(pole,'rgb',10)
 slow.stopAll()
 finish('ignored')
 await pending
 assert.equal(slow.getSnapshot()[key].history.length,0)
 assert.equal(timers.size,0)
 // A slow response consumes the interval. Cancelling a wait sends no further request.
 const starts=[]
 const paced=createStudio({...args,request:async()=>{
  starts.push(t)
  t+=starts.length===2?generationMs+5000:8000
  return photo(starts.length)
 }})
 const preparing=paced.begin(pole,'rgb',10)
 await flush()
 assert.equal(starts.length,1)
 advance(generationMs-8000)
 await flush()
 assert.deepEqual(starts.map(at=>at-starts[0]),[0,generationMs,2*generationMs+5000])
 assert.equal(paced.getSnapshot()[key].index,2)
 paced.seek(key,1)
 assert.equal(paced.getSnapshot()[key].index,1,'already generated frames can be inspected while waiting')
 paced.stopAll()
 await preparing
 assert.equal(starts.length,3)
 assert.equal(timers.size,0)
 let n=0
 const failed=createStudio({...args,request:async body=>{
  n++
  if(n===4)throw Error('offline')
  if(n===5)assert.equal(body.previous,photo(3))
  return photo(n)
 }})
 await generate(failed.begin(pole,'rgb',10),3)
 assert.equal(failed.getSnapshot()[key].error,'offline')
 assert.equal(failed.getSnapshot()[key].history.length,3)
 assert.equal(timers.size,0)
 await generate(failed.begin(pole,'rgb',10),7)
 assert.equal(n,11)
 assert.equal(failed.getSnapshot()[key].playing,true)
 failed.dispose()
 const stale=createStudio({...args,cache:{...cache,read:async k=>({...cacheRows.get(k),signature:'other plan'})}})
 await stale.restore()
 assert.deepEqual(stale.getSnapshot(),{})
 assert.equal(timers.size,0)
 console.log('OK: 30 fixed cameras, one whole-site RGB/thermal drone, 10–15 frame batches, 20 min generation, 3s local replay, previous image, pause, abort and resume')
}
// The same application serves GIS and the event pages, including offline.
const {App:Festival,projectPlan,stageNames}=bundle(`
  export {App} from "./src/festival/App"
  export {projectPlan,stageNames} from "./src/festival/plan"
`)
const renderPage=initialPage=>require('react-dom/server').renderToStaticMarkup(
  require('react').createElement(Festival,{initialPage}))
const login=renderPage()
assert.match(login,/Alege un profil/)
assert.match(login.replace(/<[^>]*>/g,''),/FestivalTwin/)
assert.doesNotMatch(login,/NIBIRU/i)
assert.equal((login.match(/name="account"/g)||[]).length,4)
assert.doesNotMatch(renderPage('teren'),/Asistent GIS/)
const demoAs=id=>{global.sessionStorage={getItem:key=>key==='festival-twin:demo-user'?id:null}}
demoAs('invalid')
assert.match(renderPage('configurare'),/Alege un profil/)
demoAs('daria')
assert.doesNotMatch(renderPage('acasa'),/href="#(teren|echipa|configurare|simulare|scenarii)"/)
assert.doesNotMatch(renderPage('scenarii'),/id="sim-scenarios"|aria-label="Mod de lucru"/)
assert.match(renderPage('live'),/aria-controls="nav-live">Timp real/)
assert.doesNotMatch(renderPage('live'),/aria-controls="nav-simulare"/)
assert.doesNotMatch(renderPage('program'),/Adaugă artist|Importă programul/)
assert.doesNotMatch(renderPage('camere'),/Adaugă cameră/)
assert.doesNotMatch(renderPage('camere'),/Simulează cadre AI/)
// Operators only see live operations; any other page falls back to live monitoring.
const operatorPage=renderPage('teren')
assert.match(operatorPage,/<h2>Monitorizare live<\/h2>/)
assert.match(operatorPage,/href="#alerte"/)
assert.doesNotMatch(operatorPage,/href="#(acasa|program|laborator|simulare|teren|echipa|configurare)"/)
assert.doesNotMatch(renderPage('acasa'),/Confirmă configurația|Editează datele festivalului/)
assert.match(renderPage('acasa'),/Monitorizare live/)
demoAs('luca')
// Analysts plan and review: no live operations and no alert bell; they land on the overview.
const analystPage=renderPage('live')
assert.match(analystPage,/href="#acasa" aria-current="page"/)
assert.match(analystPage,/href="#(program|simulare|laborator)"/)
assert.doesNotMatch(analystPage,/href="#(live|camere|alerte|comunicare)"/)
assert.doesNotMatch(analystPage,/aria-label="Notificări/)
const oldComparison=renderPage('scenarii')
assert.match(oldComparison,/href="#simulare" aria-current="page"/)
assert.match(oldComparison,/id="sim-scenarios" aria-label="Compară scenarii"/)
assert.doesNotMatch(oldComparison,/href="#(scenarii|configurare)"/)
assert.doesNotMatch(renderPage('simulare'),/Deschide Teren GIS/)
assert.doesNotMatch(renderPage('alerte'),/Preferințe/)
demoAs('andrei')
assert.match(renderPage('teren'),/Asistent GIS/)
assert.match(renderPage('program'),/Adaugă artist/)
assert.doesNotMatch(renderPage('echipa'),/Adaugă membru/)
demoAs('mara')
const cameraPage=renderPage('camere')
assert.doesNotMatch(cameraPage,/Adaugă cameră|Simulează cadre AI|zone · .*camere fixe|Vezi originalul|AI [48]×|>Toate<|>Online</)
assert.match(cameraPage,/Imaginile sunt generate cu AI/)
assert.equal((cameraPage.match(/class="camera-view camera-tile"/g)||[]).length,6)
assert.equal((cameraPage.match(/class="pole-id"/g)||[]).length,6)
assert.doesNotMatch(cameraPage,/aerial-window/)
assert.equal((cameraPage.match(/aria-label="Profil artist · /g)||[]).length,3)
assert.equal((cameraPage.match(/<img class="portrait avatar/g)||[]).length,3)
assert.match(cameraPage,/Un cadru la 20 min/)
assert.equal((cameraPage.match(/Dronă 01/g)||[]).length,1)
assert.ok(cameraPage.includes('src="media/nibirudroneimg.png"'))
assert.match(cameraPage,/Fotografie etalon · Color/)
assert.match(cameraPage,/40 cadre salvate/)
assert.match(cameraPage,/aria-label="Modul dronei"/)
assert.match(cameraPage,/<button[^>]*aria-pressed="false"[^>]*>Termoviziune<\/button>/)
assert.match(cameraPage,/media\/day-1\/16-00.webp/)
const livePage=renderPage('live')
const alertsPage=renderPage('alerte')
assert.match(alertsPage,/class="hazard-button"/)
assert.match(alertsPage,/aria-label="Filtrează după echipă"/)
assert.match(alertsPage,/Nicio alertă activă/)
assert.doesNotMatch(alertsPage,/Surse monitorizate/)
{
 const saved=global.sessionStorage
 for(const id of ['daria','luca']){
  global.sessionStorage={getItem:key=>key==='festival-twin:demo-user'?id:key==='festival-twin:live-start:v1'?JSON.stringify({at:Date.now()-4000,rate:120,offset:250,paused:true}):null}
  const page=renderPage('alerte')
  // Analysts have no live operations: the alert center falls back to their overview.
  if(id==='luca'){assert.ok(!page.includes('class="incident-focus"')&&!page.includes('Atribuie echipei'));continue}
  assert.ok(page.includes('class="incident-focus"')&&page.includes('Barieră coborâtă'))
  assert.ok(page.includes('class="map-target"')&&page.includes('>Localizează</button>'))
  assert.ok(page.includes('Atribuie echipei')&&page.includes('Marchează ca rezolvată'))
 }
 global.sessionStorage=saved
}
for(const screen of [livePage,cameraPage,renderPage('acasa'),renderPage('simulare')]){
 assert.doesNotMatch(screen,/class="hazard-button/)
}
assert.match(livePage,/role="progressbar" aria-label="Progresul zilei de festival"/)
assert.match(livePage,/class="btn primary ops-toggle"[^>]*>.*?Pauză<\/button>/)
assert.match(livePage,/aria-label="Viteza redării"[^>]*>.*?selected=""[^>]*>120×/)
assert.match(cameraPage,/Simulat · 120×/)
assert.doesNotMatch(cameraPage,/class="ops-player"|>Pauză</)
for(const screen of [livePage,cameraPage]){
 assert.match(screen,/aria-label="Starea transmisiunii"/)
 assert.match(screen,/Cadru 16:00/)
 assert.doesNotMatch(screen,/Redă ziua 1|Simulare GIS la|Acum 5 min|Acum 15 min|type="range"|Cadrul anterior|Cadrul următor|NaN|undefined/)
}
{
 const api=bundle(`
   export * from './src/festival/live-feed'
   export {forecast} from './src/festival/forecast'
   export {loadTrains} from './src/festival/trains.js'
   export {initialWeather} from './src/festival/conditions'
   export {clock} from './src/festival/monitoring'
   export {demoIssues,recoveryNote} from './src/festival/ui'
   export {alertSignals} from './src/festival/use-alert-log'
   export {advanceAlertLog} from './src/festival/alert-rules'
 `)
 const slots=['Scena A','Scena B','Scena C','Bar','Acces','Alee']
 const result=api.forecast({event:{open:'16:00',close:'05:00',day1:'69000'},slots,day:0,trains:api.loadTrains(),weather:api.initialWeather()[0],shows:[{id:'live',name:'Concert',day:0,s:0,start:1200,end:1290,score:4}]})
 const model=api.liveModel(result)
 const at=minute=>api.liveSnapshot(model,slots,minute)
 assert.equal(api.liveTime(result,1000,11000),980)
 assert.equal(api.liveTime(result,1000,9000000),1740)
 const frozen=api.updatePlayback(result,1000,11250)
 assert.equal(api.liveTime(result,frozen,9000000),980.5)
 const faster=api.updatePlayback(result,frozen,12000,240)
 assert.equal(api.liveTime(result,faster,15000),980.5)
 const resumed=api.updatePlayback(result,faster,16000)
 assert.equal(api.liveTime(result,resumed,17000),984.5)
 const slower=api.updatePlayback(result,resumed,17000,30)
 assert.equal(api.liveTime(result,slower,18000),985)
 const replay=api.updatePlayback(result,slower,9000000)
 assert.equal(api.liveTime(result,replay,9001000),960.5)
 assert.equal(api.liveSnapshot(model,slots,980,null,frozen).live.paused,true)
 assert.equal(api.clock(at(1500).at),'01:00:00')
 assert.equal(api.clock(at(1500).drone.t),'01:00:00')
 assert.equal(at(1201).live.shows[0].name,'Concert')
 assert.equal(at(1290).live.shows.length,0)
 assert.equal(at(988).online,31) // last valid reading is only 5 seconds old
 assert.equal(at(989).online,30)
 assert.equal(at(994).online,31)
 assert.equal(api.demoIssues(at(989)).some(a=>a.level==='Tehnică'),true)
 assert.equal(api.demoIssues(at(994)).some(a=>a.level==='Tehnică'),false)
 assert.ok(at(1208).live.barrier)
 assert.equal(api.demoIssues(at(1210)).some(a=>a.zone===7),true)
 assert.equal(api.demoIssues(at(1211)).some(a=>a.zone===7),false)
 assert.equal(at(1740).live.ended,true)
 const incident=api.liveSnapshot(model,slots,1740,{elapsed:30,events:[{kind:'signal',camera:0,start:5,end:95}]})
 // Automatic resolution uses the simulated minute, including after midnight.
 const logAt=(log,monitor,stamp=monitor.live.minute*1000)=>api.advanceAlertLog(log?.issues??[],api.alertSignals(monitor),log?.status??{},stamp,monitor)
 const closed=logAt(null,at(1208))
 const train=closed.issues.find(a=>a.key==='live:rail')
 closed.status[train.id]={state:'În lucru',team:'Dispecerat'}
 const raised=logAt(closed,at(1211))
 assert.equal(raised.issues.find(a=>a.id===train.id).recovery.due,1214)
 assert.equal(logAt(raised,at(1211),99999999).status[train.id].state,'În lucru')
 assert.equal(logAt(raised,incident).status[train.id].state,'În lucru')
 assert.equal(logAt(raised,at(1213)).status[train.id].state,'În lucru')
 const done=logAt(raised,at(1214))
 assert.deepEqual(done.status[train.id],{state:'Rezolvată',team:'Dispecerat',automaticAt:1214})
 assert.equal(logAt(closed,at(1220)).status[train.id].automaticAt,1214)
 const nextPassage=logAt(done,at(1545))
 const laterTrain=nextPassage.issues.find(i=>i.key==='live:rail'&&i.id!==train.id)
 assert.ok(laterTrain)
 const afterMidnight=logAt(nextPassage,at(1549))
 assert.match(api.recoveryNote(afterMidnight.issues.find(i=>i.id===laterTrain.id),afterMidnight.status[laterTrain.id]),/Rezolvată automat la 01:49 \+1/)
 const interrupted=logAt(null,at(989))
 const camera=interrupted.issues.find(i=>i.key==='live:loss-5')
 const back=logAt(interrupted,at(994))
 assert.ok(!logAt(back,at(996)).status[camera.id])
 assert.equal(logAt(back,at(997)).status[camera.id].automaticAt,997)
 const lostAgain=logAt(back,{...at(989),live:{...at(989).live,minute:996}})
 assert.ok(!lostAgain.issues.find(i=>i.id===camera.id).recovery)
 assert.ok(!logAt(lostAgain,at(997)).status[camera.id])
 assert.equal(incident.live.rate,1)
 assert.equal(incident.live.ended,false)
 assert.equal(incident.online,30)
 assert.equal(incident.live.minute,1350)
 assert.equal(api.clock(incident.at),'22:30:30')
 assert.equal(at(1740).live.ended,true,'the incident does not rewind the broadcast')
 const closingModel=api.liveModel(result,{countFrame:f=>({...f,zones:f.zones.map(z=>({...z,n:z.index===4&&f.minute<result.close?36:0}))})})
 const finalReading=api.liveSnapshot(closingModel,slots,result.close)
 assert.equal(finalReading.total,0)
 assert.ok(finalReading.covered.every(z=>z.n===0&&z.sources.every(s=>s.estimate===0)))
 assert.equal(at(1900).live.minute,1740)
 const split=api.liveModel(result,{countFrame:f=>f,tracks:[
  {n:12,enter:960.4,exit:962,children:[1,2]},
  {n:5,parent:0,enter:962,exit:964},
  {n:7,parent:0,enter:962,exit:970}
 ]})
 assert.equal(split.read(964).entering,12)
 assert.equal(split.read(964).leaving,5)
 assert.equal(split.read(970).entering,0)
 assert.equal(split.read(970).leaving,7)
 for(const dir of ['day-1','day-1-thermal']){
  const {frames}=JSON.parse(fs.readFileSync('public/media/'+dir+'/manifest.json','utf8'))
  assert.equal(api.latestCapture(frames,959),null)
  assert.equal(api.latestCapture(frames.slice(2),980),null)
  for(let m=960;m<=1740;m++)assert.equal(api.latestCapture(frames,m).minute,960+Math.floor((m-960)/20)*20)
 }
 console.log('OK: shared forward-only clock, RGB and thermal captures, midnight, signal recovery, rail and closing')
}
assert.doesNotMatch(cameraPage,/Confirm generarea cu plată/)
assert.doesNotMatch(cameraPage,/Încarcă fotografia etalon/)
assert.doesNotMatch(cameraPage,/Dronă 02/)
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
assert.match(landing,/Configurația festivalului/)
assert.match(landing,/De confirmat/)
assert.match(landing,/Confirmă configurația/)
assert.match(landing,/Editează datele festivalului/)
assert.match(landing,/150\.000 unici/)
assert.match(landing,/45 de concerte · 4 momente speciale/)
assert.match(landing,/15 treceri de tren/)
assert.match(landing,/30 de camere fixe · 1 dronă/)
assert.match(landing,/Capete de afiș.*David Guetta.*Martin Garrix.*Alan Walker/s)
assert.equal((landing.match(/class="stage-poster"/g)||[]).length,3)
assert.doesNotMatch(landing,/Evoluția publicului|Asistent GIS|Acum pe scenă|Ocuparea scenelor/)
assert.match(renderPage('raport'),/Simulări paralele/)
assert.match(renderPage('laborator'),/216 simulări/)
assert.doesNotMatch(landing,/Rapoarte|href="#raport"/)
{
 const review=bundle(`
  export * from './src/festival/configuration'
  export {dailyHeadliners,fromDemo,withProfile} from './src/festival/lineup'
  export {demoLineup} from './src/festival/ui'
  export {accounts} from './src/festival/access'
  export {loadTrains} from './src/festival/trains.js'
  export {loadLanes} from './src/festival/lanes'
  export {twinGeometry} from './src/festival/twin-geometry'
  export {initialWeather} from './src/festival/conditions'
 `)
 const {event,details}=review.readConfiguration(initial.name)
 const shows=review.fromDemo(review.demoLineup)
 const data={event,details,shows,terrain:review.fingerprint(initial.features),members:review.accounts,
   trains:review.loadTrains(),forecasts:review.initialWeather(),lanes:review.loadLanes(initial,review.twinGeometry(initial))}
 const snapshot=review.reviewSnapshot(data)
 const modified=changes=>review.reviewSnapshot({...data,...changes})
 const enriched=review.withProfile(shows[0],{found:true,popularity:99,name:shows[0].name})
 const updated=[enriched,...shows.slice(1)]
 assert.equal(review.dailyHeadliners(updated)[0].name,enriched.name)
 assert.deepEqual(review.dailyHeadliners([{...enriched,kind:'event'},{...shows[0],s:null}]),[])
 assert.deepEqual(modified({shows:updated}),snapshot)
 assert.notEqual(modified({shows:shows.slice(1)}).program,snapshot.program)
 assert.notEqual(modified({terrain:review.fingerprint(movedStage.next.features)}).terrain,snapshot.terrain)
 assert.notEqual(modified({trains:[]}).access,snapshot.access)
 assert.notEqual(modified({lanes:[]}).access,snapshot.access)
 assert.notEqual(modified({forecasts:[]}).weather,snapshot.weather)
 assert.notEqual(modified({members:[]}).team,snapshot.team)
 const values=new Map([['festival-twin:demo-user','mara']])
 global.sessionStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
 try{
   review.saveConfiguration(initial.name,event,details,snapshot)
   const confirmed=renderPage('acasa')
   assert.match(confirmed,/Confirmată/)
   assert.match(confirmed,/Deschide simularea/)
   assert.doesNotMatch(confirmed,/Confirmă configurația/)
   review.saveConfiguration(initial.name,{...event,total:'159000'},details,snapshot)
   const changed=renderPage('acasa')
   assert.match(changed,/159\.000 unici/)
   assert.match(changed,/Modificări neconfirmate/)
   assert.match(changed,/Participanți estimați<em>Modificat/)
   assert.match(changed,/Confirmă configurația/)
   assert.equal(review.readConfiguration('Other venue').confirmed,null)
 }finally{demoAs('mara')}
 console.log('OK: configuration review, session restore, changed sections and daily headliners')
}
assert.ok(renderPage('teren').includes('Asistent GIS'))
assert.ok(renderPage('configurare').includes('Secțiunea de configurat'))
assert.doesNotMatch(renderPage('configurare'),/>0[1-8](?:<| · )/)
{
 const {UI,Simulation,TrainSchedule,initialWeather,randomWeather,weatherRange,loadWeather,saveWeather,loadTrains,saveTrains,fromDemo,demoLineup,zoneNames,pressureWindows,frameIndex}=bundle(`
  export {UI,demoLineup} from './src/festival/ui'
  export {Simulation} from './src/festival/simulation'
  export {TrainSchedule} from './src/festival/trains.jsx'
  export {loadTrains,saveTrains} from './src/festival/trains.js'
  export {initialWeather,randomWeather,weatherRange,loadWeather,saveWeather} from './src/festival/conditions'
  export {fromDemo} from './src/festival/lineup'
  export {zoneNames} from './src/festival/plan'
  export {pressureWindows,frameIndex} from './src/festival/use-forecast'
 `)
 const h=require('react').createElement
 const data={plan:input,slots:zoneNames(input),shows:fromDemo(demoLineup),simMinute:1350,
   event:{open:'16:00',close:'05:00',day1:'69000',day2:'82000',day3:'74000'},
   forecasts:initialWeather(),trains:loadTrains(),zone:-1,can:()=>true}
 const screen=(simDay,props={},page=Simulation)=>require('react-dom/server').renderToStaticMarkup(
   h(UI.Provider,{value:{...data,simDay,...props}},h(page)))
 for(const [day,artist] of ['David Guetta','Martin Garrix','Alan Walker'].entries()){
  const html=screen(day)
  assert.ok(html.includes(artist))
  assert.match(html,/Meteo aleatoriu/)
  assert.match(html,/aria-label="Configurează vremea"/)
  assert.doesNotMatch(html,/class="(?:twin-layers|pl-tools)"|>(?:Fluxuri|Densitate|Parcări|Locații)<\/button>/)
  assert.match(html,/Vârfuri de aglomerație/)
  assert.match(html,/aria-valuetext="22:30"/)
  assert.doesNotMatch(html,/NaN|undefined|Infinity/)
  const config=screen(day,{},TrainSchedule)
  for(const t of data.trains.filter(t=>t.day===day)){
   assert.ok(config.includes(t.name))
   const [h,m]=t.time.split(':').map(Number)
   const end=(h<16?h+24:h)*60+m+t.after
   assert.equal(html.includes(t.name),end>data.simMinute&&end-t.after-t.before<29*60)
  }
  const weather=data.forecasts[day]
  for(const {minute,kind} of weather){
   const next=randomWeather(weather,minute,()=>.29)
   assert.notEqual(next.find(w=>w.minute===minute).kind,kind)
  }
 }
 const friday=data.forecasts[0]
 const wet=weatherRange(friday,1380,1560,1740,'storm',17)
 assert.deepEqual(wet.filter(w=>w.kind==='storm').map(w=>w.minute),[1380,1440,1500])
 assert.equal(wet.find(w=>w.minute===1560),friday.find(w=>w.minute===1560))
 assert.equal(wet.find(w=>w.minute===1440).temp,17)
 assert.equal(weatherRange(friday,960,1740,1740,'rain',NaN),friday)
 assert.equal(weatherRange(friday,960,1740,1740,'fog',26),friday)
 const allDay=weatherRange(friday,969,1740,1740,'cloudy',24)
 assert.ok(allDay.filter(w=>w.minute>=960&&w.minute<=1740).every(w=>w.kind==='cloudy'&&w.temp===24))
 const days=[wet,...data.forecasts.slice(1)]
 assert.match(screen(0,{forecasts:days,simMinute:1440}),/17°C<\/b><span>Furtună/)
 assert.doesNotMatch(screen(1,{forecasts:days,simMinute:1440}),/17°C<\/b><span>Furtună/)
 let savedDays
 global.localStorage={getItem:()=>savedDays,setItem:(_,s)=>{savedDays=s}}
 try{
   saveWeather(days)
   assert.deepEqual(loadWeather(),days)
   savedDays='[null,[],{}]'
   assert.deepEqual(loadWeather(),data.forecasts)
 }finally{delete global.localStorage}
 const opening=renderPage('simulare')
 assert.match(opening,/Estimare demo · Ziua 1/)
 assert.match(opening,/aria-valuetext="16:00"/)
 assert.match(opening,/Se deschid porțile/)
 assert.match(screen(0,{simMinute:null,event:{...data.event,open:'15:42'}}),/aria-valuetext="15:42"/)
 assert.match(screen(0,{simMinute:1246}),/David Guetta în 29 min/)
 assert.match(screen(0,{simMinute:1275}),/David Guetta · Live/)
 assert.match(screen(0,{simMinute:1395}),/Moment artistic · Foc de artificii/)
 assert.match(screen(1,{simMinute:1520,zone:4}),/aria-valuetext="01:20"/)
 assert.match(screen(1,{compareOpen:true,scenario:1}),/98\.400/)
 assert.match(screen(1,{shows:[],trains:[]}),/Nu sunt trenuri/)
 assert.doesNotMatch(screen(1,{can:()=>false}),/Editează orarul|Deschide Teren GIS/)
 const frames=[75,80,105,73,91,0].map((v,i)=>({minute:i*5,zones:[{index:3,v,n:v}]}))
 assert.deepEqual(pressureWindows(frames).map(w=>[w.start,w.peak,w.end]),[[5,10,15],[20,20,25]])
 assert.deepEqual([-1,11,14,30].map(t=>frameIndex(frames,t)),[0,2,3,5])
 try{
  const values=new Map()
  global.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  const custom=[{...data.trains[0],name:'Test',before:4,after:2,time:'00:12'}]
  values.set('festival-twin:trains:v1',JSON.stringify([{id:'old',name:'A',day:2,time:'01:45',direction:'arrival',people:500}]))
   assert.deepEqual(loadTrains(),[{id:'old',name:'A',day:2,time:'01:45',before:2,after:1}])
   assert.ok(saveTrains(custom));assert.deepEqual(loadTrains(),custom)
  assert.ok(saveTrains([]));assert.deepEqual(loadTrains(),[])
 }finally{delete global.localStorage}
 console.log('OK: three simulation days, hourly weather changes, train storage, selected time, congestion windows and permissions')
}
const navLinks=html=>Array.from(html.matchAll(/href="#([a-z]+)"/g),match=>match[1])
const planningScreen=renderPage('simulare')
assert.match(planningScreen,/aria-expanded="true" aria-controls="nav-simulare">Simulare/)
assert.match(planningScreen,/aria-expanded="true" aria-controls="nav-live">Timp real/)
assert.doesNotMatch(planningScreen,/class="work-modes"/)
assert.doesNotMatch(planningScreen,/sim-scenarios|Compară scenarii|>Scenarii</)
assert.match(planningScreen,/aria-label="Cheie API CARTO"/)
assert.match(planningScreen,/type="password"[^>]+placeholder="Introdu cheia pentru conectare directă"/)
assert.doesNotMatch(planningScreen,/id="sim-scenarios"/)
const planning=['configurare','simulare','laborator'],realtime=['live','camere','alerte']
const pages=['acasa','teren','program',...planning,...realtime,'echipa']
assert.deepEqual(navLinks(landing.match(/<div id="nav-simulare">.*?<\/div>/s)[0]),planning)
assert.deepEqual(navLinks(landing.match(/<div id="nav-live">.*?<\/div>/s)[0]),realtime)
for(const name of pages){
  const screen=renderPage(name)
  assert.deepEqual(navLinks(screen),pages)
  if(planning.includes(name))assert.match(screen,/data-mode="simulare" data-current="true"/)
  if(realtime.includes(name)){
    assert.match(screen,/data-mode="live" data-current="true"/)
    assert.match(screen,/Date simulate · /)
  }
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
  assert.match(renderPage('camere'),/Întregul festival/)
  for(const name of ['acasa','camere','laborator','alerte']){
    assert.doesNotMatch(renderPage(name),/NaN|undefined|Infinity/)
  }
}finally{delete global.localStorage}
delete global.sessionStorage
console.log('OK: two navigation modes, embedded scenarios, integrated GIS + 9 event pages, shared plan, updated stage, custom imports')

// Check the background switch without network calls or a live CARTO account.
const {setBase,twinBasemapCamera}=bundle('export * from "./src/map"')
{
 const {twinGeometry,cameraHome,cameraView}=bundle('export * from "./src/festival/twin-geometry"')
 const geometry=twinGeometry(input)
 for(const [w,h] of [[726,72],[60,500],[1,1]]){
   const view=cameraView(geometry,cameraHome,w,h)
   const {center,zoom}=twinBasemapCamera(geometry,view)
   assert.ok(Math.abs(center[1])<85&&Number.isFinite(zoom))
   assert.ok(Math.hypot(...geometry.project(center))<40000)
 }
 for(const flat of [false,true])for(const zoom of [1,3.8,12]){
   const view=cameraView(geometry,{...cameraHome,flat,zoom,angle:.41,dx:38,dy:-26},1350,711)
   const camera=twinBasemapCamera(geometry,view)
   const middle=view.screen(geometry.project(camera.center))
   assert.ok(Math.hypot(middle[0]-675,middle[1]-355.5)<.01)
   assert.ok(Math.abs(camera.bearing*Math.PI/180+.41)<1e-8)
   assert.ok(Math.abs(512*2**camera.zoom/(40075016.686*Math.cos(camera.center[1]*Math.PI/180))-view.scale)<.0001)
 }
}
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
   assert.equal(url,'/api/carto/basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json')
   return Response.json({glyphs:'https://example.test/{fontstack}/{range}.pbf',sources:{carto:{type:'vector'}},layers:[
     {id:'roads',type:'line',source:'carto','source-layer':'roads'},
     {id:'labels',type:'symbol',source:'carto',layout:{'text-font':['Regular']}}
   ]})
 }
 setBase(map,'CARTO')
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
  export {initialWeather,weatherRange,weatherPreset} from "./src/festival/conditions"
  export {fromDemo} from "./src/festival/lineup"
  export {demoLineup} from "./src/festival/ui"
  export {demoIssues} from "./src/festival/alert-rules"
  export {makeHazard} from "./src/festival/hazards"
  export {snapshot} from "./src/festival/monitoring"
  export {zoneNames,stageNames} from "./src/festival/plan"
  export {initial} from "./src/geo"
  export {accounts,allows} from "./src/festival/access"
  export {runActions,stateOf,allowedTools,destination} from "./src/festival/actions"
 `)
 const monitor=A.snapshot(300,A.zoneNames(A.initial),[A.makeHazard('surge',250,()=>1)])
 const forecasts=A.initialWeather()
 const extreme=A.weatherPreset('extreme',960)
 forecasts[0]=A.weatherRange(forecasts[0],960,1080,1740,extreme.kind,extreme.temp)
 forecasts[0]=A.weatherRange(forecasts[0],1260,1320,1740,'storm',18)
 forecasts[0]=A.weatherRange(forecasts[0],1680,1740,1740,'rain',19)
 const ctx=A.assistantContext({forecasts,user:A.accounts[0],can:g=>A.allows(A.accounts[0],g),sections:[['acasa','Panou general']],page:'Panou general',
  event:{name:'NIBIRU',dates:'16 – 18 iulie 2027',place:'Costinești',total:'150000',day1:'69000',day2:'82000',day3:'74000',open:'16:00',close:'05:00'},
  plan:A.initial,stages:A.stageNames(A.initial),shows:A.fromDemo(A.demoLineup),monitor,issues:A.demoIssues(monitor),status:{},
  members:A.accounts,variants:[],saved:[],scenario:0,config:{step:0,details:{}}})
 assert.equal(ctx.meteo[0].maxGradeC,39)
 assert.deepEqual(ctx.meteo[0].intervaleCaldura,['Caniculă extremă 16:00–18:00'])
 assert.deepEqual(ctx.meteo[0].precipitatii,['Ploaie 20:00–21:00','Furtună 21:00–22:00','Ploaie 04:00–05:00'])
 assert.equal(ctx.program.seturi.length,49)
 assert.ok(ctx.program.verificari.pesteCapacitate.some(t=>t.startsWith('Martin Garrix')))
 assert.equal(ctx.acum.zi,'Vineri, 16 iulie')
 assert.equal(ctx.acum.peScene[0].acum,'David Guetta (21:15–23:15)')
 assert.equal(ctx.utilizator.pages[0].id,'acasa')
 assert.ok(ctx.utilizator.poateModifica.includes('scenarios'))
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
  // Tool calls arrive in pieces and only the tools the page allows come back as actions.
  global.fetch=async(url,options)=>{
   sent=JSON.parse(options.body)
   return stream(['data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"change_lineup","arguments":"{\\"operations\\":[{\\"action\\":"}}]}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"remove\\",\\"name\\":\\"Golan\\"}]}"}}]}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":1,"function":{"name":"manage_team","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}','data: [DONE]'])
  }
  const called=(await (await ask({...question,tools:['change_lineup','unknown']})).text()).trim().split('\n').map(l=>JSON.parse(l))
  assert.deepEqual(sent.tools.map(t=>t.function.name),['change_lineup'])
  assert.deepEqual(called[0].actions,[{name:'change_lineup',args:{operations:[{action:'remove',name:'Golan'}]}}])
  assert.equal(called.at(-1).done,true)
  console.log('OK: assistant snapshot of the demo, streamed answer, tool calls, provider error mid-stream and before it')
 }finally{
  global.fetch=originalFetch
  server.close()
 }
 // Proposed changes are checked against the lineup, the festival hours, the roles and the team rules.
 const admin=A.accounts[0],sets=A.fromDemo(A.demoLineup),garrix=sets.find(s=>s.name==='Martin Garrix')
 const state=A.stateOf({shows:sets,event:{open:'16:00',close:'05:00',day2:'82000'},config:{details:{}},status:{},members:A.accounts,trains:[],variants:[],scenario:0,plan:A.initial})
 const env={stages:A.stageNames(A.initial),can:g=>A.allows(admin,g),user:admin,issues:A.demoIssues(monitor)}
 const run=A.runActions([{name:'change_lineup',args:{operations:[{action:'move',id:garrix.id,start:'21:30'},
   {action:'add',name:'Coldplay',day:2,stage:'Center Stage',start:'04:00',end:'05:15'},{action:'remove',name:'Golan'}]}},
  {name:'update_event',args:{close:'05:30',day2:90000}},{name:'manage_team',args:{operations:[{action:'remove',id:admin.id}]}},
  {name:'update_alerts',args:{changes:[{id:'cap-1',team:'Echipă acces'}]}}],state,env)
 assert.deepEqual(run.items.map(i=>i.ok),[true,true,false,true,true,false,true])
 assert.match(run.items[2].text,/Show de drone/)
 assert.equal(run.state.event.close,'05:30')
 assert.equal(run.state.sets.find(s=>s.name==='Coldplay').end,1755)
 assert.equal(run.state.sets.some(s=>s.name==='Golan'),false)
 assert.deepEqual(run.state.status['cap-1'],{state:'În lucru',team:'Echipă acces'})
 assert.equal(state.sets,sets)
 const compare=[{name:'scenarios',args:{action:'select',index:1}}]
 const comparison=A.runActions(compare,state,env)
 assert.equal(comparison.state.scenario,1)
 assert.deepEqual(A.destination(compare,comparison,state),{page:'simulare',step:null})
 const denied=A.runActions(compare,state,{...env,can:()=>false})
 assert.equal(A.destination(compare,denied,state),null)
 assert.deepEqual(A.allowedTools(g=>A.allows(A.accounts.find(a=>a.role==='operator'),g)),['update_alerts'])
 console.log('OK: assistant actions checked for overlaps, hours, roles and team rules, without touching the state')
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
// The launcher and documentation also contain the public default model identifiers.
const secrets=['.env','.env.openrouter','.env.local'].flatMap(name=>{
  if(!fs.existsSync(name))return []
  const {OPENROUTER_MODEL,OPENROUTER_IMAGE_MODEL,...values}=parseEnv(fs.readFileSync(name,'utf8'))
  return Object.values(values)
})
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
