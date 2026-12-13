import {randomBytes,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'

// Accounts, shared alerts, chat and call signalling between the control room and the field app.
// Everything stays on this machine: one JSON file next to the app, served only to localhost.
// Each browser tab signs in on its own (token in sessionStorage), so one browser can hold a manager and
// several field employees at once. Calls are WebRTC between tabs; this server only relays the setup messages.

export const ROLES={
  admin:{control:true,manage:true,accounts:true},
  coordinator:{control:true,manage:true},
  operator:{control:true,manage:true},
  analyst:{control:true},
  field:{field:true}
}
export const TEAMS=['Coordonare teren','Echipă acces','Echipă tehnică','Dispecerat']
export const DEMO_PASSWORD='festival'
const SEED=[
  ['mara','Mara Ionescu','admin','Dispecerat'],
  ['andrei','Andrei Pavel','coordinator','Coordonare teren'],
  ['daria','Daria Petre','operator','Dispecerat'],
  ['luca','Luca Mureșan','analyst',null],
  ['ioana','Ioana Radu','field','Echipă acces'],
  ['radu','Radu Matei','field','Echipă acces'],
  ['vlad','Vlad Stan','field','Echipă tehnică'],
  ['elena','Elena Dobre','field','Coordonare teren']
]
const LEVELS=['Critică','Ridicată','Medie','Informare']
const STATES=['Trimisă','În lucru','Rezolvată']
const SIGNALS=['invite','accept','reject','busy','hangup','offer','answer','ice','transfer','media']
const SESSION_HOURS=12
const LIMIT={body:96*1024,text:2000,messages:2000,alerts:500}

const clean=(v,max)=>typeof v==='string'&&v.trim()?v.trim().replace(/\s+/g,' ').slice(0,max):null
const hash=(password,salt)=>scryptSync(password,salt,32).toString('hex')
const canManage=user=>!!ROLES[user?.role]?.manage
const canTalk=user=>user&&(canManage(user)||user.role==='field')
export const publicUser=({id,username,name,role,team})=>({id,username,name,role,team})

export function createComms({file=new URL('./comms-data/comms.json',import.meta.url),now=Date.now}={}){
  let db
  try{db=JSON.parse(readFileSync(file,'utf8'))}catch{db=null}
  if(!db||!Array.isArray(db.users)){
    db={users:SEED.map(([id,name,role,team])=>account({id,username:id,name,role,team,password:DEMO_PASSWORD})),alerts:[],messages:[],sessions:{}}
  }
  db.alerts??=[];db.messages??=[];db.sessions??={}
  let pending=null
  function save(){
    if(!file)return
    clearTimeout(pending)
    pending=setTimeout(()=>{
      try{
        const path=file instanceof URL?file:new URL('file://'+file)
        mkdirSync(new URL('.',path),{recursive:true})
        writeFileSync(new URL(path.href+'.tmp'),JSON.stringify(db))
        renameSync(new URL(path.href+'.tmp'),path)
      }catch(error){console.log('Comunicare: datele nu s-au salvat ('+error.message+')')}
    },150)
  }
  save()
  function account({id=randomUUID(),username,name,role,team,password}){
    const salt=randomBytes(16).toString('hex')
    return {id,username:username.toLowerCase(),name,role,team:team||null,salt,hash:hash(password,salt)}
  }

  // Live connections: one per tab. A user is online while at least one tab listens.
  const streams=new Map()
  const online=()=>[...new Set([...streams.values()].map(s=>s.user))]
  function push(target,event){
    const line='data: '+JSON.stringify(event)+'\n\n'
    for(const s of streams.values())if(target(s))s.res.write(line)
  }
  const presence=()=>push(()=>true,{type:'presence',online:online()})
  const user=id=>db.users.find(u=>u.id===id)
  // Field staff get every update for their team, so an alert a colleague took leaves their list too.
  const visible=(alert,u)=>!!ROLES[u.role]?.control||alert.assignee===u.id||!!alert.team&&(alert.team===u.team||alert.team==='Toată echipa')
  const sees=(message,u)=>canTalk(u)&&(message.to==='all'||message.to===u.id||message.from===u.id)
  const alertEvent=alert=>push(s=>visible(alert,user(s.user)||{}),{type:'alert',alert})

  function sessionOf(req,url){
    const token=(req.headers.authorization||'').replace(/^Bearer /,'')||url.searchParams.get('token')
    const session=token&&db.sessions[token]
    if(!session||session.expires<now()){if(session){delete db.sessions[token];save()}return null}
    const u=user(session.user)
    return u?{token,user:u}:null
  }
  function login({username,password,app}){
    const u=db.users.find(x=>x.username===String(username||'').trim().toLowerCase())
    const ok=u&&typeof password==='string'&&timingSafeEqual(Buffer.from(hash(password,u.salt),'hex'),Buffer.from(u.hash,'hex'))
    if(!ok)return {error:'Utilizator sau parolă greșită.',status:401}
    if(app==='field'&&u.role!=='field')return {error:'Acest cont este pentru camera de control. Deschide aplicația principală.',status:403}
    if(app==='control'&&!ROLES[u.role]?.control)return {error:'Acest cont este pentru personalul din teren. Deschide aplicația de teren.',status:403}
    for(const [t,s] of Object.entries(db.sessions))if(s.expires<now())delete db.sessions[t]
    const token=randomBytes(24).toString('base64url')
    db.sessions[token]={user:u.id,expires:now()+SESSION_HOURS*3600e3}
    save()
    return {token,user:publicUser(u)}
  }

  function saveUser(actor,input,id){
    if(!ROLES[actor.role]?.accounts)return {error:'Doar administratorul gestionează conturile.',status:403}
    const existing=id&&user(id)
    if(id&&!existing)return {error:'Contul nu există.',status:404}
    const name=clean(input.name,54)??existing?.name
    const role=Object.hasOwn(ROLES,input.role)?input.role:existing?.role
    const username=(clean(input.username,32)??existing?.username??'').toLowerCase()
    const team=input.team===null?null:TEAMS.includes(input.team)?input.team:existing?.team??null
    if(!name||!role)return {error:'Completează numele și rolul.',status:400}
    if(!/^[a-z0-9._-]{2,32}$/.test(username))return {error:'Utilizatorul are 2–32 de caractere: litere mici, cifre, punct sau cratimă.',status:400}
    if(db.users.some(u=>u.id!==id&&u.username===username))return {error:'Utilizatorul '+username+' există deja.',status:409}
    if(role==='field'&&!team)return {error:'Alege echipa pentru personalul din teren.',status:400}
    if(existing&&existing.id===actor.id&&role!==existing.role)return {error:'Nu îți poți schimba propriul rol.',status:400}
    const password=typeof input.password==='string'&&input.password?input.password:null
    if(password&&password.length<6)return {error:'Parola are cel puțin 6 caractere.',status:400}
    if(!existing&&!password)return {error:'Alege o parolă pentru contul nou.',status:400}
    if(existing?.role==='admin'&&role!=='admin'&&db.users.filter(u=>u.role==='admin').length<2)
      return {error:'Festivalul are nevoie de cel puțin un administrator.',status:400}
    let next
    if(existing){
      next=Object.assign(existing,{name,role,username,team})
      if(password){const salt=randomBytes(16).toString('hex');Object.assign(next,{salt,hash:hash(password,salt)})}
    }else db.users.push(next=account({name,role,username,team,password}))
    save();push(()=>true,{type:'users',users:db.users.map(publicUser)})
    return {user:publicUser(next)}
  }
  function removeUser(actor,id){
    if(!ROLES[actor.role]?.accounts)return {error:'Doar administratorul gestionează conturile.',status:403}
    const u=user(id)
    if(!u)return {error:'Contul nu există.',status:404}
    if(u.id===actor.id)return {error:'Nu îți poți șterge propriul cont.',status:400}
    if(u.role==='admin'&&db.users.filter(x=>x.role==='admin').length<2)return {error:'Festivalul are nevoie de cel puțin un administrator.',status:400}
    db.users=db.users.filter(x=>x.id!==id)
    for(const [t,s] of Object.entries(db.sessions))if(s.user===id)delete db.sessions[t]
    for(const [c,s] of streams)if(s.user===id){s.res.end();streams.delete(c)}
    save();push(()=>true,{type:'users',users:db.users.map(publicUser)});presence()
    return {ok:true}
  }

  function createAlert(actor,input){
    if(!canManage(actor))return {error:'Rolul tău nu poate trimite alerte.',status:403}
    // Keys of simulated alerts look like 'sim-exercise:person-surf-060@1797142020031'; the page matches them exactly.
    const key=clean(input.key,120)
    const existing=key&&db.alerts.find(a=>a.key===key)
    const title=clean(input.title,120)??existing?.title
    if(!title)return {error:'Alerta are nevoie de un titlu.',status:400}
    const assignee=input.assignee&&user(input.assignee)?.role==='field'?input.assignee:null
    if(input.assignee&&!assignee)return {error:'Persoana aleasă nu face parte din personalul din teren.',status:400}
    const team=assignee?user(assignee).team:(TEAMS.includes(input.team)||input.team==='Toată echipa'?input.team:null)
    if(!assignee&&!team)return {error:'Alege o persoană sau o echipă.',status:400}
    const at=now()
    const alert=existing??{id:randomUUID(),from:actor.id,createdAt:at,history:[]}
    // Re-sending an alert (same key) updates it; a new alert is its own key.
    alert.key??=key??alert.id
    Object.assign(alert,{
      title,desc:clean(input.desc,LIMIT.text)??existing?.desc??'',
      level:LEVELS.includes(input.level)?input.level:existing?.level??'Medie',
      site:clean(input.site,80)??existing?.site??'',zone:Number.isInteger(input.zone)?input.zone:existing?.zone??-1,
      assignee,team,state:'Trimisă',from:actor.id,updatedAt:at
    })
    alert.history.push({at,by:actor.id,state:'Trimisă',assignee,team})
    if(!existing){db.alerts.push(alert);if(db.alerts.length>LIMIT.alerts)db.alerts.shift()}
    save();alertEvent(alert)
    return {alert}
  }
  function updateAlert(actor,id,input){
    const alert=db.alerts.find(a=>a.id===id)
    if(!alert||!visible(alert,actor))return {error:'Alerta nu există.',status:404}
    if(!STATES.includes(input.state))return {error:'Stare necunoscută.',status:400}
    if(actor.role==='field'){
      if(input.state==='Trimisă')return {error:'Doar camera de control poate retrimite o alertă.',status:403}
      if(!alert.assignee)alert.assignee=actor.id
      else if(alert.assignee!==actor.id)return {error:'Alerta a fost preluată de un coleg.',status:409}
    }else if(!canManage(actor))return {error:'Rolul tău nu poate modifica alertele.',status:403}
    const note=clean(input.note,300)
    Object.assign(alert,{state:input.state,updatedAt:now()})
    alert.history.push({at:alert.updatedAt,by:actor.id,state:input.state,...(note?{note}:{})})
    save();alertEvent(alert)
    return {alert}
  }
  function sendMessage(actor,input){
    if(!canTalk(actor))return {error:'Rolul tău nu are acces la mesaje.',status:403}
    const text=clean(input.text,LIMIT.text)
    const to=input.to==='all'?'all':canTalk(user(input.to))&&input.to!==actor.id?input.to:null
    if(!text||!to)return {error:'Mesaj gol sau destinatar necunoscut.',status:400}
    const message={id:randomUUID(),from:actor.id,to,text,at:now()}
    db.messages.push(message)
    if(db.messages.length>LIMIT.messages)db.messages.shift()
    save();push(s=>sees(message,user(s.user)||{}),{type:'message',message})
    return {message}
  }
  // Call setup is relayed to the other person's tabs; the media flows directly between the browsers.
  function signal(actor,conn,input){
    const stream=streams.get(conn)
    if(!stream||stream.user!==actor.id)return {error:'Conexiunea live lipsește. Reîncarcă pagina.',status:409}
    const target=user(input.to)
    if(!canTalk(actor)||!canTalk(target)||target.id===actor.id)return {error:'Apel nepermis.',status:403}
    if(!SIGNALS.includes(input.type)||!clean(input.call,64))return {error:'Semnal necunoscut.',status:400}
    if(input.type==='transfer'&&!canManage(actor))return {error:'Doar camera de control transferă apeluri.',status:403}
    if(input.type==='transfer'&&!canTalk(user(input.data?.target)))return {error:'Persoana către care transferi nu există.',status:400}
    if(input.type==='invite'&&!online().includes(target.id))return {error:target.name+' nu este conectat acum.',status:409}
    const event={type:'signal',kind:input.type,call:input.call,from:actor.id,fromConn:conn,data:input.data??null}
    push(s=>s.user===target.id&&(!input.toConn||s.id===input.toConn),event)
    // Once one tab answers, the other tabs of the same person stop ringing.
    if(['accept','reject','busy'].includes(input.type))push(s=>s.user===actor.id&&s.id!==conn,{type:'signal',kind:'claimed',call:input.call,from:target.id})
    return {ok:true}
  }

  function listen(req,res,session){
    const id=randomUUID()
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','Connection':'keep-alive','X-Content-Type-Options':'nosniff'})
    streams.set(id,{id,user:session.user.id,res})
    const u=session.user
    res.write('data: '+JSON.stringify({type:'hello',conn:id,user:publicUser(u),users:db.users.map(publicUser),online:online(),
      alerts:db.alerts.filter(a=>visible(a,u)),messages:canTalk(u)?db.messages.filter(m=>sees(m,u)):[]})+'\n\n')
    presence()
    const beat=setInterval(()=>res.write(': ping\n\n'),20000)
    req.on('close',()=>{clearInterval(beat);streams.delete(id);presence()})
  }

  async function route(req,res){
    const url=new URL(req.url,'http://'+req.headers.host)
    const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}).end(JSON.stringify(data))
    const done=result=>result.error?reply(result.status,{error:result.error}):reply(200,result)
    const path=url.pathname
    if(path==='/api/auth/status'&&req.method==='GET')return reply(200,{online:true,demoPassword:DEMO_PASSWORD,
      accounts:db.users.map(({username,name,role,team})=>({username,name,role,team}))})
    let input={}
    if(req.method!=='GET'){
      // Same-origin pages only; a body must be JSON (DELETE has none).
      if(req.headers.origin!=='http://'+req.headers.host||req.method!=='DELETE'&&!req.headers['content-type']?.startsWith('application/json'))return reply(403,{error:'Cerere nepermisă.'})
      const chunks=[];let bytes=0
      for await(const part of req){bytes+=part.length;if(bytes>LIMIT.body)return reply(413,{error:'Cerere prea mare.'});chunks.push(part)}
      try{input=JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{return reply(400,{error:'Cerere invalidă.'})}
      if(!input||typeof input!=='object'||Array.isArray(input))return reply(400,{error:'Cerere invalidă.'})
    }
    if(path==='/api/auth/login'&&req.method==='POST')return done(login(input))
    const session=sessionOf(req,url)
    if(!session)return reply(401,{error:'Sesiunea a expirat. Conectează-te din nou.'})
    const actor=session.user
    if(path==='/api/auth/me'&&req.method==='GET')return reply(200,{user:publicUser(actor)})
    if(path==='/api/auth/logout'&&req.method==='POST'){delete db.sessions[session.token];save();return reply(200,{ok:true})}
    if(path==='/api/comms/events'&&req.method==='GET')return listen(req,res,session)
    if(path==='/api/users'&&req.method==='POST')return done(saveUser(actor,input))
    const member=path.match(/^\/api\/users\/([\w-]{1,64})$/)
    if(member&&req.method==='PATCH')return done(saveUser(actor,input,member[1]))
    if(member&&req.method==='DELETE')return done(removeUser(actor,member[1]))
    if(path==='/api/comms/alerts'&&req.method==='POST')return done(createAlert(actor,input))
    const alert=path.match(/^\/api\/comms\/alerts\/([\w-]{1,64})$/)
    if(alert&&req.method==='PATCH')return done(updateAlert(actor,alert[1],input))
    if(path==='/api/comms/messages'&&req.method==='POST')return done(sendMessage(actor,input))
    if(path==='/api/comms/signal'&&req.method==='POST')return done(signal(actor,req.headers['x-conn'],input))
    return reply(404,{error:'Rută necunoscută.'})
  }
  return {route,db,streams}
}

let shared
export const commsRoute=(req,res)=>(shared??=createComms()).route(req,res)
export const isCommsPath=path=>path.startsWith('/api/auth/')||path.startsWith('/api/comms/')||path==='/api/users'||path.startsWith('/api/users/')
