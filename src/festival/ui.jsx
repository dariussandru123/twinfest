import {Crew as Users,Wave as Activity,Camera as Video} from '../signs'
import React,{createContext,useContext} from 'react'
import {ChevronDown,CheckCircle2,ChevronRight,Sparkles,TrainFront} from 'lucide-react'
import {CLOCK_ORIGIN,clock} from './monitoring'
import {LIVE_DAY} from './live-feed'
import {portraits} from './artist-portraits'

export const UI=createContext(null)
export const useUI=()=>useContext(UI)
export const fmt=n=>Math.round(n).toLocaleString('ro-RO')
export const time=n=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const colors=['var(--audience,#b52d72)','var(--sources,#385cb3)','var(--warning,#a75b09)','var(--coverage,#03736a)','var(--critical,#bb4137)']
// Demo lineup: real artists in an invented booking. Per day and stage, in running order: [name, genre, attraction 1–5].
// The attraction follows their Deezer audience and is used until "Caută datele" brings the measured popularity.
const slots=[
 [[1080,1155],[1170,1260],[1275,1395],[1410,1500],[1515,1620]],
 [[1095,1185],[1200,1290],[1305,1380],[1395,1500],[1515,1620]],
 [[1080,1170],[1185,1305],[1320,1410],[1425,1530],[1545,1620]]]
const booking=[
 [[['Irina Rimes','pop',2],['Smiley','pop',3],['David Guetta','dance',5],['Timmy Trumpet','EDM',4],['Morandi','dance',2]],
  [['Luna Amară','rock',1],['Vița de Vie','rock',2],['Robin and the Backstabbers','indie rock',2],['Coma','rock',1],['Dirty Shirt','folk rock',1]],
  [['Nane','hip-hop',3],['Grasu XXL','hip-hop',3],['Șatra B.E.N.Z.','hip-hop',1],['Boris Brejcha','techno',4],['Golan','electronic',1]]],
 [[['Theo Rose','pop',2],['Delia','pop',3],['Martin Garrix','EDM',5],['INNA','dance',4],['Afrojack','EDM',4]],
  [['Moonlight Breakfast','electro swing',2],['Byron','rock',2],['Subcarpați','folk electronic',2],['Șuie Paparude','electronic',2],['Bucovina','folk metal',1]],
  [['Ian','hip-hop',2],['Killa Fonic','hip-hop',2],['B.U.G. Mafia','hip-hop',2],['ARTBAT','melodic techno',3],['Vintage Culture','house',4]]],
 [[['Alina Eremia','pop',3],["Carla's Dreams",'pop',3],['Alan Walker','electronic',5],['Alexandra Stan','dance',4],['Meduza','house',4]],
  [['Les Elephants Bizarres','indie',2],['Alternosfera','rock',2],['Zdob și Zdub','folk rock',2],['Voltaj','pop rock',3],['Grimus','rock',1]],
  [['Azteca','hip-hop',1],['Puya','hip-hop',2],['Paraziții','hip-hop',3],['Paul Kalkbrenner','techno',4],['Mahmut Orhan','deep house',2]]]]
// Special moments on the main stage, in the changeovers: [day, stage, start, end, name, note, attraction 1–5].
const moments=[[0,0,1060,1080,'Ceremonia de deschidere','ceremonie',3],[0,0,1395,1410,'Foc de artificii','pirotehnie',4],
 [1,0,1395,1410,'Show de drone','600 de drone',4],[2,0,1620,1645,'Ceremonia de închidere','artificii',4]]
export const demoLineup=[...booking.flatMap((stages,day)=>stages.flatMap((acts,s)=>acts.map(([name,genre,score],i)=>[day,s,...slots[s][i],name,genre,score]))),
 ...moments.map(m=>[...m,'event'])]
export const now=CLOCK_ORIGIN,liveDay=LIVE_DAY
export const dayNames=['Vineri, 16 iulie','Sâmbătă, 17 iulie','Duminică, 18 iulie']
export function demoIssues(monitor){
 const result=[],{live,model}=monitor
 if(live?.ended)return result
 if(live?.barrier){
   const {start,end,trains}=live.barrier
   result.push({key:'rail',minute:start,barrierEnd:end,discrete:true,id:'rail-'+start,title:'Barieră coborâtă',site:'Trecere la nivel',when:time(start),zone:7,
    desc:trains.map(t=>t.name+' la '+t.time).join(' · ')+'. Traversarea este blocată până la '+time(end)+'.',
    level:'Critică',color:colors[4],icon:TrainFront,team:'Echipă acces'})
 }
 for(const z of monitor.zones){
   const site=z.name,zone=z.index
   if(z.n===null){
     const t=z.sources[0].t,when=clock(t,true)
     result.push({key:'loss-'+zone,discrete:true,id:'loss-'+zone+'-'+t,title:'Semnal video întrerupt',desc:'Ultimul cadru de la '+z.sources[0].id+' a sosit la '+when+'. Zona a fost exclusă din estimare.',site,when,level:'Tehnică',color:colors[3],icon:Video,team:'Echipă tehnică',zone})
     continue
   }
   const limit=zone===3?80:100
   if(z.v<limit)continue
   const critical=z.v>=100
   // This timestamp describes the reading. The log keeps the first alert time.
   let start=live?.minute??now
   while(model&&start>model.result.open){
     const prev=model.read(start-1).zones.find(r=>r.index===zone)
     if(!prev||prev.v<limit||(prev.v>=100)!==critical)break
     start--
   }
   const title=zone===5?'Densitate ridicată':zone===3?'Aglomerație la servire':'Capacitate atinsă'
   result.push({key:'crowd-'+zone,minute:start,id:'crowd-'+zone+'-'+start,title,site,zone,when:time(start),
    desc:'Aproximativ '+fmt(z.n)+' de persoane. '+(zone===5?'Densitatea locală a atins '+z.v+'% din prag.':'Ocupare estimată de '+z.v+'% din capacitatea de '+fmt(z.cap)+' persoane.'),
    level:critical?'Critică':'Ridicată',color:colors[critical?4:2],icon:critical?Users:Activity,team:'Coordonare teren'})
 }
 return result
}
export function Photo({i,className='',size,style}){
 return <span aria-hidden="true" className={'photo '+className} style={{width:size,height:size,'--x':i%4*100/3+'%','--y':Math.floor(i/4)*100/3+'%',...style}}/>
}
const initials=name=>String(name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()
// Deezer picture when the artist was found, a demo portrait when a set has one, a sparkle for a special moment, otherwise initials.
export function Avatar({set,size=36,className='',portrait=false}){
 const [failed,fail]=React.useState([])
 if(set?.kind==='event')return <span aria-hidden="true" className={'portrait avatar moment '+className} style={{width:size,height:size}}><Sparkles size={Math.round(size*.55)}/></span>
 const picture=[set?.pop?.deezer?.picture,portrait&&portraits.get(set?.name)].find(url=>url&&!failed.includes(url))
 if(picture)return <img className={'portrait avatar '+className} src={picture} onError={()=>fail(list=>[...list,picture])} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" style={{width:size,height:size}}/>
 if(Number.isInteger(set?.photo))return <Photo i={set.photo} size={size} className={'portrait '+className}/>
 return <span aria-hidden="true" className={'portrait avatar initials '+className} style={{width:size,height:size,fontSize:Math.round(size*.36)}}>{initials(set?.name)}</span>
}
export function Button({children,icon:Icon,variant='',className='',...rest}){
 return <button className={'btn '+variant+' '+className} {...rest}>{Icon&&<Icon size={17}/>}{children}</button>
}
export function IconButton({label,icon:Icon,...rest}){
 return <button className="iconbtn" aria-label={label} title={label} {...rest}><Icon size={19}/></button>
}
export function Select({label,options,icon:I,value,onChange,...rest}){
 return <label className="select">{I&&<I size={16}/>}<select value={value} onChange={e=>onChange(e.target.value)} aria-label={label} {...rest}>{options.map((v,i)=><option key={i} value={i}>{v}</option>)}</select><ChevronDown size={15}/></label>
}
export function Tag({children,c=colors[0],dot=false}){
 return <span className="tag" style={{'--tone':c}}>{dot&&<i/>}{children}</span>
}
export function Head({title,sub,children}){
 return <div className="headline"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{children&&<div className="row wrap">{children}</div>}</div>
}
export function Panel({title,sub,action,children,className='',style}){
 return <section className={'panel '+className} style={style}>{(title||action)&&<div className="panel-title"><div><h3>{title}</h3>{sub&&<p>{sub}</p>}</div>{action}</div>}{children}</section>
}
export function Tabs({values,value,onChange}){
 return <div className="tabs">{values.map((name,i)=><button key={i} onClick={()=>onChange(i)} aria-pressed={i===value}>{name}</button>)}</div>
}
export function Bar({val,c=colors[0]}){return <div className="bar"><div style={{width:Math.min(100,val)+'%',background:c}}/></div>}
export function Mark(){return <svg width="33" height="32" viewBox="0 0 36 32" aria-hidden="true" fill="#ffca60"><path d="M1 4H18L15 10H8L7 13H14L11 19H5L1 28ZM20 4H36L33 10H29L20 28H13L22 10H17Z"/></svg>}
export function Wordmark(){
 return <svg className="wordmark" role="img" aria-label="NIBIRU" viewBox="0 0 353 49" fill="currentColor">
  <path d="M1 48V1h12l39 30V1h14v47H54L15 18v30zM79 1h14v47H79zM108 1h49q16 0 16 13 0 7-7 10 9 2 9 11 0 13-16 13h-51V19h14v1h32q5 0 5-4 0-5-5-5h-46zm14 28v9h33q6 0 6-4.5t-6-4.5zM187 1h14v47h-14zM215 1h46q19 0 19 16 0 12-13 15l16 16h-18l-16-15h-20v15h-14V22h45q6 0 6-5.5t-6-5.5h-45zM290 1h14v28q0 8 10 8h14q10 0 10-8V1h14v29q0 18-21 18h-20q-21 0-21-18z" fillRule="evenodd"/>
 </svg>
}
export function Stages({compact=false}){
 const {open,shows:all,stages,monitor}=useUI()
 return <div className="stages">{stages.map((s,i)=>{
 const minute=now+Math.floor(monitor.at/60)
 const sh=all.find(f=>f.day===liveDay&&f.s===i&&f.start!=null&&f.start<=minute&&f.end>minute)
 const observation=monitor.covered.find(z=>z.index===i)
 if(!sh)return <div key={s} className="stage">{s} · Pauză</div>
 return <button className="stage" key={i} onClick={()=>open('artist',sh)}>
 <Avatar set={sh} size={44}/>
 <div className="grow"><div className="between"><strong>{sh.name}</strong><span className="mini row"><Users size={14}/>{observation?'≈ '+fmt(observation.n):'—'}</span></div>
 <div className="between muted"><span>{s}</span><span>{time(sh.start)} – {time(sh.end)}</span></div>
 {!compact&&<Bar c={colors[i]} val={(minute-sh.start)/(sh.end-sh.start)*100}/>}</div>
 </button>
 })}</div>
}
export const alertTime=minute=>time(minute)+(minute>=1440?' +1':'')
export function recoveryNote(item,state){
 const {title,since,due}=item.recovery
 const note=title+' la '+alertTime(since)
 if(state?.automaticAt!=null)return note+' · Rezolvată automat la '+alertTime(state.automaticAt)
 return state?.state==='Rezolvată'?note:note+' · Se închide automat la '+alertTime(due)
}
export function Alerts({data,compact=false}){
 const {open,status}=useUI()
 return <div className="alerts">{data.map(item=>{
 const {id,title,site,when,icon:Icon,color,level}=item
 return <button className="alert" key={id} onClick={()=>open('alert',id)}>
 <span className="symbol" style={{'--tone':color}}><Icon size={19}/></span>
 <div className="grow"><strong>{title}</strong><p>{site} · {when}{item.exercise&&' · Exercițiu'}</p>
  {item.recovery&&<small className="alert-recovery">{recoveryNote(item,status[id])}</small>}
  {item.review&&status[id]?.state!=='Rezolvată'&&<small className="ops-followup">De verificat · Ultima detecție la {item.lastWhen}</small>}
 </div>
 {!compact&&<span className="assignee">{status[id]?.team||item.team}</span>}
 <Tag c={status[id]?.state==='Rezolvată'?colors[1]:color}>{status[id]?.state||level}</Tag><ChevronRight size={17}/>
 </button>
 })}{!data.length&&<div className="empty row"><CheckCircle2 size={20}/>Nu există alerte în această categorie.</div>}</div>
}
