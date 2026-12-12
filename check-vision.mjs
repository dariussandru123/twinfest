import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {visionRoute} from './vision-api.mjs'

// Only loopback requests. Fake service credentials and responses.
const image='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const guide='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvFZAAAAABJRU5ErkJggg=='
const annotated='data:image/jpeg;base64,/9j/4AAQSkZJRgABAAEAAQABAAD/2Q=='
const drone={image,guide,annotated,drone:true,mode:'thermal',cellIds:[2,8,90,160]}
const fixed={image,guide:null,annotated:null,drone:false,mode:'rgb',cellIds:[1]}
const cell={id:8,level:2,confidence:.85}
const result={aligned:true,photographic:true,cells:[cell,{id:160,level:0,confidence:1}]}
const answer=(data=result)=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}]})
let mock=()=>answer()
const calls=[],settings={key:'private-key',model:'private/model'}
const server=createServer((req,res)=>visionRoute(req,res,()=>settings,(url,opts)=>{
  calls.push({url,headers:opts.headers,body:JSON.parse(opts.body)})
  return mock(opts)
}))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const post=(body,from=origin)=>fetch(origin+'/api/vision',{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)})
try{
  assert.equal((await post(drone,'http://other.test')).status,403)
  for(const delta of [{mode:'bad'},{guide:null},{annotated:null},{image:'https://remote.test/photo.jpg'},
    {image:guide.replace('png','jpeg')},{image:'data:image/svg+xml;base64,YQ=='},{cellIds:[]},{cellIds:[1,1]},
    {cellIds:[0]},{cellIds:[161]},{cellIds:['1']},{cellIds:[9.1]},{drone:1}]){
    assert.equal((await post({...drone,...delta})).status,400)
  }
  for(const delta of [{mode:'thermal'},{guide},{annotated},{cellIds:[2]}])assert.equal((await post({...fixed,...delta})).status,400)
  assert.equal((await post({...drone,guide:'X'.repeat(1024*1024+1)})).status,413)
  assert.equal(calls.length,0)
  const first=await post({...drone,count:98356,occupancy:97,model:'other/route'})
  assert.equal(first.status,200)
  assert.deepEqual(await first.json(),result)
  assert.equal(calls.length,1)
  const {url,headers,body}=calls[0]
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(headers.Authorization,'Bearer private-key')
  assert.equal(body.model,settings.model)
  assert.equal(body.response_format.json_schema.strict,true)
  assert.deepEqual(body.response_format.json_schema.schema.properties.cells.items.properties.id.enum,drone.cellIds)
  const content=body.messages[1].content
  assert.deepEqual(content.slice(1).map(c=>c.image_url.url),[image,annotated,guide])
  assert.match(content[0].text,/thermal/)
  assert.match(content[0].text,/added or displaced stage/)
  assert.doesNotMatch(JSON.stringify(body),/98356|occupancy|other\/route/)
  for(const flag of ['aligned','photographic']){
    mock=()=>answer({...result,[flag]:false})
    assert.deepEqual(await (await post(drone)).json(),{...result,[flag]:false,cells:[]})
  }
  const sector={...result,cells:[{...cell,id:1}]}
  mock=()=>answer({...sector,secret:'private-key',cells:[{...sector.cells[0],name:'private/model'}]})
  assert.deepEqual(await (await post(fixed)).json(),sector)
  const foreground=calls.at(-1).body.messages[1].content
  assert.equal(foreground.length,2)
  assert.match(foreground[0].text,/foreground/)
  assert.equal(foreground[1].image_url.url,image)
  mock=()=>answer({...result,cells:[]})
  assert.deepEqual(await (await post({...drone,mode:'rgb'})).json(),{...result,cells:[]})
  assert.match(calls.at(-1).body.messages[1].content[0].text,/Visible RGB/)
  for(const delta of [{aligned:1},{photographic:'yes'},{cells:null},{cells:[cell,cell]},
    ...[{id:1},{id:'8'},{confidence:1.1},{confidence:-.1},{level:'1'},{level:4}].map(item=>({cells:[{...cell,...item}]}))]){
    mock=()=>answer({...result,...delta})
    assert.equal((await post(drone)).status,422)
  }
  for(const status of [400,401,402,403,404,429,500]){
    mock=()=>Response.json({error:'private-key private/model'},{status})
    const before=calls.length
    const response=await post(drone)
    assert.equal(response.status,status===402||status===429?status:502)
    assert.doesNotMatch(await response.text(),/private|model|openrouter/i)
    assert.equal(calls.length,before+1)
  }
  mock=()=>Response.json({choices:[{message:{content:'not JSON'}}]})
  assert.equal((await post(drone)).status,422)
  mock=()=>{throw new DOMException('private-key','TimeoutError')}
  assert.match((await (await post(drone)).json()).error,/expirat/)
  let release,notify
  const started=new Promise(resolve=>{notify=resolve})
  mock=()=>new Promise(resolve=>{release=resolve;notify()})
  const pending=post(drone)
  await started
  try{assert.equal((await post(drone)).status,429)}finally{release(answer())}
  assert.equal((await pending).status,200)
  console.log('OK: simulated image analysis, original pixels, GIS alignment, visible crowd levels and private errors')
}finally{
  server.close()
  server.closeAllConnections()
}
