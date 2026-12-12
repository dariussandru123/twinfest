import {strict as assert} from 'node:assert'
import esbuild from 'esbuild'

const source=`
 export * from "./src/geo"
 export * from "./src/festival/camera-scene"
 export * from "./src/festival/photo-geo"
 export * from "./src/festival/plan"
 export * from "./src/festival/monitoring"`
const {outputFiles}=esbuild.buildSync({stdin:{contents:source,resolveDir:process.cwd()},
 platform:'node',bundle:true,loader:{'.geojson':'json'},write:false,format:'cjs'})
const mod={exports:{}}
new Function('module','exports',outputFiles[0].text)(mod,mod.exports)
const {initial,validate,create,transform,reshape,kind,bounds,center,zoneNames,anchors,
 snapshot,photoCells,cameraScene,cameraProjection,overviewShapes}=mod.exports
const plan=validate(initial),{drone,sources}=snapshot(0,zoneNames(plan))

function inside(ring,[x,y]){
 let crossings=0
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[c,d]=ring[i]
  if((a>x)!==(c>x)&&y<b+(x-a)*(d-b)/(c-a))crossings++
 }
 return crossings%2===1
}
function checkCells(plan,source){
 const scene=cameraScene(plan,source),cells=photoCells(scene,source,plan)
 const project=cameraProjection(scene.camera,16,9)
 const [[w,s],[e,n]]=bounds(plan.features)
 const [lon,lat]=source.drone?[(w+e)/2,(s+n)/2]:center(anchors(plan)[source.zone])
 const roofs=source.drone?overviewShapes(scene).filter(s=>s.height_m&&s.footprint)
  .map(s=>s.footprint.map(p=>project(p,s.height_m))):[]
 assert.ok(cells.length<=160)
 cells.forEach(({id,point,box:[l,t,r,b],zone,pixel},i)=>{
  assert.equal(id,i+1)
  assert.ok(l>=0&&t>=0&&r<=1&&b<=1)
  if(source.drone)assert.ok(Math.abs((r-l)*16-(b-t)*9)<1e-10)
  else assert.equal(zone,source.zone)
  const [x,y]=project([(point[0]-lon)*111320*Math.cos(lat*Math.PI/180),(point[1]-lat)*111320])
  assert.ok(x/16>l&&x/16<r&&y/9>t&&y/9<b,'GIS point must project back into its numbered cell')
  if(source.drone)assert.ok(Math.hypot(x/16-pixel[0],y/9-pixel[1])<1e-8,'The camera dot and the GIS marker must represent the same ground point')
  assert.ok(!roofs.some(roof=>inside(roof,[x,y])),'A raised roof hides the ground behind it')
  const ground=plan.features.filter(f=>f.geometry.type==='Polygon'&&!f.properties.site_boundary&&
   f.geometry.coordinates.filter(ring=>inside(ring,point)).length%2)
  assert.ok(ground.length&&ground.every(f=>['walkable','walkable_slow','venue','zone','path'].includes(kind(f))))
 })
 return cells
}

const cells=checkCells(plan,drone)
assert.ok(cells.length>=50&&cells.length<=100)
const poles=sources.filter(s=>!s.drone).map(s=>{
 const result=checkCells(plan,s)
 assert.equal(result.length,1)
 assert.deepEqual(result[0].box,[0,0,1,1])
 return result[0].point.join(',')
})
assert.equal(new Set(poles).size,30)
// Move the main stage over an existing sample. No sample should remain on it.
const main=anchors(plan)[0],[x,y]=center(main),[a,b]=cells[0].point
const moved=transform(main,([u,v])=>[u+a-x,v+b-y])
const updated=checkCells({...plan,features:plan.features.map(f=>f===main?moved:f)},drone)
assert.ok(updated.length&&!updated.some(c=>inside(moved.geometry.coordinates[0],c.point)))

const boundary=reshape(create('zone',[25,45],1),3,0)
boundary.properties.site_boundary=true
assert.deepEqual(checkCells({features:[boundary]},drone),[])
assert.deepEqual(checkCells({features:[create('parking',[25,45],2)]},drone),[])
// The imported plan uses the opposite camera orientation and contains a hole.
const square=create('zone',[25,45],3)
square.geometry.coordinates.push(reshape(square,.44,0).geometry.coordinates[0])
assert.ok(checkCells({features:[boundary,square]},drone).length>0)
console.log('OK: '+cells.length+' drone cells, 30 pole sectors, WGS84 reprojection, roof occlusion, holes and stage relocation')
