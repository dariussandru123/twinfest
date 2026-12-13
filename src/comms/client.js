// Connection to the local server for accounts, alerts, chat and call signalling.
// One store per tab. The sign-in token lives in sessionStorage, so every tab can be a different person.

// Without a page address (server-side render in the checks) or from a file, the app is the offline demo.
const offline=!globalThis.location||globalThis.location.protocol==='file:'
const empty={phase:offline?'demo':'checking',me:null,conn:null,users:[],online:[],alerts:[],messages:[],call:null,error:'',server:null}
let state=empty
const listeners=new Set()
export const store={
  get:()=>state,
  subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
  set(patch){state={...state,...(typeof patch==='function'?patch(state):patch)};listeners.forEach(fn=>fn())}
}
const handlers=new Set()
// Call signals are handled by the call engine; it registers here.
export const onSignal=fn=>{handlers.add(fn);return ()=>handlers.delete(fn)}

let app='control'
const tokenKey=()=>'festival-twin:session:'+app
function readToken(){try{return sessionStorage.getItem(tokenKey())}catch{return null}}
function writeToken(token){try{token?sessionStorage.setItem(tokenKey(),token):sessionStorage.removeItem(tokenKey())}catch{}}

export async function api(path,{method='GET',body}={}){
  const headers={}
  const token=readToken()
  if(token)headers.Authorization='Bearer '+token
  if(state.conn)headers['X-Conn']=state.conn
  if(body!==undefined)headers['Content-Type']='application/json'
  let response
  try{response=await fetch(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)})}
  catch{throw Error('Serverul local nu răspunde. Pornește-l din nou.')}
  const data=await response.json().catch(()=>({}))
  if(response.status===401&&path!=='/api/auth/login'){signedOut(data.error);throw Error(data.error||'Sesiunea a expirat.')}
  if(!response.ok)throw Error(data.error||'Cererea nu a reușit ('+response.status+').')
  return data
}

let source=null
function signedOut(error=''){
  source?.close();source=null;writeToken(null)
  store.set({...empty,phase:'signedOut',server:state.server,error})
}

// Decides how the page starts: with the local server (real accounts) or as the offline demo.
export async function start(which){
  app=which
  if(!globalThis.location||location.protocol==='file:'){store.set({phase:'demo'});return}
  let server
  try{
    const response=await fetch('/api/auth/status',{signal:AbortSignal.timeout(3000)})
    if(!response.ok)throw Error()
    server=await response.json()
  }catch{store.set({phase:'demo'});return}
  store.set({server})
  if(!readToken()){store.set({phase:'signedOut'});return}
  try{
    const {user}=await api('/api/auth/me')
    store.set({me:user})
    connect()
  }catch{}
}
export async function login(username,password){
  const data=await api('/api/auth/login',{method:'POST',body:{username,password,app}})
  writeToken(data.token)
  store.set({me:data.user,error:''})
  connect()
  return data.user
}
export async function logout(){
  try{await api('/api/auth/logout',{method:'POST',body:{}})}catch{}
  signedOut()
}

function connect(){
  source?.close()
  store.set({phase:'connecting'})
  source=new EventSource('/api/comms/events?token='+encodeURIComponent(readToken()))
  source.onmessage=e=>{
    let event
    try{event=JSON.parse(e.data)}catch{return}
    receive(event)
  }
  source.onerror=()=>{
    store.set({phase:'connecting',conn:null})
    // The browser retries on its own while the stream is open; a closed stream needs a check first,
    // because it can mean the session ended (401) or that the server is down.
    if(source?.readyState===EventSource.CLOSED)retry()
  }
}
function retry(){
  setTimeout(async ()=>{
    if(!state.me)return
    try{await api('/api/auth/me');connect()}
    catch{if(state.me)retry()}
  },2500)
}
function receive(event){
  if(event.type==='hello'){
    store.set({phase:'live',conn:event.conn,me:event.user,users:event.users,online:event.online,alerts:event.alerts,messages:event.messages,error:''})
  }else if(event.type==='presence')store.set({online:event.online})
  else if(event.type==='users'){
    const me=event.users.find(u=>u.id===state.me?.id)
    if(!me)return signedOut('Contul tău a fost șters.')
    store.set({users:event.users,me})
  }else if(event.type==='alert'){
    store.set(s=>({alerts:s.alerts.some(a=>a.id===event.alert.id)?s.alerts.map(a=>a.id===event.alert.id?event.alert:a):[...s.alerts,event.alert]}))
    alertListeners.forEach(fn=>fn(event.alert))
  }else if(event.type==='message'){
    store.set(s=>({messages:[...s.messages,event.message]}))
    messageListeners.forEach(fn=>fn(event.message))
  }else if(event.type==='signal')handlers.forEach(fn=>fn(event))
}
const alertListeners=new Set(),messageListeners=new Set()
export const onAlert=fn=>{alertListeners.add(fn);return ()=>alertListeners.delete(fn)}
export const onMessage=fn=>{messageListeners.add(fn);return ()=>messageListeners.delete(fn)}

export const sendMessage=(to,text)=>api('/api/comms/messages',{method:'POST',body:{to,text}})
export const sendAlert=alert=>api('/api/comms/alerts',{method:'POST',body:alert})
export const updateAlert=(id,state,note)=>api('/api/comms/alerts/'+id,{method:'PATCH',body:{state,note}})
export const signal=(to,type,call,data,toConn)=>api('/api/comms/signal',{method:'POST',body:{to,type,call,data,toConn}})
export const saveAccount=(account,id)=>api(id?'/api/users/'+id:'/api/users',{method:id?'PATCH':'POST',body:account})
export const removeAccount=id=>api('/api/users/'+id,{method:'DELETE'})

// Helpers shared by both apps.
export const MANAGERS=['admin','coordinator','operator']
export const talks=u=>!!u&&(MANAGERS.includes(u.role)||u.role==='field')
export const isManager=u=>!!u&&MANAGERS.includes(u.role)
export const nameOf=(users,id)=>users.find(u=>u.id===id)?.name??'Cont șters'
export const roleLabel={admin:'Administrator',coordinator:'Coordonator teren',operator:'Operator',analyst:'Analist',field:'Personal teren'}
export const ALERT_LEVELS=['Critică','Ridicată','Medie','Informare']
export const ALERT_TEAMS=['Coordonare teren','Echipă acces','Echipă tehnică','Dispecerat']
// Alerts a field employee should act on: theirs, or open ones for their team.
export const mine=(alert,me)=>alert.assignee===me.id||!alert.assignee&&(alert.team===me.team||alert.team==='Toată echipa')
export const thread=(messages,me,peer)=>messages.filter(m=>peer==='all'?m.to==='all':m.to!=='all'&&(m.from===me&&m.to===peer||m.from===peer&&m.to===me))
