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
global.window={innerWidth:1280,maplibregl:require('maplibre-gl')}
const {default:App}=bundle('export {default} from "./src/app.jsx"')
const html=require('react-dom/server').renderToStaticMarkup(require('react').createElement(App))
assert.ok(html.includes('380 / 380')&&html.includes('Configureaz')&&html.includes('NIBIRU'))
console.log('OK: 380 features, create/resize/rotate/move, round trip, validation, initial React render')
