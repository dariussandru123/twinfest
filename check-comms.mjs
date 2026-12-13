import {strict as assert} from 'node:assert'
import {createServer} from 'node:http'
import {createComms,DEMO_PASSWORD} from './comms.mjs'

// Accounts, alerts, chat and call signalling, on a throwaway in-memory store.
const comms=createComms({file:null})
const server=createServer((req,res)=>comms.route(req,res))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const at='http://127.0.0.1:'+server.address().port
const call=async(path,{token,body,method=body?'POST':'GET',conn,origin=at}={})=>{
  const headers={}
  if(token)headers.Authorization='Bearer '+token
  if(conn)headers['X-Conn']=conn
  if(method!=='GET')headers.Origin=origin
  if(body)headers['Content-Type']='application/json'
  const response=await fetch(at+path,{method,headers,body:body&&JSON.stringify(body)})
  return {status:response.status,...await response.json()}
}
const login=(username,app)=>call('/api/auth/login',{body:{username,password:DEMO_PASSWORD,app}})
// A live stream, as a tab opens it: collects every event.
async function listen(token){
  const controller=new AbortController(),events=[]
  const response=await fetch(at+'/api/comms/events?token='+token,{signal:controller.signal})
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let buffer=''
  ;(async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value)
    for(let i;(i=buffer.indexOf('\n\n'))>=0;){const line=buffer.slice(0,i);buffer=buffer.slice(i+2);if(line.startsWith('data: '))events.push(JSON.parse(line.slice(6)))}}}catch{}})()
  const next=async(test,label)=>{for(let n=0;n<100;n++){const found=events.find(test);if(found){events.splice(events.indexOf(found),1);return found}await new Promise(r=>setTimeout(r,10))}throw Error('Lipsește evenimentul: '+label)}
  const hello=await next(e=>e.type==='hello','hello')
  return {hello,events,next,close:()=>controller.abort()}
}
try{
  assert.equal((await call('/api/auth/status')).online,true)
  assert.equal((await call('/api/auth/login',{body:{username:'andrei',password:'gresit',app:'control'}})).status,401)
  assert.equal((await login('ioana','control')).status,403)
  assert.equal((await login('andrei','field')).status,403)
  assert.equal((await call('/api/comms/alerts',{body:{title:'x',team:'Echipă acces'}})).status,401)
  const andrei=await login('andrei','control'),ioana=await login('ioana','field'),radu=await login('radu','field'),luca=await login('luca','control')
  assert.equal(andrei.user.role,'coordinator')
  assert.equal((await call('/api/auth/me',{token:ioana.token})).user.team,'Echipă acces')
  assert.equal((await call('/api/comms/messages',{token:andrei.token,body:{to:'all',text:'x'},origin:'http://evil.test'})).status,403)

  const control=await listen(andrei.token),field=await listen(ioana.token),field2=await listen(ioana.token),colleague=await listen(radu.token)
  assert.ok(control.hello.users.some(u=>u.id==='vlad'))
  await control.next(e=>e.type==='presence'&&e.online.includes('radu'),'presence')

  // Chat: direct messages reach both people only; the team channel reaches everyone.
  await call('/api/comms/messages',{token:andrei.token,body:{to:'ioana',text:'Poți verifica poarta 2?'}})
  assert.equal((await field.next(e=>e.type==='message','dm')).message.text,'Poți verifica poarta 2?')
  await call('/api/comms/messages',{token:ioana.token,body:{to:'radu',text:'Vino la poarta 2'}})
  await colleague.next(e=>e.type==='message'&&e.message.from==='ioana','field to field')
  await call('/api/comms/messages',{token:radu.token,body:{to:'all',text:'Ploaia a început'}})
  await control.next(e=>e.type==='message'&&e.message.to==='all','channel')
  assert.ok(!control.events.some(e=>e.type==='message'&&e.message.to==='radu'))
  assert.equal((await call('/api/comms/messages',{token:luca.token,body:{to:'all',text:'x'}})).status,403)

  // Alerts: the control room sends to a team; the first colleague to take it owns it.
  assert.equal((await call('/api/comms/alerts',{token:ioana.token,body:{title:'x',team:'Echipă acces'}})).status,403)
  const {alert}=await call('/api/comms/alerts',{token:andrei.token,body:{title:'Coadă la Acces 1',level:'Ridicată',team:'Echipă acces',zone:1,site:'Acces 1'}})
  assert.equal(alert.state,'Trimisă')
  await field.next(e=>e.type==='alert'&&e.alert.id===alert.id,'team alert')
  await colleague.next(e=>e.type==='alert'&&e.alert.id===alert.id,'team alert colleague')
  assert.equal((await call('/api/comms/alerts/'+alert.id,{token:ioana.token,method:'PATCH',body:{state:'În lucru'}})).alert.assignee,'ioana')
  assert.equal((await call('/api/comms/alerts/'+alert.id,{token:radu.token,method:'PATCH',body:{state:'Rezolvată'}})).status,409)
  const done=await call('/api/comms/alerts/'+alert.id,{token:ioana.token,method:'PATCH',body:{state:'Rezolvată'}})
  assert.deepEqual(done.alert.history.map(h=>h.state),['Trimisă','În lucru','Rezolvată'])
  await control.next(e=>e.type==='alert'&&e.alert.state==='Rezolvată','resolved')
  // A simulated alert sent twice keeps one record; a person on another team does not see it.
  const sim=await call('/api/comms/alerts',{token:andrei.token,body:{key:'sim-0',title:'Public peste capacitate',assignee:'radu'}})
  const again=await call('/api/comms/alerts',{token:andrei.token,body:{key:'sim-0',title:'Public peste capacitate',assignee:'vlad'}})
  assert.equal(sim.alert.id,again.alert.id)
  assert.equal(again.alert.team,'Echipă tehnică')
  assert.equal(comms.db.alerts.length,2)
  assert.equal((await call('/api/comms/alerts/'+sim.alert.id,{token:ioana.token,method:'PATCH',body:{state:'În lucru'}})).status,404)
  // The page links a sent simulated alert back to its card by the exact key, so long keys must survive.
  const longKey='sim-exercise:person-surf-060@1797142020031'
  const long=await call('/api/comms/alerts',{token:andrei.token,body:{key:longKey,title:'Posibilă persoană rănită',team:'Echipă tehnică'}})
  assert.equal(long.alert.key,longKey)
  comms.db.alerts.pop()

  // Calls: the invite rings every tab of the person; answering in one stops the others.
  const conn=control.hello.conn
  assert.equal((await call('/api/comms/signal',{token:andrei.token,conn:field.hello.conn,body:{to:'ioana',type:'invite',call:'c1'}})).status,409)
  assert.equal((await call('/api/comms/signal',{token:andrei.token,conn,body:{to:'elena',type:'invite',call:'c1'}})).status,409)
  await call('/api/comms/signal',{token:andrei.token,conn,body:{to:'ioana',type:'invite',call:'c1',data:{video:true}}})
  const ring=await field.next(e=>e.kind==='invite','invite')
  await field2.next(e=>e.kind==='invite','invite second tab')
  assert.deepEqual([ring.from,ring.fromConn,ring.data.video],['andrei',conn,true])
  await call('/api/comms/signal',{token:ioana.token,conn:field.hello.conn,body:{to:'andrei',type:'accept',call:'c1',toConn:conn}})
  assert.equal((await control.next(e=>e.kind==='accept','accept')).fromConn,field.hello.conn)
  await field2.next(e=>e.kind==='claimed','claimed')
  await call('/api/comms/signal',{token:andrei.token,conn,body:{to:'ioana',type:'offer',call:'c1',toConn:field.hello.conn,data:{type:'offer',sdp:'v=0'}}})
  await field.next(e=>e.kind==='offer','offer')
  assert.ok(!field2.events.some(e=>e.kind==='offer'))
  // Only the control room transfers; field staff call each other directly.
  assert.equal((await call('/api/comms/signal',{token:ioana.token,conn:field.hello.conn,body:{to:'andrei',type:'transfer',call:'c1',data:{target:'radu'}}})).status,403)
  assert.equal((await call('/api/comms/signal',{token:andrei.token,conn,body:{to:'ioana',type:'transfer',call:'c1',toConn:field.hello.conn,data:{target:'radu'}}})).status,200)
  assert.equal((await field.next(e=>e.kind==='transfer','transfer')).data.target,'radu')
  await call('/api/comms/signal',{token:ioana.token,conn:field.hello.conn,body:{to:'radu',type:'invite',call:'c2',data:{transferredBy:'andrei'}}})
  assert.equal((await colleague.next(e=>e.kind==='invite','transferred invite')).data.transferredBy,'andrei')
  assert.equal((await call('/api/comms/signal',{token:andrei.token,conn,body:{to:'ioana',type:'hack',call:'c1'}})).status,400)

  // Accounts: only the admin manages them; a new field account can sign in at once.
  const mara=await login('mara','control')
  assert.equal((await call('/api/users',{token:andrei.token,body:{name:'X Y',username:'xy',role:'field',team:'Echipă acces',password:'secret1'}})).status,403)
  assert.equal((await call('/api/users',{token:mara.token,body:{name:'Sorin Pop',username:'sorin',role:'field',password:'secret1'}})).status,400)
  const created=await call('/api/users',{token:mara.token,body:{name:'Sorin Pop',username:'Sorin',role:'field',team:'Echipă tehnică',password:'secret1'}})
  assert.equal(created.user.username,'sorin')
  await control.next(e=>e.type==='users'&&e.users.some(u=>u.username==='sorin'),'users')
  assert.equal((await call('/api/auth/login',{body:{username:'sorin',password:'secret1',app:'field'}})).user.name,'Sorin Pop')
  assert.equal((await call('/api/users/mara',{token:mara.token,method:'PATCH',body:{role:'field',team:'Echipă acces'}})).status,400)
  assert.equal((await call('/api/users/mara',{token:mara.token,method:'DELETE'})).status,400)
  assert.equal((await call('/api/users/'+created.user.id,{token:mara.token,method:'DELETE'})).ok,true)
  assert.equal((await call('/api/auth/logout',{token:andrei.token,body:{}})).ok,true)
  assert.equal((await call('/api/auth/me',{token:andrei.token})).status,401)
  for(const s of [control,field,field2,colleague])s.close()
  console.log('OK: accounts and roles, team and direct chat, field alerts with ownership, call relay across tabs, transfer and admin-only accounts')
}finally{server.closeAllConnections();server.close()}
