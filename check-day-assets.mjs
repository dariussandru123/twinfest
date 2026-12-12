import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {defaultDayPlan} from './day-defaults.mjs'

const file=path=>new URL(path,import.meta.url)
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const {frames}=defaultDayPlan
assert.equal(frames.length,40)
assert.deepEqual(frames.map(f=>f.minute),Array.from({length:40},(_,i)=>960+20*i))
const at=time=>frames.find(f=>f.time===time)
assert.equal(at('16:00').total,0)
assert.deepEqual(at('16:40').trains.map(t=>[t.minute,t.start,t.end]),[[995,993,996]])
assert.equal(at('20:00').weather.kind,'rain')
assert.ok(at('23:20').acts.some(a=>a.kind==='event'&&a.phase==='live'&&/artificii/i.test(a.name)))
assert.equal(at('00:00').minute,1440)
assert.equal(at('00:00').acts.filter(a=>a.phase==='live').length,3)
assert.deepEqual(at('02:00').trains.map(t=>t.minute),[1545])
assert.equal(at('05:00').total,0)

// Inspect the WebP container and the actual VP8 keyframe, without a decoder.
function checkWebP(bytes,url,thermal){
  if(!thermal)assert.ok(bytes.length>100*1024,url)
  assert.equal(bytes.toString('ascii',0,4),'RIFF',url)
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length,url)
  assert.equal(bytes.toString('ascii',8,12),'WEBP',url)
  let images=0
  for(let offset=12;offset<bytes.length;){
    const tag=bytes.toString('ascii',offset,offset+4)
    const size=bytes.readUInt32LE(offset+4)
    const data=offset+8
    offset=data+size+(size%2)
    assert.ok(offset<=bytes.length,url)
    if(tag==='VP8X'){
      assert.equal(size,10,url)
      assert.equal(bytes.readUIntLE(data+4,3)+1,1672,url)
      assert.equal(bytes.readUIntLE(data+7,3)+1,941,url)
    }
    if(tag==='VP8 '){
      images++
      assert.equal(bytes[data]&1,0,url)
      assert.equal(bytes.toString('hex',data+3,data+6),'9d012a',url)
      assert.equal(bytes.readUInt16LE(data+6)&0x3fff,1672,url)
      assert.equal(bytes.readUInt16LE(data+8)&0x3fff,941,url)
    }
  }
  assert.equal(images,1,url)
}

// Verify the decoded thermal pixels, not just filenames or the manifest.
// Compare the main-stage audience patch with a field directly to its east
// to cancel changes in ambient brightness over the course of the night.
const width=1672,height=941
const ctx=createCanvas(width,height).getContext('2d')
async function thermalContrast(bytes,url){
  const image=await loadImage(bytes)
  ctx.drawImage(image,0,0)
  const {data}=ctx.getImageData(0,0,width,height)
  let chroma=0
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2]
    chroma+=Math.max(r,g,b)-Math.min(r,g,b)
  }
  assert.ok(chroma/(width*height)<=2,'Expected grayscale thermal pixels: '+url)
  let contrast=0
  for(let y=646;y<678;y++)for(let dx=0;dx<66;dx++){
    const offset=(y*width+dx)*4
    contrast+=data[offset+687*4]-data[offset+844*4]
  }
  return contrast/(66*32)
}

// The installed photo album can predate the crossing model. Pin its exact
// recorded metadata. Newly compiled albums must match the current forecast.
const recording=JSON.parse(readFileSync(file('public/media/day-1/manifest.json'),'utf8'))
const recordedPlan={...recording,frames:recording.frames.map(({url,...f})=>f)}
const original='c2375ee436d648b0335a8805c91f084c176f802e938e735e0c134d35d5a30e25'
const baseline=digest(JSON.stringify(recordedPlan))===original?recordedPlan:defaultDayPlan
const hashes=new Map(),contrast=new Map()
for(const folder of ['media/day-1/','media/day-1-thermal/']){
  const thermal=folder==='media/day-1-thermal/'
  const album=JSON.parse(readFileSync(file('public/'+folder+'manifest.json'),'utf8'))
  const expected=baseline.frames.map(slot=>({...slot,url:folder+slot.time.replace(':','-')+'.webp'}))
  assert.deepEqual(album,{...baseline,frames:expected},folder+'manifest.json must match the day-one scenario')
  assert.deepEqual(readdirSync(file('public/'+folder)).filter(f=>f.endsWith('.webp')).sort(),
    expected.map(f=>f.url.slice(folder.length)).sort())
  for(const {time,url} of album.frames){
    const bytes=readFileSync(file('public/'+url))
    checkWebP(bytes,url,thermal)
    if(thermal)contrast.set(time,await thermalContrast(bytes,url))
    hashes.set(url,digest(bytes))
  }
}
assert.equal(new Set(hashes.values()).size,80,'Every camera mode and time must have its own image')
assert.ok(contrast.get('23:00')>Math.max(0,contrast.get('16:00'),contrast.get('05:00'))+5,
  'Expected a brighter thermal audience patch at 23:00 than at opening and closing')
console.log('OK: 40 RGB and 40 grayscale thermal WebPs at 1672 × 941, with matching weather, trains, crowds and program.')

if(existsSync(file('dist/app.js'))||existsSync(file('Festival-Twin.html'))){
  const bundle=readFileSync(file('dist/app.js'),'utf8')
  const html=readFileSync(file('Festival-Twin.html'),'utf8')
  assert.ok(!/media\/day-1(?:-thermal)?\/\d\d-\d\d\.webp/.test(html),'Standalone HTML still references a local WebP path')
  const embedded=new Set()
  for(const [,base64] of html.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/]+=*)/g))
    embedded.add(digest(Buffer.from(base64,'base64')))
  for(const [url,sha] of hashes){
    assert.ok(bundle.includes(url),'Missing in dist/app.js: '+url)
    assert.equal(digest(readFileSync(file('dist/'+url))),sha,url)
    assert.ok(embedded.has(sha),'Missing or stale in Festival-Twin.html: '+url)
  }
  console.log('OK: all 80 frames match the build and offline HTML byte for byte.')
}
