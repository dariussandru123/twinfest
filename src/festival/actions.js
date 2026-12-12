import {minutes,clockText,clash,placed,isEvent,uid,fold,stageIndex} from './lineup'
import {roles} from './access'
import {dayNames} from './ui'
import {setupFields} from './pages'
import {presets} from './scenario-panel'
import {context,propose} from '../gis'
import {gisRequest} from '../gis-service'

// Changes the AI assistant can propose. The model calls tools (see assistant.mjs); every call becomes a list of
// checked changes that the user applies or rejects in the chat. Nothing changes before "Aplică".
export const TEAMS=['Coordonare teren','Echipă acces','Echipă tehnică','Dispecerat']
const grants={change_lineup:'editProgram',edit_map:'teren',update_event:'configurare',change_trains:'configurare',
  update_alerts:'editAlerts',manage_team:'echipa',scenarios:'simulare'}
export const allowedTools=can=>Object.keys(grants).filter(name=>can(grants[name]))

// The parts of the app state that actions may change, taken from the UI context.
export const stateOf=ui=>({sets:ui.shows,event:ui.event,details:ui.config.details,status:ui.status,members:ui.members,
  trains:ui.trains??[],variants:ui.variants??[],scenario:ui.scenario??0,plan:ui.plan})

const dayName=d=>dayNames[d]??'Ziua '+(d+1)
const num=n=>Number(n).toLocaleString('ro-RO')
const hhmm=t=>{const m=minutes(t);return m==null?null:clockText(m)}
const text=(v,max)=>typeof v==='string'&&v.trim()?v.trim().replace(/\s+/g,' ').slice(0,max):null
const where=(set,stages)=>placed(set)?dayName(set.day)+' · '+(stages[set.s]??'Scena '+(set.s+1))+' · '+clockText(set.start)+'–'+clockText(set.end):
  'neprogramat'+(set.day!=null?' ('+dayName(set.day)+')':'')
const list=v=>Array.isArray(v)?v.slice(0,40).filter(o=>o&&typeof o==='object'):[]

function lineup(args,st,env,say){
  const open=minutes(st.event.open)??960,close=minutes(st.event.close)??1740
  for(const op of list(args?.operations)){
    const label=text(op.name,100)||op.id||'?'
    const find=()=>st.sets.find(s=>s.id===op.id)||(op.name?st.sets.find(s=>fold(s.name)===fold(op.name)):undefined)
    if(op.action==='remove'||op.action==='unschedule'){
      const set=find()
      if(!set){say(false,'Nu găsesc „'+label+'” în program.');continue}
      if(op.action==='remove'){st.sets=st.sets.filter(s=>s.id!==set.id);say(true,'Șterge „'+set.name+'” din program ('+where(set,env.stages)+')');continue}
      if(!placed(set)){say(false,'„'+set.name+'” este deja neprogramat.');continue}
      st.sets=st.sets.map(s=>s.id===set.id?{...s,s:null,start:null,end:null}:s)
      say(true,'Mută „'+set.name+'” la Neprogramați (era '+where(set,env.stages)+')');continue
    }
    if(op.action!=='add'&&op.action!=='move'){say(false,'Acțiune necunoscută pentru „'+label+'”.');continue}
    const set=op.action==='move'?find():null
    if(op.action==='move'&&!set){say(false,'Nu găsesc „'+label+'” în program.');continue}
    if(op.action==='add'&&!text(op.name,100)){say(false,'Lipsește numele artistului sau al momentului.');continue}
    const next=set?{...set}:{id:uid(),name:text(op.name,100),day:null,s:null,start:null,end:null,genre:'',score:3,pop:null,source:'ai',
      ...(op.type==='moment'?{kind:'event'}:{})}
    if(text(op.genre,60))next.genre=text(op.genre,60)
    if(Number.isInteger(op.attraction)&&op.attraction>=1&&op.attraction<=5&&(isEvent(next)||!next.pop?.found))next.score=op.attraction
    if(op.day!=null){
      if(!Number.isInteger(op.day)||op.day<1||op.day>dayNames.length){say(false,'Ziua '+op.day+' nu există în festival ('+next.name+').');continue}
      next.day=op.day-1
    }
    if(text(op.stage,60)){
      const s=stageIndex(op.stage,env.stages)
      if(s==null){say(false,'Scena „'+op.stage+'” nu există ('+next.name+').');continue}
      next.s=s
    }
    let a=op.start?minutes(op.start):next.start,b=op.end?minutes(op.end):null
    if(op.start&&a==null||op.end&&b==null){say(false,'Ora pentru „'+next.name+'” nu este în formatul HH:MM.');continue}
    // A new start keeps the set's length unless a new end is given.
    if(b==null)b=op.start&&set&&placed(set)?a+(set.end-set.start):next.end
    if(a!=null&&b!=null&&b<=a&&b<720)b+=1440
    next.start=a;next.end=b
    if(next.s!=null||next.start!=null){
      if(next.day==null||next.s==null||next.start==null||next.end==null){say(false,'Pentru „'+next.name+'” lipsesc ziua, scena sau orele.');continue}
      if(next.end<=next.start){say(false,'La „'+next.name+'” sfârșitul este înaintea începutului.');continue}
      if(next.start<open||next.end>close){say(false,'„'+next.name+'” ar ieși din programul festivalului ('+clockText(open)+'–'+clockText(close)+').');continue}
      const other=clash(st.sets,next)
      if(other){say(false,'„'+next.name+'” s-ar suprapune cu '+other.name+' ('+where(other,env.stages)+').');continue}
    }
    if(set){
      st.sets=st.sets.map(s=>s.id===set.id?next:s)
      say(true,'Mută „'+next.name+'”: '+where(set,env.stages)+' → '+where(next,env.stages))
    }else{
      st.sets=[...st.sets,next]
      if(!isEvent(next))env.enrich.push({id:next.id,name:next.name})
      say(true,'Adaugă '+(isEvent(next)?'momentul':'artistul')+' „'+next.name+'” · '+where(next,env.stages))
    }
  }
}

function event(args,st,env,say){
  const e={...st.event},details={...st.details}
  for(const [k,label,max] of [['name','Numele festivalului',32],['place','Locația',60],['dates','Perioada',60]]){
    const v=text(args?.[k],max)
    if(v&&v!==e[k]){say(true,label+': '+(e[k]||'—')+' → '+v);e[k]=v}
  }
  for(const [k,label] of [['open','Ora deschiderii'],['close','Ora închiderii']]){
    if(args?.[k]==null||args[k]==='')continue
    const v=hhmm(args[k])
    if(!v){say(false,label+': „'+args[k]+'” nu este în formatul HH:MM.');continue}
    if(v!==e[k]){say(true,label+': '+e[k]+' → '+v);e[k]=v}
  }
  if(minutes(e.close)<=minutes(e.open)){say(false,'Închiderea trebuie să urmeze deschiderii. Orele nu au fost schimbate.');e.open=st.event.open;e.close=st.event.close}
  for(const [k,label] of [['total','Participanți estimați'],['day1','Ziua 1 · participanți'],['day2','Ziua 2 · participanți'],['day3','Ziua 3 · participanți']]){
    if(args?.[k]==null)continue
    const n=Number(args[k])
    if(!Number.isSafeInteger(n)||n<1||n>2000000){say(false,label+': '+args[k]+' nu este un număr valid.');continue}
    if(String(n)!==String(e[k]).replace(/\D/g,'')){say(true,label+': '+num(Number(String(e[k]).replace(/\D/g,''))||0)+' → '+num(n));e[k]=String(n)}
  }
  for(const item of list(args?.settings)){
    const field=[...setupFields[4],...setupFields[6]].find(([label])=>fold(label)===fold(item.field))
    const v=text(String(item.value??''),60)
    if(!field||!v){say(false,'Setarea „'+(item.field??'?')+'” nu există sau nu are valoare.');continue}
    const [label,key]=field,before=details[key]??key
    if(v!==before){say(true,label+': '+before+' → '+v);details[key]=v}
  }
  st.event=e;st.details=details
}

function alerts(args,st,env,say){
  for(const change of list(args?.changes)){
    const alert=env.issues.find(a=>String(a.id)===String(change.id))
    if(!alert){say(false,'Alerta '+change.id+' nu este activă.');continue}
    const current=st.status[alert.id]
    const team=change.team==null||change.team===''?null:TEAMS.find(t=>fold(t)===fold(change.team))
    if(change.team&&!team){say(false,'Echipa „'+change.team+'” nu există. Echipe: '+TEAMS.join(', ')+'.');continue}
    const state=change.state==null?null:['Nouă','În lucru','Rezolvată'].find(s=>fold(s)===fold(change.state))
    if(change.state&&!state){say(false,'Starea „'+change.state+'” nu există.');continue}
    const status={...st.status}
    if(state==='Nouă'){delete status[alert.id]}
    else status[alert.id]={state:state||current?.state||'În lucru',team:team||current?.team||alert.team}
    st.status=status
    say(true,'Alerta „'+alert.title+'” ('+alert.site+') · '+(status[alert.id]?status[alert.id].state+' · '+status[alert.id].team:'redeschisă'))
  }
}

function trains(args,st,env,say){
  const delay=v=>v==null?null:Number.isInteger(v)&&v>=1&&v<=15?v:NaN
  for(const op of list(args?.operations)){
    const train=st.trains.find(t=>t.id===op.id)
    if(op.action==='remove'){
      if(!train){say(false,'Trenul '+(op.id||'?')+' nu există.');continue}
      st.trains=st.trains.filter(t=>t.id!==train.id);say(true,'Șterge trenul '+train.name+' ('+dayName(train.day)+', '+train.time+')');continue
    }
    const time=op.time==null||op.time===''?null:hhmm(op.time),before=delay(op.before),after=delay(op.after)
    if(op.time&&!time){say(false,'Ora trenului „'+op.time+'” nu este în formatul HH:MM.');continue}
    if(Number.isNaN(before)||Number.isNaN(after)){say(false,'Închiderea barierei se dă în minute întregi, între 1 și 15.');continue}
    if(op.action==='edit'){
      if(!train){say(false,'Trenul '+(op.id||'?')+' nu există.');continue}
      const next={...train,...(time?{time}:{}),...(before?{before}:{}),...(after?{after}:{}),...(text(op.name,60)?{name:text(op.name,60)}:{})}
      st.trains=st.trains.map(t=>t.id===train.id?next:t)
      say(true,'Trenul '+train.name+' ('+dayName(train.day)+'): '+train.time+' → '+next.time+' · barieră închisă '+next.before+' min înainte, '+next.after+' min după')
    }else if(op.action==='add'){
      const day=Number.isInteger(op.day)?op.day-1:-1
      if(day<0||day>2||!time||!text(op.name,60)){say(false,'Pentru un tren nou sunt necesare ziua (1–3), numele și ora.');continue}
      const next={id:'train-ai-'+uid(),day,name:text(op.name,60),time,before:before||2,after:after||1}
      st.trains=[...st.trains,next]
      say(true,'Adaugă trenul '+next.name+' · '+dayName(day)+' · '+time)
    }else say(false,'Acțiune necunoscută pentru trenuri.')
  }
}

function team(args,st,env,say){
  for(const op of list(args?.operations)){
    const member=st.members.find(m=>m.id===op.id)
    const name=text(op.name,54),role=op.role&&Object.hasOwn(roles,op.role)?op.role:null
    if(op.role&&!role){say(false,'Rolul „'+op.role+'” nu există.');continue}
    if(name&&st.members.some(m=>m.id!==op.id&&fold(m.name)===fold(name))){say(false,'Există deja un profil cu numele '+name+'.');continue}
    if(op.action==='add'){
      if(!name||!role){say(false,'Pentru un membru nou sunt necesare numele și rolul.');continue}
      st.members=[...st.members,{id:uid(),name,role}];say(true,'Adaugă în echipă: '+name+' · '+roles[role].name);continue
    }
    if(!member){say(false,'Membrul '+(op.id||op.name||'?')+' nu există.');continue}
    if(member.id===env.user.id){say(false,'Propriul profil nu se poate modifica din asistent.');continue}
    if(op.action==='remove'||op.action==='edit'&&role&&role!=='admin'&&member.role==='admin'){
      const next=op.action==='remove'?st.members.filter(m=>m.id!==member.id):st.members.map(m=>m.id===member.id?{...m,role}:m)
      if(!next.some(m=>m.role==='admin')){say(false,'Echipa trebuie să păstreze cel puțin un administrator.');continue}
    }
    if(op.action==='remove'){st.members=st.members.filter(m=>m.id!==member.id);say(true,'Scoate din echipă: '+member.name);continue}
    if(op.action!=='edit'){say(false,'Acțiune necunoscută pentru echipă.');continue}
    const next={...member,...(name?{name}:{}),...(role?{role}:{})}
    st.members=st.members.map(m=>m.id===member.id?next:m)
    say(true,'Profil: '+member.name+' · '+roles[member.role].name+' → '+next.name+' · '+roles[next.role].name)
  }
}

function scenarios(args,st,env,say){
  const options=[...presets,...st.variants],source=options[args?.index]
  if(!source){say(false,'Scenariul '+args?.index+' nu există.');return}
  if(args.action==='add'){
    const name=text(args.name,60)
    if(!name){say(false,'Scenariul nou are nevoie de un nume.');return}
    st.variants=[...st.variants,{...source,name}];st.scenario=options.length
    say(true,'Scenariu nou „'+name+'”, pornind de la '+source.name)
  }else{st.scenario=args.index;say(true,'Selectează scenariul „'+source.name+'” pentru comparație')}
}

function map(args,st,env,say,index){
  const result=env.maps.get(index)
  if(!result){say(false,'Modificarea hărții nu a fost pregătită.');return}
  if(result.error){say(false,'Hartă: '+result.error);return}
  if(st.plan!==result.base){say(false,'Harta s-a schimbat după propunere. Cere din nou modificarea.');return}
  st.plan=result.next
  for(const change of result.changes)say(true,'Hartă: '+change)
}

const handlers={change_lineup:lineup,update_event:event,update_alerts:alerts,change_trains:trains,manage_team:team,scenarios,edit_map:map}
const slices={change_lineup:['sets'],update_event:['event','details'],update_alerts:['status'],change_trains:['trains'],manage_team:['members'],
  scenarios:['variants','scenario'],edit_map:['plan']}

// Applies the calls to a copy of the state. Returns the new state, one line per change ({ok,text}) and the
// slices that changed. Nothing here touches the page; the chat commits the result when the user applies it.
export function runActions(actions,base,{stages,can,user,issues,maps=new Map()}){
  const st={...base},items=[],touched=new Set(),env={stages,user,issues,maps,enrich:[]}
  // Event settings first, so new festival hours apply to the sets in the same request.
  const order=actions.map((action,index)=>({action,index})).sort((a,b)=>(b.action.name==='update_event')-(a.action.name==='update_event'))
  order.forEach(({action,index})=>{
    const handler=handlers[action.name]
    if(!handler){items.push({ok:false,text:'Acțiune necunoscută: '+action.name});return}
    if(!can(grants[action.name])){items.push({ok:false,text:'Rolul tău nu permite această modificare ('+action.name+').'});return}
    const say=(ok,text)=>{items.push({ok,text});if(ok)slices[action.name].forEach(k=>touched.add(k))}
    handler(action.args??{},st,env,say,index)
  })
  return {state:st,items,touched:[...touched],enrich:env.enrich}
}

// Where to look at the result: the page of the first applied action, in the order the model gave them.
// For the event settings, the Configurare section that changed (0 event, 1 participants, 4 access, 6 limits).
const pages={change_lineup:'program',edit_map:'teren',update_event:'configurare',change_trains:'configurare',update_alerts:'alerte',manage_team:'echipa',scenarios:'simulare'}
export function destination(actions,result,before){
  const touched=new Set(result.touched),first=actions.find(a=>slices[a.name]?.some(k=>touched.has(k)))
  if(!first)return null
  const after=result.state,moved=keys=>keys.some(k=>before.event[k]!==after.event[k])
  const section=keys=>keys.some(([,k])=>before.details[k]!==after.details[k])
  const step=first.name==='change_trains'?4:first.name!=='update_event'?null:moved(['name','place','dates','open','close'])?0:
    moved(['total','day1','day2','day3'])?1:section(setupFields[4])?4:section(setupFields[6])?6:0
  return {page:pages[first.name],step}
}

// Map edits go through the GIS assistant (its own model call, perimeter checks and proposal), one after another.
export async function prepareMaps(actions,plan,{model,signal}={}){
  const maps=new Map()
  let current=plan
  for(const [index,action] of actions.entries()){
    if(action.name!=='edit_map')continue
    const instruction=text(action.args?.instruction,600)
    if(!instruction){maps.set(index,{error:'instrucțiunea lipsește.'});continue}
    try{
      const request=context(current,null,instruction)
      const reply=await gisRequest({method:'POST',headers:{'Content-Type':'application/json'},signal,
        body:JSON.stringify({...request,...(model?{model}:{})})})
      const result=propose(current,reply,new Set(request.catalog.map(row=>row[0])),request)
      maps.set(index,{base:current,next:result.next,changes:result.changes})
      current=result.next
    }catch(e){
      if(signal?.aborted)throw e
      maps.set(index,{error:e.message})
    }
  }
  return maps
}

// A line for the conversation history, so the model knows what it proposed and what happened to it.
export const summary=(items,status)=>'[Modificări propuse: '+items.map(i=>(i.ok?'':'respins: ')+i.text.replace(/\.$/,'')).join('; ')+'. Stare: '+
  ({pending:'așteaptă confirmarea',applied:'aplicate',undone:'aplicate, apoi anulate',dismissed:'respinse de utilizator'}[status]||status)+']'
