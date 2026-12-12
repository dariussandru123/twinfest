import assert from 'node:assert/strict'
import {cartoRoute} from './carto.mjs'
import {backgrounds,usesBrowserKey,cartoStyle,connectCarto,clearBrowserKey} from './src/basemap.js'

const host='localhost:5173',origin='http://'+host
const key='carto-test-only/+='
const tiles='https://tiles.basemaps.cartocdn.com'
async function load(url,upstream,{token=key,method='GET',site='same-origin'}={}){
  const res={writeHead(code){this.code=code;return this},end(bytes){this.bytes=bytes}}
  let called=false
  await cartoRoute({url:url.replace(origin,''),method,headers:{host,'sec-fetch-site':site}},res,{
    getKey:async()=>token,
    request:async(address,options)=>{
      called=true
      const u=new URL(address)
      assert.equal(u.protocol,'https:')
      assert.deepEqual(u.searchParams.getAll('key'),[key])
      assert.equal(options.redirect,'manual')
      return upstream(u)
    }
  })
  if(!upstream)assert.equal(called,false)
  assert.ok(!res.bytes?.includes(key))
  assert.ok(!res.bytes?.includes(encodeURIComponent(key)))
  return res
}
const {style}=backgrounds.CARTO
assert.equal(backgrounds.CARTO.tiles,undefined)
assert.ok(style.startsWith('/api/carto/'))
const response=await load(style,url=>{
  assert.equal(url.host,'basemaps.cartocdn.com')
  return Response.json({
    sources:{carto:{type:'vector',url:tiles+'/vector/carto.streets/v2/tiles.json?key='+encodeURIComponent(key)}},
    glyphs:tiles+'/v/20261201/fonts/{fontstack}/{range}.pbf?key=stale',
    sprite:tiles+'/gl/icons?key='+encodeURIComponent(key),
    layers:[]
  })
})
assert.equal(response.code,200)
const doc=JSON.parse(response.bytes)
assert.equal(doc.glyphs,origin+'/api/carto/tiles.basemaps.cartocdn.com/v/20261201/fonts/{fontstack}/{range}.pbf')
const metadata=await load(doc.sources.carto.url,()=>Response.json({
  tiles:[tiles+'/vector/carto.streets/v2/{z}/{x}/{y}.mvt?key=stale&v=1']
}))
assert.equal(metadata.code,200)
const tile=JSON.parse(metadata.bytes).tiles[0]
assert.equal(tile,origin+'/api/carto/tiles.basemaps.cartocdn.com/vector/carto.streets/v2/{z}/{x}/{y}.mvt?v=1')
const expand=value=>value.replace('{z}',15).replace('{x}',18991).replace('{y}',11918)
for(const src of [expand(tile),doc.glyphs.replace('{fontstack}','Open%20Sans').replace('{range}','0-255')]){
  assert.equal((await load(src,()=>new Response(new Uint8Array([1,2,3])))).code,200)
}
const redirect=await load(style,url=>url.pathname.startsWith('/v/')?Response.json({tiles:[]}):
  Response.redirect('https://basemaps.cartocdn.com/v/20261201/gl/dark-matter-gl-style/style.json'))
assert.equal(redirect.code,200)
assert.equal((await load(style,()=>Response.redirect('https://example.test/tiles/map.json'))).code,502)
assert.equal((await load(style,null,{token:''})).code,503)
assert.equal((await load(style,null,{method:'POST'})).code,405)
assert.equal((await load(style,null,{site:'cross-site'})).code,403)
assert.equal((await load(style.replace('cartocdn.com','cartocdn.com.invalid'),null)).code,404)
assert.equal((await load(style,()=>new Response(key,{status:403}))).code,403)
console.log('OK: CARTO vector tiles and fonts use authenticated requests on the local server')

const status=async options=>JSON.parse((await load('/api/carto/status',null,options)).bytes)
assert.deepEqual(await status({token:''}),{configured:false,status:'missing'})
await load(style,()=>new Response(null,{status:401}))
assert.deepEqual(await status(),{configured:true,status:'refused'})
await load(style,()=>{throw Object.assign(new Error('Offline'),{cause:{code:'EACCES'}})})
assert.deepEqual(await status(),{configured:true,status:'network'})
const savedFetch=globalThis.fetch
try{
  assert.equal(usesBrowserKey(),false)
  globalThis.fetch=async()=>new Response(null,{status:403})
  await assert.rejects(connectCarto('rejected'),/refuzat/)
  assert.equal(usesBrowserKey(),false)
  globalThis.fetch=async(url,options)=>{
    const u=new URL(url)
    assert.equal(u.origin,'https://basemaps.cartocdn.com')
    assert.equal(u.searchParams.get('key'),key)
    assert.equal(options.credentials,'omit')
    if(u.pathname.endsWith('.json'))return Response.json({sources:{carto:{type:'vector',tiles:['https://basemaps.cartocdn.com/v/latest/vectortiles/{z}/{x}/{y}.mvt']}},layers:[{}]})
    assert.match(u.pathname,/\.mvt$/)
    return new Response(new Uint8Array([26,2,10,0]))
  }
  await connectCarto(key)
  assert.ok(usesBrowserKey())
  assert.equal(new URL(cartoStyle()).searchParams.get('key'),key)
  clearBrowserKey()
  assert.equal(cartoStyle(),style)
  console.log('OK: masked CARTO status, browser key validation, rejection and reset')
}finally{globalThis.fetch=savedFetch;clearBrowserKey()}
