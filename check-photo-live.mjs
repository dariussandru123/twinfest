import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import esbuild from 'esbuild'
import {detailScale,detailBounds,zoneStyle} from './src/festival/drone-zones.js'
import {trainFilters,reconstruct} from './src/festival/detail-model.js'

// Exercise all 64 output positions and an incomplete final strip.
assert.equal(detailScale,8)
assert.deepEqual([detailBounds.width*detailScale,detailBounds.height*detailScale],[6016,4480])
const rgba=Uint8ClampedArray.from({length:128*128*4},(_,i)=>i%4===3?255:(i*17+(i>>6))%255)
const {filters,samples}=trainFilters(rgba,128,128)
assert.ok(samples>0&&filters.every(Number.isFinite))
let rows=0
reconstruct(rgba.slice(0,10*53*4),10,53,filters,false,{
 getImageData(x,y,w,h){
  assert.deepEqual([x,y,w],[0,rows,80])
  return {data:new Uint8ClampedArray(w*h*4).fill(127),height:h}
 },
 putImageData(strip,x,y){
  assert.deepEqual([x,y],[0,rows])
  assert.ok(strip.data.some(c=>c!==127))
  rows+=strip.height
 }
})
assert.equal(rows,53*8)

const source=`
 export {initial} from './src/geo'
 export {UI} from './src/festival/ui'
 export {allows} from './src/festival/access'
 export {frameInterval} from './src/festival/camera-profile'
 export {alertPosition,densityBand,densityText,zoneDensity,mapReadings,cameraMarker,viewport,placeLabels} from './src/festival/live-map'
 export {liveModel} from './src/festival/live-feed'
 export {densityReadings,placeDensities} from './src/festival/live-density'
 export {Live} from './src/festival/terrain'
 export {Cameras,CameraDetail} from './src/festival/camera-view'
 export {cameraScene} from './src/festival/camera-scene'
 export {sectorAerial} from './src/festival/drone-preview'
 export {createStudio,frameKey} from './src/festival/frame-stream'
 export {photoCells} from './src/festival/photo-geo'
 export {locatedAnalysis,photoSnapshot} from './src/festival/photo-analysis'
 export {zoneNames,projectPlan} from './src/festival/plan'
 export {snapshot} from './src/festival/monitoring'`
const {outputFiles}=esbuild.buildSync({stdin:{contents:source,resolveDir:process.cwd()},
 platform:'node',bundle:true,packages:'external',loader:{'.geojson':'json','.css':'empty'},write:false,format:'cjs'})
const mod={exports:{}}
new Function('require','module','exports',outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports)
const {initial:plan,UI,allows,frameInterval,Live,Cameras,createStudio,frameKey,photoCells,
 locatedAnalysis,photoSnapshot,zoneNames,projectPlan,snapshot}=mod.exports
const slots=zoneNames(plan),monitor=snapshot(0,slots),{id}=monitor.drone
const rgb=frameKey(id,'rgb'),thermal=frameKey(id,'thermal'),period=frameInterval*1000
const calls=[],flush=()=>new Promise(resolve=>setImmediate(resolve))
let time=0,timer,finish
// Simulate different request durations so two exposures overlap briefly.
// The generator and the vision service are both replaced, including the guide.
const studio=createStudio({
 plan,slots,start:0,now:()=>time,makeGuide:()=>'projected-guide',
 later:(callback,delay)=>timer={callback,at:time+delay},cancel:()=>{timer=null},
 request:async frame=>{
  assert.equal(frame.benchmark,undefined,'The backend supplies the original photograph')
  assert.equal(frame.reference,'projected-guide')
  calls.push(frame)
  time+=calls.length===1?2500:500
  return 'mock-frame-'+calls.length
 },
 analyze:async ({scene,source,benchmark,reference})=>{
  assert.equal(benchmark,undefined)
  assert.equal(reference,'projected-guide')
  const cells=photoCells(scene,source,plan)
  const result=locatedAnalysis({aligned:calls.length!==3,photographic:calls.length!==4,
   cells:[{id:1,level:calls.length===1?1:3,confidence:.85},{id:2,level:2,confidence:.69},
    {id:3,level:0,confidence:.7}]},cells)
  if(calls.length===5)return new Promise(resolve=>{finish=()=>resolve(result)})
  time+=100
  return result
 }
})
// Switching perspective does not create an extra sensor or start a capture.
{
 const {CameraDetail,cameraScene,sectorAerial}=mod.exports
 const views=new Set(),poles=monitor.sources.filter(s=>!s.drone)
 for(const pole of poles){
  const {crop}=sectorAerial(plan,pole.zone,cameraScene(plan,pole).camera,true)
  const style=zoneStyle(pole.zone,detailBounds,crop)
  const [x,y,w,h]=[style.left,style.top,style.width,style.height].map(parseFloat)
  assert.ok(x<=0&&y<=0&&x+w>=100&&y+h>=100,'Entire sector covered by 8× detail: '+pole.id)
  views.add(crop.join(','))
 }
 assert.equal(views.size,poles.length)
 function renderSector(id,mode='rgb',registered=true,state=monitor){
  const liveImages={registered,frames:sensor=>[
   {minute:1340,time:'22:20',url:sensor+'.webp',detailUrl:sensor+'-8x.jpg'},
   {minute:1360,time:'22:40',url:'future.webp'}]}
  const value={plan,studio,liveImages,monitor:{...state,live:{minute:1351}},can:()=>true}
  return renderToStaticMarkup(h(UI.Provider,{value},h(CameraDetail,{id,mode})))
 }
 const pole=renderSector('CAM 01')
 assert.match(pole,/CAM 01 · stâlp · sector 1<\/option><option value="aerial:CAM 01">Dronă 01 · sector 1/)
 assert.doesNotMatch(pole,/aerial-window/)
 const aerial=renderSector('aerial:CAM 01')
 assert.match(aerial,/Vedere din dronă · Center Stage · sector 1/)
 assert.match(aerial,/src="rgb-8x.jpg"/)
 assert.match(aerial,/Cadru 22:20/)
 assert.match(aerial,/Comută ecranul complet/)
 assert.doesNotMatch(aerial,/future.webp|Generează|Generare în serie|Consumă credit/)
 assert.match(renderSector('aerial:CAM 17','thermal'),/src="thermal-8x.jpg"/)
 assert.match(renderSector('aerial:CAM 01','rgb',false),/Simulare GIS/)
 const lost={...monitor,sources:monitor.sources.map(s=>s.id==='CAM 01'?{...s,online:false,estimate:undefined}:s)}
 const backup=renderSector('aerial:CAM 01','rgb',true,lost)
 assert.match(backup,/CAM 01 nu are semnal/)
 assert.match(backup,/src="rgb-8x.jpg"/)
 assert.equal(calls.length,0)
}
async function advance(){
 assert.equal(timer?.at,calls.length*period)
 time=timer.at
 timer.callback()
 await flush()
}
const layer=(at=time)=>photoSnapshot(studio.getCaptures(),at)
const last=key=>studio.getSnapshot()[key].history.at(-1)
const rgbRun=studio.begin(id,'rgb',10,'mock')
await flush()
assert.equal(last(rgb).usedBenchmark,true)
assert.equal(layer(2599),null)
assert.deepEqual(layer().points.map(p=>[p.id,p.level]),[[1,1],[3,0]])
assert.equal(layer().expiresAt,2500+period)
assert.equal(layer(2500+period),null)
studio.stop(rgb)
await rgbRun

const run=studio.begin(id,'thermal',10,'mock')
await advance()
assert.equal(calls[1].previous,'mock-frame-1')
assert.equal(layer(time-1).points[0].mode,'rgb')
assert.deepEqual(layer().points.map(p=>[p.source,p.mode,p.level]),[[id,'thermal',3],[id,'thermal',0]])
assert.equal(layer().expiresAt,500+2*period)
assert.equal(layer(layer().expiresAt),null)

// Operators can see the same simulated observations without acquiring the
// administrator's billable camera controls. Never combine both heat layers.
function render(Page,role,photoData=layer()){
 const user={role},can=grant=>allows(user,grant)
 assert.ok(can('live'))
 const value={user,can,active:[],event:plan,plan,monitor,studio,captures:studio.getCaptures(),photoData}
 return renderToStaticMarkup(h(UI.Provider,{value},h(Page)))
}
const [x,y]=projectPlan(plan).project(layer().points[0].point)
for(const role of ['admin','operator']){
 const html=render(Live,role)
 assert.match(html,/aria-pressed="true">Imagini AI/)
 assert.ok(html.includes('translate('+x+' '+y+')'))
 assert.match(html,/Densitate simulată · 2 puncte/)
 assert.match(html,/Dens · încredere 85%/)
 assert.doesNotMatch(html,/url\(#heat/)
 assert.doesNotMatch(render(Cameras,role),/Simulează cadre AI|Adaugă cameră/)
}
const baseMap=render(Live,'operator',null)
assert.match(baseMap,/Hartă GIS 2D/)
assert.doesNotMatch(baseMap,/url\(#heat|twin-map|sim-console|Imagini AI/)
assert.doesNotMatch(baseMap,/<canvas/)
assert.equal((baseMap.match(/class="ops-marker"/g)||[]).length,6)
const {densityBand,densityText,zoneDensity,mapReadings,cameraMarker,viewport,placeLabels}=mod.exports
assert.equal(densityBand(1.49),null)
assert.equal(densityBand(1.5),'busy')
assert.equal(densityBand(3),'high')
assert.equal(densityText(2.98),'2,9 pers./m²')
assert.equal(densityText(3.21),'3,2 pers./m²')
const layout={areas:[100,200,300,30,90,120],barCapacity:850}
assert.equal(zoneDensity({index:0,n:185},null,layout),1.85)
assert.equal(zoneDensity({index:3,n:800},{},layout),null)
assert.equal(zoneDensity({index:5,n:42},{density:3.1},layout),3.1)
assert.equal(zoneDensity({index:5,n:null},{density:3.1},layout),null)
assert.equal(zoneDensity({index:4,n:400},null,null),null)
const entrances=[{lane:{width:3,points:[[0,0],[3,4]]}},{lane:{width:5,points:[[0,0],[0,2]]}}]
assert.equal(zoneDensity({index:4,n:50},{},{entrances}),2)
const liveImages={registered:true,mode:'thermal',frames:()=>[{url:'mock-infrared.jpg',minute:960,time:'16:00'}]}
const withAlerts={plan,monitor,liveLayout:layout,liveImages,zone:1,active:[
 {id:'capacity',zone:1,site:'Scena 01',title:'Public peste capacitate'},
 {id:'thermal',thermal:{spot:{point:layer().points[0].point}},site:'Vegetație',title:'Detecție termică'},
 {id:'all',zone:null,site:'Tot festivalul',title:'Vânt puternic'}]}
const alertMap=renderToStaticMarkup(h(UI.Provider,{value:withAlerts},h(Live)))
assert.match(alertMap,/class="ops-incident"[^>]+aria-label="Public peste capacitate/)
assert.match(alertMap,/class="ops-incident"[^>]+aria-label="Detecție termică/)
assert.match(alertMap,/class="ops-general".*?Vânt puternic/)
assert.match(alertMap,/class="ops-density" data-band="high"/)
assert.match(alertMap,/pers.\/m²/)
assert.equal((alertMap.match(/src="mock-infrared.jpg"/g)||[]).length,5)
assert.match(alertMap,/aria-pressed="true">Termoviziune/)
assert.doesNotMatch(alertMap,/<canvas/)
const offline={...monitor,zones:monitor.zones.map(z=>z.index!==1?z:{...z,n:null,sources:z.sources.map(s=>({...s,online:false}))})}
const offlineMap=renderToStaticMarkup(h(UI.Provider,{value:{...withAlerts,monitor:offline}},h(Live)))
assert.match(offlineMap,/data-lost="true"[^>]+Fără semnal/)
assert.equal((offlineMap.match(/src="mock-infrared.jpg"/g)||[]).length,3)
const markers=projectPlan(plan).markers
const moving={...monitor,live:{frame:{zones:[{index:5,density:3.2,peakPoint:[123,321]}]}}}
const busyPath=mapReadings(moving,layout,{unproject:p=>p},{markers,project:p=>p}).zones.find(z=>z.index===5)
assert.deepEqual(busyPath.pos,[markers[5].x,markers[5].y])
assert.deepEqual(busyPath.peakPos,[123,321])
const locate=alert=>mod.exports.alertPosition(alert,[busyPath],[6,9],{project:([x,y])=>[x+1,y+1]})
assert.deepEqual(locate({zone:7}),[6,9])
assert.deepEqual(locate({zone:5,key:'live:crowd-5'}),busyPath.peakPos)
assert.deepEqual(locate({zone:5,key:'live:loss-5'}),busyPath.pos)
assert.deepEqual(locate({zone:5,point:[12,15],review:true}),[13,16])
assert.deepEqual(locate({thermal:{spot:{point:[1,3]}}}),[2,4])
assert.equal(locate({zone:5,site:'Tot festivalul'}),null)
assert.equal(locate({zone:12}),null)
const pin={id:'capacity',pos:[300,230],place:'Scena 01',team:'Echipă acces',label:'Public peste capacitate'}
const located=renderToStaticMarkup(h(UI.Provider,{value:{...withAlerts,issues:withAlerts.active,pin,status:{capacity:{state:'În lucru',team:'Dispecerat'}}}},h(Live)))
assert.match(located,/class="map-target"/)
assert.match(located,/class="ops-location".*?Scena 01 · Dispecerat · În lucru/)
assert.doesNotMatch(located,/class="ops-incident"[^>]+aria-label="Public peste capacitate/)
// Density is a view of the same stream. Even a located alert, a site-wide
// warning and optional photo analysis stay off this layer.
const {densityReadings,placeDensities}=mod.exports
const densityPage=renderToStaticMarkup(h(UI.Provider,{value:{...withAlerts,liveLayer:'density',
 issues:withAlerts.active,monitor:offline,pin,photoData:layer()}},h(Live)))
assert.match(densityPage,/role="tab" id="live-density"[^>]+aria-selected="true"/)
assert.match(densityPage,/Densitate pe zone/)
assert.match(densityPage,/density-circle density-tone/)
assert.match(densityPage,/Scena 01 · Fără semnal/)
assert.match(densityPage,/Deschide camera · Scena 01/)
assert.doesNotMatch(densityPage,/ops-incident|ops-general|ops-marker|map-target|ops-location|Alerte active|Vânt puternic|Imagini AI/)
const areas={entrances:entrances.map(({lane},i)=>({lane:{...lane,gate:i,id:'g'+i},name:'Intrare '+i}))}
const live={frame:{gates:[{gate:0,n:30},{gate:1,n:5}],zones:[{index:5,peakPoint:[360,230]}]}}
const input={zones:[{name:'Porți',n:35,index:4,pos:[230,87]},{name:'Alee',index:5,n:2,pos:[0,0],density:.03,peak:true}],
 hot:[{name:'Piață',id:'piata',peak:3.1,pos:[370,240]}]}
const readings=densityReadings(input,{live},areas,{unproject:p=>p},{project:p=>p})
assert.deepEqual(readings.map(r=>r.text),['2,0','0,5','<0,1','3,1'])
assert.deepEqual(readings.map(r=>r.band),['busy','low','low','high'])
assert.deepEqual(readings[2].pos,[360,230])
const outage=densityReadings({...input,zones:[{...input.zones[0],n:null}]},{live},areas,{unproject:p=>p},{project:p=>p})
assert.equal(outage[0].density,null)
assert.equal(outage[1].label,'Fără semnal')
for(const [width,height] of [[295,365],[460,490],[500,420],[760,570]]){
 const view=viewport(width,height,1,[370,249])
 const clustered=readings.map((item,i)=>({...item,pos:[365+i,250],anchor:[365+i,250]}))
 const circles=placeDensities(clustered,view,width,height,'lane-piata')
 assert.equal(circles.length,4)
 assert.equal(circles[0].id,'lane-piata')
 for(const [i,c] of circles.entries()){
  assert.ok(c.x>=c.r&&c.y>=c.r&&c.x+c.r<=width&&c.y+c.r<=height)
  for(const p of circles.slice(i+1))assert.ok(Math.hypot(p.x-c.x,p.y-c.y)>=c.r+p.r)
 }
}
// Changing the peak's location or crossing a colour band must not nudge
// the circle or its neighbours. Only the selected peak gets a leader.
const lanePlan={...areas,lanes:[{id:'piata',points:[[300,230],[305,230],[440,230]]}]}
const corridor={...input,zones:[],hot:[{...input.hot[0],pos:[305,230]}]}
const readLanes=(data,stream)=>densityReadings(data,stream,lanePlan,{unproject:p=>p},{project:p=>p})
const current=readLanes(corridor,{live})
assert.deepEqual(current[0].anchor,[370,230])
const view=viewport(760,570,1,[370,249])
const fixed=placeDensities(current,view,760,570,null)
const next=readLanes({...corridor,hot:[{...input.hot[0],pos:[430,230],peak:1.75}]},{live})
const updated=placeDensities(next,view,760,570,'lane-piata',fixed)
assert.deepEqual(updated.map(p=>[p.x,p.y,p.r]),fixed.map(p=>[p.x,p.y,p.r]))
assert.equal(updated[0].band,'busy')
assert.deepEqual([updated[0].px,updated[0].py],view.screen([430,230]))
const cool={id:'piata',name:'Piață',peak:.75,point:[420,230]}
const model=mod.exports.liveModel({open:0,close:10,frames:[0,5,10].map(minute=>({minute,zones:[],total:0,entering:0,leaving:0}))},
 {countFrame:frame=>({...frame,hot:frame.minute===0?[{...cool,peak:3.1}]:[],lanePeaks:[cool]})})
model.read(0)
const after=minute=>readLanes({zones:[],hot:[]},{model,live:{frame:model.read(minute)}})
assert.equal(after(4)[0].density,.75)
assert.equal(after(5).length,0)
console.log('OK: density layer without alerts, separate gates, weak readings, outages and clustered map circles')
for(const [width,height] of [[295,365],[344,400],[430,560],[512,420],[760,570]]){
 const view=viewport(width,height,1,[370,249])
 const items=markers.map(({x,y,name},index)=>cameraMarker({index,name,pos:[x,y],density:index<3?2.5:0},width))
 items.unshift({pos:items[1].pos,width:32,height:32},{pos:[166,37],width:32,height:32})
 const labels=placeLabels(items,view,width,height)
 assert.equal(labels.length,items.length)
 for(const [i,l] of labels.entries()){
  assert.ok(l.x>=0&&l.y>=0&&l.x+l.w<=width&&l.y+l.h<=height)
  for(const r of labels.slice(i+1))assert.ok(l.x+l.w<=r.x||r.x+r.w<=l.x||l.y+l.h<=r.y||r.y+r.h<=l.y,'Overlapping live markers at '+width)
 }
}
assert.equal(mapReadings(monitor,layout,{rail:{point:[1,2]},unproject:p=>p},{...projectPlan(plan),project:p=>p}).rail[1],2)

await advance()
assert.equal(last(thermal).analysis.status,'misaligned')
assert.equal(layer(),null)
const captures=studio.getCaptures()
studio.seek(thermal,0)
assert.equal(studio.getCaptures(),captures)
assert.equal(layer(),null)
assert.equal(layer(period+600).points[0].mode,'thermal')
await advance()
assert.equal(calls[3].previous,null)
assert.equal(last(thermal).analysis.status,'quality')
await advance()
assert.equal(calls[4].previous,null)
assert.equal(last(thermal).analysis.status,'pending')
studio.stop(thermal)
assert.equal(last(thermal).analysis.status,'interrupted')
finish() // A late successful response must not re-publish a cancelled analysis.
await run
assert.equal(studio.getCaptures()[thermal].history.at(-1).analysis.status,'interrupted')
assert.equal(layer(),null)
studio.dispose()
console.log('OK: simulated GIS density, capture times, expiry, switching sensors, rejected frames, cancellation and live roles')
