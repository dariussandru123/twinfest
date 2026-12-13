import React,{useEffect,useRef,useState} from 'react'
import {AlertTriangle,ArrowRight,CalendarDays,Check,ChevronDown,ChevronRight,Clock,CloudSun,Download,FastForward,LineChart,List,Loader2,Pause,Play,Plus,RotateCcw,Users,X} from 'lucide-react'
import {useUI,Avatar,Button,Select,fmt,time,dayNames} from './ui'
import {attendance,toCSV} from './lineup'
import {defaultEvent} from './event-defaults'
import {download} from './program'
import {experiment,rankPrograms} from './parallel'
import {runExperiment} from './parallel-runner'

const startOptions={limit:24,spread:30,varyWeather:true}
const decimal=n=>n.toLocaleString('ro-RO',{maximumFractionDigits:1})
const timeAt=(exp,i)=>Math.min(exp.close,exp.open+5*i)
const dayLabel=minute=>time(minute)+(minute>=1440?', a doua zi':'')
const counts=(n,singular,plural)=>fmt(n)+(n%100>=20||n%100===0?' de ':' ')+(n===1?singular:plural)
const peopleLabel=n=>counts(n,'persoană','persoane')
const visitors=n=>counts(n,'participant','participanți')
const program=row=>row.id?'Varianta '+row.id:'Programul actual'
const baseline=exp=>exp.context.cases.findIndex(c=>!c.climate&&!c.delta)
const audience=c=>fmt(c.planned)+(c.delta?' ('+(c.delta>0?'+':'−')+Math.abs(c.delta)+'%)':' (estimare)')
const atShow=(row,stage,minute)=>row.shows.find(s=>s.s===stage&&minute>=s.start&&minute<s.end)
const minutes=n=>Number.isInteger(n)?counts(n,'minut','minute'):decimal(n)+' minute'
const goals=['Durata aglomerației','Aglomerația la ora de vârf']

function Options({draft,set,people,start,cancel}){
 return <form className="lab-options" onSubmit={e=>{e.preventDefault();start()}}>
  <div className="lab-between"><h2>Ce vrei să testezi?</h2>
   {cancel&&<button type="button" className="lab-close" aria-label="Închide setările" onClick={cancel}><X size={20}/></button>}
  </div>
  <div className="lab-fields">
   <div>Câte programe comparăm?
    <Select label="Număr de programe" options={['12 programe','24 de programe','36 de programe']} value={draft.limit/12-1} onChange={v=>set({...draft,limit:(+v+1)*12})}/>
   </div>
   <div>Câți oameni ar putea veni?
    <Select label="Variația numărului de participanți" options={['Doar estimarea actuală',...[10,20,30].map(n=>'Cu '+n+'% mai puțini sau mai mulți')]} value={draft.spread/10} onChange={v=>set({...draft,spread:+v*10})}/>
   </div>
   <div>Cum va fi vremea?
    <Select label="Condiții meteo" options={['Doar prognoza zilei','Prognoza zilei, caniculă și furtună']} value={+draft.varyWeather} onChange={v=>set({...draft,varyWeather:!!+v})}/>
   </div>
  </div>
  <div className="lab-between">
   <p>Estimarea actuală este de {visitors(people)}. Programul salvat rămâne neschimbat.</p>
   <Button type="submit" className="lab-start" variant="primary" icon={Play}>Start</Button>
  </div>
 </form>
}

function Conditions({exp,which,onChange}){
 const {cases}=exp.context
 const {climate,delta}=cases[which]
 const width=exp.deltas.length
 return <div className="lab-controls">
  {exp.climates.length>1?<Select label="Vreme" icon={CloudSun} value={climate}
   onChange={v=>onChange(+v*width+exp.deltas.indexOf(delta))} options={exp.climates.map(c=>c.name)}/>:<span>Prognoza zilei</span>}
  {width>1?<Select label="Participanți estimați" icon={Users} value={exp.deltas.indexOf(delta)}
   onChange={v=>onChange(climate*width+(+v))} options={cases.slice(0,width).map(audience)}/>:<span>{visitors(exp.people)}</span>}
 </div>
}

// A single, shared scenario keeps every graph directly comparable.
// The shaded strip begins where at least one stage fills up.
export function drawGraph(canvas,exp,trial,ceiling,reference){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const ratio=Math.min(2,globalThis.devicePixelRatio||1)
 canvas.width=w*ratio
 canvas.height=h*ratio
 const ctx=canvas.getContext('2d')
 ctx.scale(ratio,ratio)
 const y=v=>h-3-(h-6)*v/ceiling
 const limit=y(100)
 ctx.fillStyle='#ffae6510'
 ctx.fillRect(0,0,w,limit)
 ctx.strokeStyle='#ffbc7799'
 ctx.setLineDash([3,4])
 ctx.beginPath();ctx.moveTo(0,limit);ctx.lineTo(w,limit);ctx.stroke()
 ctx.setLineDash([])
 ctx.lineJoin='round'
 function line({trace},color,area){
  ctx.beginPath()
  trace.forEach((v,i)=>ctx.lineTo(w*(timeAt(exp,i)-exp.open)/(exp.close-exp.open),y(v)))
  ctx.strokeStyle=color
  ctx.lineWidth=h>100?2.3:1.6
  ctx.stroke()
  if(!area)return
  ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath()
  const gradient=ctx.createLinearGradient(0,0,0,h)
  gradient.addColorStop(0,color+'64');gradient.addColorStop(1,color+'05')
  ctx.fillStyle=gradient
  ctx.fill()
 }
 if(reference)line(reference,'#b3b6ce',false)
 line(trial,'#ffa0d1',true)
}

const Graph=React.memo(function Graph({exp,trial,ceiling,reference}){
 const node=useRef()
 useEffect(()=>{
  const canvas=node.current
  const paint=()=>drawGraph(canvas,exp,trial,ceiling,reference)
  paint()
  const observer=new ResizeObserver(paint)
  observer.observe(canvas)
  return ()=>observer.disconnect()
 },[exp,trial,ceiling,reference])
 return <canvas ref={node} aria-hidden="true"/>
})

function Comparison({exp,trial,base,minute}){
 const ceiling=Math.max(trial.peak.v,base.peak.v,120)+5
 return <div className="lab-comparison">
  <div className="lab-key">
   {trial!==base&&<span style={{'--dot':'#b3b6ce'}}>Programul actual</span>}
   <span style={{'--dot':'#ffa0d1'}}>{trial===base?'Programul actual':'Programul propus'}</span>
   <span style={{'--dot':'#ffbc77'}}>Scenă plină (100%)</span>
  </div>
  <div className="lab-plot">
   <Graph exp={exp} trial={trial} reference={trial===base?null:base} ceiling={ceiling}/>
   {minute!=null&&<i style={{left:100*(minute-exp.open)/(exp.close-exp.open)+'%'}}/>}
  </div>
  <div className="lab-axis">{[0,.25,.5,.75,1].map(f=><span key={f}>{time(Math.round(exp.open+f*(exp.close-exp.open)))}</span>)}</div>
 </div>
}

export function Wall({exp,results,finish,inspect,active=true}){
 const {rows,ceiling}=results
 const last=rows[0].trials[0].trace.length-1
 const [index,seek]=useState(0)
 const [which,pick]=useState(()=>baseline(exp))
 const [playing,play]=useState(()=>!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
 const [rate,speed]=useState(1)
 useEffect(()=>{
  if(!active){play(false);return}
  if(!playing)return
  const timer=setInterval(()=>seek(i=>Math.min(last,i+1)),18000/last/rate)
  return ()=>clearInterval(timer)
 },[last,playing,rate,active])
 useEffect(()=>{if(active&&playing&&index===last){play(false);finish()}},[active,playing,index,last,finish])
 const minute=timeAt(exp,index)
 const pct=100*(minute-exp.open)/(exp.close-exp.open)
 return <section className="lab-wall" hidden={!active}>
  <div className="lab-between lab-wall-head">
   <div><h2>Cât de pline sunt scenele?</h2><p>Fiecare grafic arată scena cea mai aglomerată la ora aleasă.</p></div>
   <Conditions exp={exp} which={which} onChange={v=>{play(false);pick(v)}}/>
  </div>
  <div className="lab-console" style={{'--playhead':pct+'%'}}>
   <div className="lab-player">
    <button className="lab-play" aria-label={playing?'Pauză':index===last?'Reia ziua':'Redă'} onClick={()=>{if(index===last)seek(0);play(!playing)}}>
     {playing?<Pause size={17} fill="currentColor"/>:index===last?<RotateCcw size={19}/>:<Play size={17} fill="currentColor"/>}
    </button>
    <time>{time(minute)}{minute>=1440&&<sup>+1</sup>}</time>
    <button className="lab-speed" aria-label={'Viteză de redare '+rate+'×'} onClick={()=>speed(rate===4 ? .5 : rate*2)}>{decimal(rate)}×</button>
    <div className="lab-track"><span>{time(exp.open)}</span>
     <input type="range" min="0" max={last} value={index} aria-label="Ora simulărilor" aria-valuetext={dayLabel(minute)}
      onChange={e=>{play(false);seek(+e.target.value)}}/>
     <span>{time(exp.close)}</span></div>
    <button className="lab-finish" onClick={finish}>Vezi rezultatele <FastForward size={15}/></button>
   </div>
   <div className="lab-grid">{rows.map(row=>{
    const trial=row.trials[which],stage=trial.busiest[index],value=trial.trace[index]
    const artist=atShow(row,stage,minute)
    const name=stage==null?'Fără public':exp.context.slots[stage]
    return <button key={row.id} className="lab-cell" data-full={value>=100}
     title={[program(row),name,artist?.name,dayLabel(minute),value+'%'].filter(Boolean).join(' · ')}
     onClick={()=>{play(false);inspect(row,which,index)}}>
     <span><b>{row.id?program(row):'Actual'}</b><strong>{value}%</strong></span>
     <div className="lab-scope"><Graph {...{exp,trial,ceiling}}/><i/></div>
     <span><span>{artist?.name??name}</span></span>
    </button>
   })}</div>
   <div className="lab-note"><span>Linia punctată arată când se ocupă toate locurile.</span><span>Alege un grafic pentru a vedea programul.</span></div>
  </div>
 </section>
}

function exportProgram(exp,row,stages){
 const replace=new Map(row.shows.map(s=>[s.id,s]))
 const shows=exp.dayShows.map(s=>replace.get(s.id)??s)
 download('FestivalTwin-ziua-'+(exp.context.day+1)+'-'+(row.id?'varianta-'+row.id:'actual')+'.csv',toCSV(shows,{stages}))
}

function Schedule({row,stages,all=false,preview=false}){
 const before=new Map(row.changes.map(c=>[c.after.id,c.before]))
 const sets=all?row.shows:row.changes.map(c=>c.after)
 const sorted=[...sets].sort((a,b)=>a.start-b.start||a.s-b.s)
 return <div className="lab-schedule" data-all={all}>
  <div className="lab-track-row lab-labels">
   <span>Artist și scenă</span><span>{all?'Început':'Ora actuală'}</span><span/><span>{all?'Sfârșit':'Ora propusă'}</span>
  </div>
  {(preview?sorted.slice(0,7):sorted).map(s=>{
   const initial=before.get(s.id)??s
   return <div key={s.id} className="lab-track-row" data-moved={initial.start!==s.start}>
    <div className="lab-artist"><Avatar set={s} size={38} portrait/>
     <div><strong>{s.name}</strong><small>{stages[s.s]}{all&&initial!==s?' · inițial la '+time(initial.start):''}</small></div>
    </div>
    <time>{time(all?s.start:initial.start)}</time>
    {all?<span>–</span>:<ArrowRight size={16}/>}
    <time>{time(all?s.end:s.start)}</time>
   </div>
  })}
 </div>
}

function TrialInfo({exp,row,base,initial,index}){
 const [which,pick]=useState(initial??baseline(exp))
 const trial=row.trials[which],original=base.trials[which],c=exp.context.cases[which]
 const {peak}=trial
 return <div className="lab-case">
  <Conditions {...{exp,which,onChange:pick}}/>
  <p>{c.period&&c.name+' în intervalul '+c.period+'. '}Estimăm că vor veni {peopleLabel(trial.attendance)} pe parcursul zilei.</p>
  <div className="lab-detail-graph">
   <Comparison exp={exp} trial={trial} base={original} minute={index==null?null:timeAt(exp,index)}/>
   <div>
    {index!=null&&<p>La {dayLabel(timeAt(exp,index))} · {trial.trace[index]}% din locuri</p>}
    <strong>{trial.full?minutes(trial.full):'Nicio scenă plină'}</strong>
    <p>{trial.full?'cu cel puțin o scenă plină. ':''}{row.id>0&&'În programul actual sunt '+original.full+' min.'}</p>
    {peak.n>0&&<><strong>{peak.name} · {dayLabel(peak.minute)}</strong>
     <p>{counts(peak.n,'spectator','spectatori')} pentru {counts(peak.cap,'loc','locuri')} ({peak.v}%).</p></>}
   </div>
  </div>
 </div>
}

export function TrialDetail({exp,results,selection,close,stages}){
 const {row,initial,index,scheduleOnly}=selection
 const dialog=useRef()
 useEffect(()=>{
  const node=dialog.current
  node.showModal()
  return ()=>node.close()
 },[])
 return <dialog ref={dialog} className="lab-dialog" aria-label={program(row)} onCancel={close}
  onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <div>
   <div className="lab-between">
    <h2>{program(row)} · Ziua {exp.context.day+1}</h2>
    <button className="lab-close" aria-label="Închide detaliile" onClick={close}><X size={21}/></button>
   </div>
   {!scheduleOnly&&<TrialInfo {...{exp,row,initial,index}} base={results.base}/>}
   <div className="lab-between"><h3>Programul zilei</h3><Button icon={Download} onClick={()=>exportProgram(exp,row,stages)}>Descarcă CSV</Button></div>
   <Schedule row={row} stages={stages} all/>
   <p>Concertele de după miezul nopții fac parte din aceeași zi de festival.</p>
  </div>
 </dialog>
}

export function Ranking({order,best,exp,inspect,byPeak}){
 const [which,pick]=useState(-1)
 const cases=exp.context.cases
 const options=['Toate simulările',...cases.map(c=>c.name+' · '+visitors(c.planned))]
 const full=row=>which<0?row.avg:row.trials[which].full
 const peak=row=>which<0?row.max:row.trials[which].peak.v
 const ranked=which<0?order:[...order].sort((a,b)=>byPeak?peak(a)-peak(b)||full(a)-full(b):full(a)-full(b)||peak(a)-peak(b))
 return <section className="lab-ranking">
  <div className="lab-between">
   <div><h2>Toate programele</h2><p>Alege un rând pentru a vedea artiștii și orele de începere.</p></div>
   {cases.length>1&&<Select label="Filtrează simulările" icon={CloudSun} options={options} value={which+1} onChange={v=>pick(+v-1)}/>}
  </div>
  <div className="lab-table"><table>
   <thead><tr><th>Program</th><th>Concerte mutate</th>
    <th>{which<0?'Timp mediu':'Timp'} cu scene pline</th><th>Ocupare maximă</th><th/></tr></thead>
   <tbody>{ranked.map(row=><tr key={row.id} data-best={best===row} onClick={()=>inspect(row,which<0?undefined:which)}>
    <th scope="row"><button>{program(row)}{row===best&&<span>Recomandat</span>}</button></th>
    <td>{row.changes.length}</td>
    <td data-sort={!byPeak}>{decimal(full(row))} min</td>
    <td data-sort={byPeak}>{peak(row)}%</td>
    <td><ChevronRight size={16}/></td>
   </tr>)}</tbody>
  </table></div>
  <p>100% înseamnă că toate locurile din fața unei scene sunt ocupate.{which>=0&&' Recomandarea ține cont de toate simulările.'}</p>
 </section>
}

function Duration({base,best}){
 const max=Math.max(base.avg,best.avg,1)
 const diff=base.avg-best.avg
 // Show whole minutes when rounding preserves the difference. The
 // comparison table always keeps the original one-decimal estimates.
 const whole=Math.round(base.avg)-Math.round(best.avg)===Math.round(diff)&&
  (!diff||Math.abs(diff)>=1)&&[base,best].every(r=>!r.avg||r.avg>=1)
 const display=n=>whole?Math.round(n):n
 const title=diff===0?best.avg?'Aceeași durată':'Nicio scenă plină':
  'Cu '+minutes(Math.abs(display(diff)))+(diff>0?' mai puțin':' mai mult')
 return <section className="lab-result lab-duration">
  <h3><Clock size={18}/>Cât timp sunt scenele pline?</h3>
  <h2>{base===best&&best.avg?minutes(display(best.avg)):title}</h2>
  <p>{base.trials.length>1?'Media celor '+base.trials.length+' simulări pentru fiecare program. ':''}Numărăm minutele în care cel puțin o scenă e plină.</p>
  {(base===best?[base]:[base,best]).map(r=><div key={r.id} className="lab-duration-row" data-current={r===base}>
   <div><span>{r===base?'Programul actual':'Programul propus'}</span><b>{decimal(display(r.avg))} min</b></div>
   <div className="lab-meter"><i style={{width:100*r.avg/max+'%'}}/></div>
  </div>)}
 </section>
}

function Busiest({base,best,exp,inspect}){
 const {peak}=best.extreme
 const i=best.trials.indexOf(best.extreme)
 const test=exp.context.cases[i]
 const artist=atShow(best,peak.index,peak.minute)
 const overflow=peak.n-peak.cap
 const change=best.max-base.max
 const Icon=overflow>0?AlertTriangle:Check
 return <section className="lab-result lab-busiest" data-over={overflow>0}>
  <h3><Icon size={18}/>Cel mai aglomerat moment</h3>
  {peak.n>0?<><h2>{peak.name} <span>·</span> {dayLabel(peak.minute)}</h2>
   <div className="lab-context">{[artist?.name,test.name,visitors(test.planned)+(test.delta?' ('+(test.delta>0?'+':'−')+Math.abs(test.delta)+'%)':'')].filter(Boolean).join(' · ')}</div>
   <p>La scenă ar ajunge {peopleLabel(peak.n)}. {overflow>0?
    <>Sunt doar {counts(peak.cap,'loc','locuri')}, deci <b>{peopleLabel(overflow)} nu ar avea loc</b>.</>:
    <>În fața scenei sunt {counts(peak.cap,'loc','locuri')}.</>}</p>
   <div className="lab-peak-compare">
    <span>Ocupare maximă</span>
    {best!==base&&<><span>Actual <strong>{base.max}%</strong></span><ArrowRight size={16}/></>}
    <span>{best===base?'Actual':'Propus'} <b data-change={Math.sign(change)}>{best.max}%</b></span>
   </div>
   <button className="lab-link" onClick={()=>inspect(best,i)}>Vezi evoluția pe ore <ChevronRight size={16}/></button>
  </>:<p>În această simulare nu s-au înregistrat spectatori la scene.</p>}
 </section>
}

export function Findings({exp,results,inspect,stages,byPeak=false}){
 const {base,rows}=results
 const {best}=byPeak?rankPrograms(rows,true):results
 const same=best===base
 const limited=rows.length===1
 const changes=best.changes.length
 return <div className="lab-findings">
  <section className="lab-proposal">
   <div className="lab-between">
    <h2>{same?'Programul actual':'Orele propuse'}</h2>
    {!same&&<span className="lab-variant">{program(best)}</span>}
   </div>
   <p>{limited?'Nu există loc pentru alte variante fără a schimba durata concertelor sau momentele speciale.':
    same?'Niciuna dintre variantele testate nu a dat un rezultat mai bun.':
    counts(changes,'concert ar începe','concerte ar începe')+' la altă oră. Scenele rămân aceleași.'}</p>
   <Schedule row={best} stages={stages} all={same} preview={same}/>
   <div className="lab-actions">
    <Button variant="primary" onClick={()=>inspect(best,undefined,undefined,true)}>Vezi programul complet <ArrowRight size={16}/></Button>
    <Button icon={Download} onClick={()=>exportProgram(exp,best,stages)}>Descarcă CSV</Button>
   </div>
  </section>
  <div className="lab-impact">
   <Duration {...{base,best}}/>
   <Busiest {...{base,best,exp,inspect}}/>
  </div>
  <details className="lab-extra">
   <summary>{exp.context.cases.length>1?'Cum se schimbă aglomerația în funcție de vreme și de public?':'Cum se schimbă aglomerația pe parcursul zilei?'}<ChevronDown size={18}/></summary>
   <TrialInfo key={best.id} row={best} base={base} exp={exp}/>
  </details>
 </div>
}

const screens=[['wall','Vezi simulările',Play],['ranking','Compară programele',List],['results','Rezultate',LineChart]]
function Session({exp,stages,retry,children:setup}){
 const [results,setResults]=useState(null),[count,progress]=useState(0),[failed,fail]=useState(false)
 const [screen,setScreen]=useState('wall'),[selection,select]=useState(null)
 const [byPeak,prioritize]=useState(false)
 const top=useRef()
 const view=setup?'wall':screen
 useEffect(()=>{
  if(exp)return runExperiment(exp,progress,setResults,()=>fail(true))
 },[exp])
 function inspect(row,initial,index,scheduleOnly=false){select({row,initial,index,scheduleOnly})}
 function switchView(next){
  if(top.current.getBoundingClientRect().top<0)top.current.scrollIntoView({block:'start'})
  setScreen(next)
 }
 return <div ref={top} className="lab-session">
  <div className="lab-nav">
   <div role="group" aria-label="Vizualizare">
    {screens.map(([id,text,Icon])=><button key={id} aria-pressed={view===id}
     disabled={id!=='wall'&&(!results||!!setup)} onClick={()=>switchView(id)}>
     <Icon size={16}/>{text}
    </button>)}
   </div>
   {view!=='wall'&&results?.rows.length>1&&<div className="lab-goal"><span>Ce vrei să reduci?</span>
    <Select label="Ce vrei să reduci?" value={Number(byPeak)} options={goals} onChange={v=>prioritize(Boolean(+v))}/>
   </div>}
  </div>
  {setup}
  {!setup&&failed&&<div role="alert">Nu am putut termina simulările. <Button onClick={retry}>Încearcă din nou</Button></div>}
  {!setup&&exp&&!failed&&!results&&<div role="status" className="lab-loading"><Loader2 className="spin"/>Testăm programele · {count} din {exp.programs.length}</div>}
  {results&&<Wall {...{exp,results,inspect}} active={!setup&&view==='wall'} finish={()=>switchView('results')}/>}
  {results&&!setup&&<>
  {view==='ranking'&&<Ranking {...{exp,inspect,byPeak}} {...(byPeak?rankPrograms(results.rows,true):results)}/>}
  {view==='results'&&<Findings {...{exp,results,inspect,stages,byPeak}}/>}
  {selection&&<TrialDetail {...{exp,results,selection,stages}} close={()=>select(null)}/>}
  <details className="lab-extra lab-method">
   <summary>Cum am ales programul?<ChevronDown size={17}/></summary>
   <p>Comparăm fiecare program în aceleași condiții. Pornim de la {visitors(exp.people)}.{exp.deltas.length>1&&' Testăm și ce se întâmplă dacă vin cu '+exp.deltas[2]+'% mai mulți sau mai puțini.'}
    {exp.climates.length>1&&' Pe lângă prognoza zilei, simulăm o perioadă de caniculă ('+exp.climates[1].period+') și o furtună ('+exp.climates[2].period+'). Vremea poate schimba câți oameni vin efectiv.'}</p>
   <p>La fiecare 5 minute estimăm câți oameni vor să ajungă în fața fiecărei scene. Ținem cont de popularitatea artiștilor, orele concertelor, vreme și trecerea trenurilor. Analizăm primele trei scene din plan.</p>
   <p><b>Durata aglomerației.</b> Dacă două scene sunt pline în același timp, numărăm minutele o singură dată. Comparăm media din toate simulările fiecărui program.</p>
   <p><b>Aglomerația la ora de vârf.</b> Pentru fiecare program căutăm cel mai mare procent de ocupare din toate simulările. La 120%, de exemplu, pentru fiecare 100 de locuri sunt 120 de spectatori.</p>
   <p>Rezultatele sunt estimări. Simulările nu schimbă programul salvat.</p>
  </details>
  </>}
 </div>
}

export function ParallelSimulations(){
 const {event,shows,slots,stages,trains,forecasts,simDay,go}=useUI()
 const [draft,setDraft]=useState({...startOptions,day:simDay})
 const [batch,setBatch]=useState(null)
 const [settings,configure]=useState(false)
 const [error,setError]=useState('')
 const setup=!batch||settings
 const exp=batch?.exp
 const total=setup?draft.limit:exp.programs.length
 const cases=setup?(draft.spread?3:1)*(draft.varyWeather?3:1):exp.context.cases.length
 function changeDay(day){
  setDraft({...draft,day})
  setBatch(null)
  configure(false)
  setError('')
 }
 function cancel(){
  setDraft(batch.options)
  configure(false)
  setError('')
 }
 function start(){
  // Snapshot the latest inputs only on Start, including any artist updates
  // received while the settings were open.
  const options={...draft,seed:(batch?.options.seed??0)+1}
  const {day}=options
  const dayShows=shows.filter(s=>s.day===day&&s.start!=null&&s.end!=null&&s.s!=null)
  const next=experiment({...options,event,slots,trains,shows:dayShows,weather:forecasts[day]})
  if(next.error){setError(next.error);return}
  setBatch({options,exp:{...next,dayShows},stages})
  configure(false)
  setError('')
 }
 return <div className="lab">
  <div className="lab-between lab-heading">
   <div><h1>Simulări paralele</h1>
    <p>{setup?'Până la ':''}{counts(total,'program','programe')} · {counts(total*cases,'simulare','simulări')}</p>
   </div>
   <div className="lab-controls">
    <Select icon={CalendarDays} label="Ziua festivalului" options={event.dates===defaultEvent.dates?dayNames:['Ziua 1','Ziua 2','Ziua 3']} value={draft.day}
     onChange={v=>changeDay(+v)}/>
    {!setup&&<Button variant="primary" icon={Plus} onClick={()=>configure(true)}>Simulare nouă</Button>}
   </div>
  </div>
  <Session key={batch?.options.seed??0} exp={exp} stages={batch?.stages} retry={start}>
   {setup&&<>
    <Options draft={draft} set={setDraft} people={attendance(event)[draft.day]} start={start} cancel={batch?cancel:null}/>
    {error&&<div className="lab-empty" role="alert"><p>{error}</p><Button icon={CalendarDays} onClick={()=>go('program')}>Program artiști</Button></div>}
   </>}
  </Session>
 </div>
}
