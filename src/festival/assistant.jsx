import {Message as MessageSquare} from '../signs'
import React,{useEffect,useRef,useState} from 'react'
import {Send,Square,Loader2,RotateCcw,ChevronDown,Check,CheckCircle2,AlertTriangle,Sparkles} from 'lucide-react'
import {useUI,Button,IconButton,colors,dayNames,now,liveDay} from './ui'
import {roles,saveMembers} from './access'
import {saveTrains} from './trains.js'
import {crowds,attendance,placed,planningScore,isEvent,clockText,minutes} from './lineup'
import {capacities,clock,historyFor} from './monitoring'
import {anchors} from './plan'
import {center,kind,names,title} from '../geo'
import {setupFields,setupSections} from './pages'
import {presets} from './scenario-panel'
import {weatherLevel,weatherPresets} from './conditions'
import {TEAMS,allowedTools,stateOf,runActions,prepareMaps,summary,destination} from './actions'

// What the general AI assistant knows: a JSON snapshot of the app, rebuilt for every question so the answer
// follows the live clock, the latest lineup edits and alert states. Keys are Romanian, like the answers.
const zoneRoles=['public în fața scenei','public în fața scenei','public în fața scenei','zonă de așteptare la bar','poartă de acces','alee pietonală']
const landmarkKinds=['stage','venue','exit','medical','toilet','bar','food','service','parking','camping','bus_stop','zone']
const dayName=d=>dayNames[d]??'Ziua '+(d+1)
const eastUnit=lat=>111320*Math.cos(lat*Math.PI/180)
function offset(f,[x,y]){
  const [lon,lat]=center(f),e=Math.round((lon-x)*eastUnit(y)/10)*10,n=Math.round((lat-y)*111320/10)*10
  return Math.abs(e)+' m '+(e<0?'V':'E')+', '+Math.abs(n)+' m '+(n<0?'S':'N')
}
// Summarize the edited hourly forecast on the same overnight clock as the simulation.
function weather(hours,event){
  if(!Array.isArray(hours)||!hours.length)return {}
  const open=minutes(event.open)??960,end=minutes(event.close)??1740
  const close=end<=open?end+1440:end
  const slots=hours.filter(h=>h.minute<close&&h.minute+60>open)
  if(!slots.length)return {}
  const spells=[]
  for(const h of slots){
    const kind=weatherLevel(h),last=spells.at(-1)
    if(kind==='clear'||kind==='cloudy')continue
    const until=Math.min(close,h.minute+60)
    if(last?.kind===kind&&last.end===h.minute)last.end=until
    else spells.push({start:Math.max(open,h.minute),end:until,kind})
  }
  const describe=s=>weatherPresets[s.kind]+' '+clockText(s.start)+'–'+clockText(s.end)
  return {maxGradeC:Math.max(...slots.map(h=>h.temp)),
    caniculă:spells.some(s=>s.kind==='heat'||s.kind==='extreme')||undefined,
    intervaleCaldura:spells.filter(s=>s.kind==='heat'||s.kind==='extreme').map(describe),
    precipitatii:spells.filter(s=>s.kind==='rain'||s.kind==='storm').map(describe)}
}
const percent=(n,cap)=>n==null||!cap?null:Math.round(100*n/cap)
const trend=(monitor,minutes)=>{
  const row=historyFor(monitor,minutes)
  return row.length&&row[0].total!=null&&row.at(-1).total!=null?row.at(-1).total-row[0].total:null
}
function source(set){
  if(isEvent(set))return 'atracție setată manual (moment special)'
  const p=set.pop
  if(!p)return 'atracție setată manual, date necăutate'
  if(!p.found)return 'artist negăsit pe Deezer/Last.fm, atracție manuală'
  return ['Deezer',p.lastfm&&'Last.fm'].filter(Boolean).join(' + ')+(p.approx?' (potrivire aproximativă)':'')
}
export function assistantContext(ui){
  const {user,sections,page,event,plan,stages,shows:sets,monitor,issues,status,members,variants=[],saved=[],scenario=0,config,trains=[],forecasts=[]}=ui
  const people=attendance(event,dayNames.length),crowd=crowds(sets,people)
  const minute=now+Math.floor(monitor.at/60)
  const row=set=>{
    const c=crowd.get(set.id),out={id:set.id,nume:set.name,tip:isEvent(set)?'moment special':'artist'}
    if(set.genre)out.gen=set.genre
    out.popularitate=planningScore(set)
    out.sursaPopularitate=source(set)
    if(set.pop?.deezer?.fans!=null)out.faniDeezer=set.pop.deezer.fans
    if(set.pop?.lastfm?.listeners!=null)out.ascultatoriLastfm=set.pop.lastfm.listeners
    if(!placed(set)){out.zi=set.day!=null?dayName(set.day):'fără zi';return out}
    const cap=capacities[set.s]
    Object.assign(out,{zi:dayName(set.day),scena:stages[set.s]??'Scena '+(set.s+1),ora:clockText(set.start)+'–'+clockText(set.end),
      publicEstimat:c?.count??null,capacitateScena:cap??null,ocupareEstimataPct:percent(c?.count,cap)})
    if(c?.headliner)out.headlinerulZilei=true
    return out
  }
  const placedSets=sets.filter(placed).sort((a,b)=>a.day-b.day||a.start-b.start||a.s-b.s)
  const overCapacity=placedSets.filter(s=>(crowd.get(s.id)?.count??0)>capacities[s.s]).map(s=>s.name+' · '+dayName(s.day)+' · '+(stages[s.s]??'')+' · '+percent(crowd.get(s.id).count,capacities[s.s])+'%')
  const closeEndings=placedSets.flatMap(a=>placedSets.filter(b=>b.day===a.day&&b.s>a.s&&Math.abs(a.end-b.end)<=15)
    .map(b=>dayName(a.day)+': '+a.name+' ('+stages[a.s]+', '+clockText(a.end)+') și '+b.name+' ('+stages[b.s]+', '+clockText(b.end)+')'))
  const origin=anchors(plan)[0]??plan.features.find(f=>kind(f)==='stage')??plan.features[0]
  const home=center(origin)
  const counts={}
  for(const f of plan.features){const k=names[kind(f)]||kind(f);counts[k]=(counts[k]||0)+1}
  const landmarks=plan.features.filter(f=>landmarkKinds.includes(kind(f))).slice(0,160).map(f=>{
    const p=f.properties,out={tip:names[kind(f)]||kind(f),nume:title(f),pozitie:offset(f,home)}
    if(p.width_m)out.latimeM=p.width_m
    if(p.area_m2)out.suprafataM2=Math.round(p.area_m2)
    if(p.width_note)out.notaLatime=p.width_note
    return out
  })
  const setup=step=>Object.fromEntries(setupFields[step].map(([label,key])=>[label,config.details[key]??key]))
  const zone=i=>monitor.zones.find(z=>z.index===i)
  const options=[...presets,...variants]
  return {
    utilizator:{nume:user.name,rol:roles[user.role].name,descriereRol:roles[user.role].description,paginaCurenta:page,
      pages:sections.map(([id,text])=>({id,titlu:text})),
      poateModifica:allowedTools(ui.can).length?allowedTools(ui.can):'nimic, doar consultă datele'},
    eveniment:{nume:event.name,loc:event.place,perioada:event.dates,deschidere:event.open,inchidere:event.close,
      nota:'Seturile trebuie să înceapă după deschidere și să se termine înainte de închidere; orele de după miezul nopții aparțin aceleiași nopți.',
      participantiUniciTotal:event.total,participantiPeZi:dayNames.map((d,i)=>({zi:d,participanti:people[i]}))},
    configurare:{[setupSections[4]]:setup(4),[setupSections[6]]:setup(6)},
    teren:{nume:plan.name,elemente:plan.features.length,peTip:counts,
      notaPozitii:'Pozițiile reperelor sunt aproximative, în metri față de centrul '+title(origin)+' (E/V, N/S).',repere:landmarks},
    program:{
      nota:'Publicul estimat vine din modelul de popularitate: headlinerul zilei atrage 90% din participanții zilei, ceilalți proporțional cu rădăcina pătrată a raportului de public; la suprapuneri, cel mai popular își păstrează publicul. Estimare, nu măsurătoare.',
      zile:dayNames.map((d,i)=>({zi:i+1,nume:d})),
      scene:stages.map((name,i)=>({nume:name,capacitate:capacities[i]??null})),
      seturi:placedSets.map(row),
      neprogramati:sets.filter(s=>!placed(s)).map(row),
      verificari:{pesteCapacitate:overCapacity,finaluriApropiate:closeEndings}},
    acum:{nota:'Ceasul demonstrativ rulează în '+dayName(liveDay)+'.',ora:clock(monitor.at),zi:dayName(liveDay),
      peScene:stages.map((name,i)=>{
        const set=sets.find(s=>s.day===liveDay&&s.s===i&&placed(s)&&s.start<=minute&&s.end>minute)
        const z=zone(i),next=sets.filter(s=>s.day===liveDay&&s.s===i&&placed(s)&&s.start>minute).sort((a,b)=>a.start-b.start)[0]
        return {scena:name,acum:set?set.name+' ('+clockText(set.start)+'–'+clockText(set.end)+')':'pauză',
          publicAsteptatDinProgram:set?crowd.get(set.id)?.count??null:null,publicCititCamere:z?.n??null,
          urmeaza:next?next.name+' la '+clockText(next.start):null}
      })},
    monitorizare:{sursa:'Camere fixe și drone simulate în demo; numărătorile nu provin din imagini reale.',ora:clock(monitor.at),
      publicTotalZoneAcoperite:monitor.total,zoneAcoperite:monitor.covered.length+' din '+monitor.zones.length,
      surseOnline:monitor.online+' din '+monitor.sources.length,
      evolutie:{'5 min':trend(monitor,5),'15 min':trend(monitor,15),'60 min':trend(monitor,60)},
      zone:monitor.zones.map(z=>({nume:z.name,rol:zoneRoles[z.index],persoane:z.n,capacitate:z.cap,ocuparePct:z.v,
        surseOnline:z.sources.filter(s=>s.online).length+' din '+z.sources.length,...(z.n==null?{faraSemnal:true}:{})}))},
    echipeAlerte:TEAMS,
    alerte:issues.map(a=>({id:a.id,titlu:a.title,loc:a.site,ora:a.when,nivel:a.level,descriere:a.desc,
      ultimaDetectie:a.lastWhen,detectataAcum:a.quietSince==null,exercitiu:a.exercise,
      revenire:a.recovery?.title,rezolvataAutomatLaMinutul:status[a.id]?.automaticAt,
      stare:status[a.id]?.state||'Nouă',echipa:status[a.id]?.team||a.team})),
    scenarii:{nota:'După ce utilizatorul aplică o propunere de scenariu, comparația se deschide în Harta simulării.',
      variante:options.map((o,i)=>({index:i,nume:o.name,descriere:o.description})),selectat:options[scenario]?.name??null,
      salvate:saved.map(k=>{const [d,i]=String(k).split('-').map(Number);return dayName(d)+': '+(options[i]?.name??'?')})},
    trecereCaleFerata:{nota:'Trenurile trec fără oprire. Bariera se închide cu câteva minute înainte și după fiecare trecere.',
      trenuri:trains.map(t=>({id:t.id,zi:dayName(t.day),tren:t.name,ora:t.time,inchisInainteMin:t.before,inchisDupaMin:t.after}))},
    meteo:forecasts.map((hours,d)=>({zi:dayName(d),...weather(hours,event)})),
    echipa:members.map(m=>({id:m.id,nume:m.name,rol:m.role,rolNume:roles[m.role]?.name,...(m.id===user.id?{tu:true}:{})})),
    roluri:Object.fromEntries(Object.entries(roles).map(([k,r])=>[k,r.name+': '+r.description]))
  }
}

const serverHint='Pornește aplicația cu npm run dev sau Porneste-Festival-Twin.cmd.'
// Sends the conversation and the snapshot, then reads the NDJSON stream from /api/assistant.
export async function askAssistant({messages,context,model,tools=[],signal,onText}){
  if(globalThis.location?.protocol==='file:')throw Error('Asistentul AI necesită serverul local. '+serverHint)
  let res
  try{res=await fetch('/api/assistant',{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({messages,context,tools,...(model?{model}:{})})})}
  catch(e){if(signal?.aborted)throw e;throw Error('Serverul local nu răspunde. '+serverHint)}
  if(!res.ok){
    const body=await res.json().catch(()=>null)
    throw Error(typeof body?.error==='string'?body.error:res.status===404?'Ruta asistentului lipsește. Repornește serverul local.':'Eroare '+res.status+' la serverul local.')
  }
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let buffer='',text='',done=null,actions=[]
  const fail=message=>{const error=Error(message);error.partial=text;throw error}
  for(;;){
    const {value,done:closed}=await reader.read()
    if(closed)break
    buffer+=decoder.decode(value,{stream:true})
    let end
    while((end=buffer.indexOf('\n'))>=0){
      const line=buffer.slice(0,end).trim()
      buffer=buffer.slice(end+1)
      if(!line)continue
      let message
      try{message=JSON.parse(line)}catch{continue}
      if(typeof message.delta==='string'){text+=message.delta;onText(text)}
      if(Array.isArray(message.actions))actions=message.actions
      if(typeof message.error==='string')fail(message.error)
      if(message.done)done=message
    }
  }
  if(!done)fail('Răspunsul s-a întrerupt. Încearcă din nou.')
  return {text,actions,truncated:!!done.truncated,model:done.model,usage:done.usage??null}
}

// A small Markdown subset for the answers: paragraphs, "-" and numbered lists, **bold** and links to app pages
// ([Program artiști](#program)). Any other link keeps only its label, so answers never open outside pages.
function Inline({text}){
  const {go,can}=useUI(),out=[],pattern=/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last=0,m
  while((m=pattern.exec(text))){
    if(m.index>last)out.push(text.slice(last,m.index))
    const page=m[3]?.startsWith('#')?m[3].slice(1):null
    out.push(m[1]!=null?<strong key={m.index}>{m[1]}</strong>:page&&can(page)?<button key={m.index} type="button" className="link" onClick={()=>go(page)}>{m[2]}</button>:m[2])
    last=pattern.lastIndex
  }
  if(last<text.length)out.push(text.slice(last))
  return out
}
function Markdown({text}){
  const blocks=[]
  for(const raw of text.split('\n')){
    const line=raw.trim().replace(/^#{1,6}\s+/,'')
    const item=/^(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line)
    if(!line){blocks.push(null);continue}
    const tag=item?(item[1]?'ol':'ul'):'p',previous=blocks.at(-1)
    if(item&&previous?.tag===tag)previous.items.push(item[2])
    else blocks.push({tag,items:[item?item[2]:line]})
  }
  return blocks.filter(Boolean).map((b,i)=>b.tag==='p'?<p key={i}><Inline text={b.items[0]}/></p>:
    React.createElement(b.tag,{key:i},b.items.map((t,j)=><li key={j}><Inline text={t}/></li>)))
}

const uid=()=>globalThis.crypto?.randomUUID?.()??String(Date.now()+Math.random())
const env=(ui,maps)=>({stages:ui.stages,can:ui.can,user:ui.user,issues:ui.issues,maps})
function Proposal({p,onApply,onDismiss,onUndo}){
  const ok=p.items.filter(i=>i.ok).length
  return <div className="proposal stack sm">
    <strong className="row"><Sparkles size={15}/>Modificări propuse</strong>
    {p.status==='preparing'?<p className="row muted"><Loader2 size={15} className="spin"/>Pregătesc modificarea hărții…</p>:
     <ul>{p.items.map((item,i)=><li key={i} className={item.ok?'':'red'}>{item.ok?<Check size={14}/>:<AlertTriangle size={14}/>}<span>{item.text}</span></li>)}</ul>}
    {p.status==='pending'&&<div className="row wrap"><Button variant="primary" icon={Check} onClick={onApply}>{ok>1?'Aplică '+ok+' modificări':'Aplică'}</Button><Button onClick={onDismiss}>Renunță</Button></div>}
    {p.status==='failed'&&<p className="muted">Nicio modificare nu se poate aplica. Reformulează cererea.</p>}
    {p.status==='applied'&&<p className="row"><CheckCircle2 size={16} color={colors[1]}/>Aplicat.<button className="link" onClick={onUndo}>Anulează</button></p>}
    {p.status==='undone'&&<p className="muted">Modificările au fost anulate.</p>}
    {p.status==='locked'&&<p className="muted">Între timp s-au făcut alte modificări în aceleași date, așa că anularea nu mai este sigură. Modifică manual sau cere asistentului.</p>}
    {p.status==='dismissed'&&<p className="muted">Propunere respinsă.</p>}
  </div>
}
const starters=['Care sunt cele mai importante trei riscuri acum?','Cât public este acum și unde e cel mai aglomerat?','Ce concerte depășesc capacitatea scenei?']
// The model is picked from OpenRouter's catalogue and remembered in this browser. Empty means the server default.
const modelKey='festival-twin:assistant-model'
const readModel=()=>{try{return localStorage.getItem(modelKey)||''}catch{return ''}}
const saveModel=id=>{try{id?localStorage.setItem(modelKey,id):localStorage.removeItem(modelKey)}catch{}}
const shortName=m=>String(m.name||m.id).replace(/^[^:]+:\s*/,'')
const provider=m=>/^[^:]+:/.test(m.name||'')?m.name.split(':')[0]:m.id.split('/')[0]
const usd=n=>n==null?'?':n===0?'0':'$'+n.toLocaleString('ro-RO',{maximumFractionDigits:2})
const prices=m=>m.in===0&&m.out===0?'gratuit':usd(m.in)+' / '+usd(m.out)
const money=n=>n<.01?(n*100).toLocaleString('ro-RO',{maximumFractionDigits:2})+' ¢':n.toLocaleString('ro-RO',{minimumFractionDigits:2,maximumFractionDigits:3})+' $'
// A question sends about 9,000 tokens (instructions, snapshot, recent turns); an answer is a few hundred.
const estimate=m=>m.in==null||m.out==null?null:(9000*m.in+600*m.out)/1e6
const count=n=>Number.isFinite(n)?n.toLocaleString('ro-RO'):'?'
export function Chat({ask:initial}){
  const ui=useUI(),{chat,setChat,event}=ui
  const [q,setQ]=useState(''),[busy,setBusy]=useState(false),[server,setServer]=useState(null)
  const [catalog,setCatalog]=useState(null),[choice,setChoice]=useState(readModel)
  const end=useRef(),abort=useRef(null),asked=useRef(false)
  useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[chat])
  useEffect(()=>{
    if(location.protocol==='file:'){setServer({offline:true});return}
    fetch('/api/assistant',{cache:'no-store'}).then(r=>r.ok?r.json():r.status===404?{outdated:true}:Promise.reject()).then(setServer).catch(()=>setServer({offline:true}))
    fetch('/api/assistant/models',{cache:'no-store'}).then(r=>r.json().then(body=>r.ok?body:Promise.reject(Error(body?.error))))
      .then(setCatalog).catch(e=>setCatalog({error:e?.message||'Lista de modele OpenRouter nu s-a încărcat.'}))
    return ()=>abort.current?.abort()
  },[])
  const list=catalog?.models??[]
  // A remembered model that OpenRouter no longer lists falls back to the server default.
  useEffect(()=>{if(choice&&catalog?.models&&!list.some(m=>m.id===choice)){setChoice('');saveModel('')}},[catalog])
  const model=choice||server?.model||''
  const info=list.find(m=>m.id===model)
  const nameOf=id=>{const m=list.find(m=>m.id===id);return m?shortName(m):String(id||'').replace(/^[^/]+\//,'')}
  const groups=React.useMemo(()=>{
    const byProvider=new Map()
    for(const m of list){const p=provider(m);byProvider.has(p)?byProvider.get(p).push(m):byProvider.set(p,[m])}
    const recommended=(catalog?.recommended??[]).map(id=>list.find(m=>m.id===id)).filter(Boolean)
    return [['Recomandate',recommended],...[...byProvider].sort(([a],[b])=>a.localeCompare(b))].filter(([,items])=>items.length)
  },[catalog])
  function pick(id){const next=id===server?.model?'':id;setChoice(next);saveModel(next)}
  async function send(value,base=chat){
    const text=value.trim()
    if(!text||busy)return
    // Earlier turns that got a full answer, with what was proposed and whether it was applied. The snapshot is rebuilt now.
    const said=m=>[m.content,m.proposal?.items?.length?summary(m.proposal.items,m.proposal.status):''].filter(Boolean).join('\n\n')
    const history=base.flatMap((m,i)=>m.role==='user'&&said(base[i+1]??{})&&!base[i+1].error?[{role:'user',content:m.content},{role:'assistant',content:said(base[i+1]).slice(0,4000)}]:[])
    const messages=[...history.slice(-10),{role:'user',content:text}]
    setChat([...base,{role:'user',content:text},{role:'assistant',id:uid(),content:'',pending:true,model}])
    setQ('');setBusy(true)
    const controller=new AbortController()
    abort.current=controller
    const update=patch=>setChat(list=>[...list.slice(0,-1),{...list.at(-1),...patch}])
    try{
      const answer=await askAssistant({messages,context:assistantContext(ui),model:choice,tools:allowedTools(ui.can),signal:controller.signal,onText:content=>update({content})})
      update({content:answer.text,pending:false,truncated:answer.truncated,model:answer.model||model,usage:answer.usage})
      // Tool calls become a checked proposal. Map edits first go through the GIS assistant.
      if(answer.actions.length){
        const actions=answer.actions,mapping=actions.some(a=>a.name==='edit_map')
        if(mapping)update({proposal:{status:'preparing',items:[]}})
        const maps=mapping?await prepareMaps(actions,ui.plan,{model,signal:controller.signal}):new Map()
        const {items}=runActions(actions,stateOf(ui),env(ui,maps))
        update({proposal:{status:items.some(i=>i.ok)?'pending':'failed',items,actions,maps}})
      }
    }catch(e){
      update(controller.signal.aborted?{pending:false,stopped:true}:{pending:false,error:e.message,content:e.partial||''})
    }finally{
      if(abort.current===controller)abort.current=null
      setBusy(false)
    }
  }
  useEffect(()=>{if(initial&&!asked.current){asked.current=true;send(initial)}},[])
  const patch=(id,next)=>setChat(list=>list.map(m=>m.id===id?{...m,proposal:{...m.proposal,...next}}:m))
  // Writes one changed slice of the app state, the same way the pages do.
  function commit(slice,value){
    if(slice==='sets')ui.setSets(value)
    else if(slice==='event')ui.setEvent(value)
    else if(slice==='details')ui.setConfig(prev=>({...prev,details:value}))
    else if(slice==='status')ui.setStatus(value)
    else if(slice==='members'){saveMembers(value);ui.setMembers(value)}
    else if(slice==='trains'){saveTrains(value);ui.setTrains(value)}
    else if(slice==='variants')ui.setVariants(value)
    else if(slice==='scenario')ui.setScenario(value)
    else if(slice==='plan')ui.applyPlan(value)
  }
  // The checks run again on the current state, so anything changed since the proposal is taken into account.
  function apply(m){
    const before=stateOf(ui),result=runActions(m.proposal.actions,before,env(ui,m.proposal.maps))
    if(!result.touched.length){patch(m.id,{status:'failed',items:result.items});return}
    const undo={},after={}
    for(const k of result.touched){undo[k]=before[k];after[k]=result.state[k];commit(k,result.state[k])}
    if(result.enrich.length)ui.enrich(result.enrich)
    patch(m.id,{status:'applied',items:result.items,undo,after})
    ui.notify('Modificările propuse de asistent au fost aplicate')
    // Show the result: open the page that changed. The conversation stays in the chat, with "Anulează".
    const target=destination(m.proposal.actions,result,before)
    if(!target||!ui.can(target.page))return
    if(target.step!=null)ui.setConfig(prev=>({...prev,step:target.step}))
    if(target.page==='simulare')ui.compare?.()
    else ui.go(target.page)
  }
  function undo(m){
    const now=stateOf(ui),{undo:previous,after}=m.proposal
    if(Object.keys(after).some(k=>now[k]!==after[k])){patch(m.id,{status:'locked'});return}
    for(const [k,v] of Object.entries(previous))commit(k,v)
    patch(m.id,{status:'undone'})
    ui.notify('Modificările au fost anulate')
  }
  const retry=()=>{const question=chat.at(-2);if(question?.role==='user')send(question.content,chat.slice(0,-2))}
  const problem=server?.offline?'Serverul local nu răspunde. '+serverHint:server?.outdated?'Serverul pornit nu are încă ruta asistentului. Oprește-l (Ctrl+C) și pornește-l din nou cu npm run dev.':
    server&&!server.configured?'Adaugă OPENROUTER_API_KEY în fișierul .env din folderul proiectului.':''
  const cost=info&&estimate(info)
  return <><div className="chat-model">
   <div className="row">
    <label className="select model-select" title="Modelul OpenRouter folosit de asistent"><select aria-label="Model AI" value={model} disabled={busy||!server||!!problem} onChange={e=>pick(e.target.value)}>
     {model&&!list.some(m=>m.id===model)&&<option value={model}>{model}</option>}
     {groups.map(([label,items])=><optgroup key={label} label={label}>{items.map(m=><option key={label+m.id} value={m.id}>{shortName(m)} · {prices(m)}</option>)}</optgroup>)}
     {!catalog&&<option disabled value="">Se încarcă modelele OpenRouter…</option>}
    </select><ChevronDown size={15}/></label>
    {chat.length>0&&!busy&&<button className="link row" onClick={()=>setChat([])}><RotateCcw size={14}/>Conversație nouă</button>}
   </div>
   {problem?<p className="red">{problem}</p>:<p className="muted">{info?'Prețuri OpenRouter per 1M tokeni, intrare / ieșire. '+(cost!=null?'≈ '+money(cost)+' pe întrebare'+(info.reasoning?', plus raționamentul modelului':'')+'.':''):
     catalog?.error?catalog.error+' Se folosește '+nameOf(model)+'.':'OpenRouter · '+nameOf(model)}</p>}
  </div>
  <div className="conversation stack">
   {!chat.length&&<><h2>Cu ce te pot ajuta?</h2>
    <p>La fiecare întrebare citesc datele curente pentru {event.name}: programul și publicul estimat, harta, monitorizarea, alertele, scenariile și echipa.</p>
    {allowedTools(ui.can).length>0&&<p>Pot și modifica: muta concerte, schimba harta, setările evenimentului, alertele, trenurile sau echipa, în limita rolului tău. Îți arăt întâi ce schimb, iar tu apeși Aplică.</p>}
    {starters.map(t=><button key={t} className="choice" disabled={!!problem} onClick={()=>send(t)}>{t}</button>)}</>}
   {chat.map((m,i)=>m.role==='user'?<div className="bubble" key={i}>{m.content}</div>:
    <div key={i} className="answer stack sm" aria-live={i===chat.length-1?'polite':undefined}>
     <div className="row muted"><MessageSquare size={16} color={colors[0]}/>Festival Twin{m.model?' · '+nameOf(m.model):''}</div>
     {m.content?<Markdown text={m.content}/>:m.pending&&<p className="row muted"><Loader2 size={15} className="spin"/>Analizez datele festivalului…</p>}
     {m.error&&<p className="red">{m.error}</p>}
     {m.error&&i===chat.length-1&&!busy&&<Button icon={RotateCcw} onClick={retry}>Încearcă din nou</Button>}
     {m.stopped&&<p className="muted">Răspuns oprit.</p>}
     {m.truncated&&<p className="muted">Răspunsul a atins limita de lungime.</p>}
     {m.proposal&&<Proposal p={m.proposal} onApply={()=>apply(m)} onDismiss={()=>patch(m.id,{status:'dismissed'})} onUndo={()=>undo(m)}/>}
     {m.usage&&<p className="muted usage">{count(m.usage.input)} + {count(m.usage.output)} tokeni{m.usage.cost!=null?' · '+money(m.usage.cost):''}</p>}
    </div>)}
   <div ref={end}/></div>
  <form className="chat-input row" onSubmit={e=>{e.preventDefault();send(q)}}>
   <input placeholder="Întreabă despre festival…" aria-label="Mesaj" value={q} maxLength={4000} onChange={e=>setQ(e.target.value)}/>
   {busy?<IconButton type="button" label="Oprește răspunsul" icon={Square} onClick={()=>abort.current?.abort()}/>:<IconButton label="Trimite" icon={Send} disabled={!q.trim()||!!problem}/>}
  </form></>
}
