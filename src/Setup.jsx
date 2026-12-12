import React,{useEffect,useRef,useState} from 'react'
import {UploadCloud,FileCheck2,ArrowUp,ArrowRight,Sparkles,MapPin,Check,X,Undo2,Redo2,RotateCcw,Download,ChevronRight,Map as MapIcon,AlertCircle} from 'lucide-react'
import {formats,readPlan} from './imports'
import {initial,restore,key,kind,id,title,bounds,isArea} from './geo'
import {context,propose} from './gis'
import {mount,camera,layout,update,setBase} from './map'
import {localPlan} from './plan'
import {Icon,color} from './layers'
import {gisRequest} from './gis-service'
import './setup.css'

const demoCSV='data:text/csv;charset=utf-8,'+encodeURIComponent('name,kind,lat,lon,height_m\nScena Nord,stage,43.965,28.643,8\nBar 1,bar,43.9646,28.643,3\nAcces Sud,exit,43.9641,28.643,0\n')
const modelName=model=>model.replace(/^openai\/gpt-(\d+\.\d+)-astra$/,'GPT-$1 Astra')

function frameChanges(map,features){
  if(!features.length)return
  const box=bounds(features)
  const padding=Math.min(110,map.getContainer().offsetWidth*.17,map.getContainer().offsetHeight*.18)
  const dest=map.cameraForBounds(box,{padding,maxZoom:18})
  if(dest)map.easeTo({...dest,pitch:0,bearing:0,duration:450})
}
function compare(map,proposal,original){
  if(map.local)return
  for(const [name,features,tint] of [['old',proposal?.old,'#ff838a'],['new',proposal?.after,'#57ffd0']]){
    const source='change-'+name
    const data={type:'FeatureCollection',features:features||[]}
    if(!map.getSource(source)){
      map.addSource(source,{type:'geojson',data})
      map.addLayer({id:source,type:'line',source,paint:{'line-width':3.5,'line-color':tint,
        ...(name==='old'?{'line-dasharray':[2,1]}:{})}})
    }else map.getSource(source).setData(data)
    map.setLayoutProperty(source,'visibility',original?'none':'visible')
  }
}
function Preview({plan,proposal,original,selected,select,source}){
  const parent=useRef(),map=useRef(),cb=useRef(),[ready,readySet]=useState(false)
  const [pins,setPins]=useState([]),[flat,setFlat]=useState(false),[missing,setMissing]=useState(false)
  const shown=proposal&&!original?proposal.next:plan
  const features=shown.features
  const pick=uid=>{if(!proposal)select(uid||null)}
  const refresh=m=>setPins(layout(m,features,selected))
  const home=(m=map.current,instant=false)=>{
    if(!m)return
    if(proposal)return frameChanges(m,[...proposal.old,...proposal.after])
    camera(m,features,!flat,source!=='NIBIRU'&&shown.name!=='NIBIRU',instant)
  }
  cb.current={choose:pick,move:refresh,hover:uid=>parent.current.style.setProperty('--pointer',uid&&!proposal?'pointer':'grab'),
    pitch:is3d=>setFlat(!is3d),tile:ok=>setMissing(!ok),ready:m=>{home(m,true);readySet(true)}}
  useEffect(()=>{
    try{map.current=mount(parent.current,cb)}
    catch{parent.current.replaceChildren();map.current=localPlan(parent.current,cb)}
    return ()=>map.current?.remove()
  },[])
  useEffect(()=>{if(ready)setBase(map.current,'Străzi')},[ready])
  useEffect(()=>{
    if(!ready)return
    const m=map.current
    const active=features.find(f=>id(f)===selected)
    update(m,features,proposal&&!isArea(active)?null:active,!flat)
    compare(m,proposal,original)
    refresh(m)
  },[ready,features,selected,proposal,original,flat])
  useEffect(()=>{if(ready)home()},[plan.features,proposal,ready])
  function tilt(value){
    setFlat(value)
    map.current.easeTo({pitch:value?0:46,bearing:value?0:14,duration:400})
  }
  return <section className="setup-map">
    <div className="map" ref={parent}/>
    <div className="markers">{!proposal&&pins.map(({f,x,y,full,overview})=>overview?
      <button key="overview" className="event-pin" style={{left:x,top:y}} onClick={()=>camera(map.current,features,true)}>{shown.name}</button>:
      <button className={'pin '+kind(f)+(selected===id(f)?' selected':'')+(full?'':' compact')} style={{left:x,top:y,'--tint':color(kind(f))}} key={id(f)} title={title(f)} onClick={()=>pick(id(f))}>
        <Icon k={kind(f)} size={15}/>{full&&<span>{title(f)}</span>}
      </button>)}</div>
    <div className="float setup-preview"><MapIcon size={16}/>{proposal?(original?'Înainte':'Propunere AI'):'Previzualizare'}</div>
    <div className="float modes">{[true,false].map(t=><button key={String(t)} disabled={!ready} className={flat===t?'active':''} onClick={()=>tilt(t)}>{t?'2D':'3D'}</button>)}</div>
    <div className="tools">
      <button className="float" disabled={!ready} title="Centrează" aria-label="Centrează" onClick={()=>home()}><MapPin/></button>
      <div className="float zoom"><button aria-label="Apropie" onClick={()=>map.current.zoomIn()}>+</button><button aria-label="Depărtează" onClick={()=>map.current.zoomOut()}>−</button></div>
    </div>
    {proposal&&!original&&!map.current?.local&&<div className="float comparison"><span>Inițial</span><span>Propus</span></div>}
    {missing&&<div className="map-warning">Fundal indisponibil · Plan local</div>}
  </section>
}

export default function Setup({open,starting,brand,activePage=true}){
  const [plan,setPlan]=useState(starting||restore),[source,setSource]=useState(plan!==initial?'Plan salvat':'NIBIRU')
  const [selected,select]=useState(null),[prompt,setPrompt]=useState(''),[pending,setPending]=useState(false)
  const [proposal,setProposal]=useState(null),[original,showOriginal]=useState(false)
  const [error,setError]=useState(''),[status,statusSet]=useState(''),[drag,dragSet]=useState(false)
  const [connection,connect]=useState(''),[busy,loading]=useState(false),[model,setModel]=useState('')
  const past=useRef([]),future=useRef([]),file=useRef(),field=useRef(),controller=useRef(),bottom=useRef(),saved=useRef(plan)
  const locked=pending||busy||!!proposal
  const active=plan.features.find(f=>id(f)===selected)
  const stages=plan.features.filter(f=>kind(f)==='stage')
  const example=active?'elementul selectat':stages[0]?title(stages[0]):title(plan.features[0])
  const restricted=isArea(active)
  const samples=restricted?['Adaugă 4 baruri pe un rând în zona selectată','Adaugă 12 baruri în stânga jos, pe 3 rânduri a câte 4']:
    ['Mută '+example+' 20 m spre nord','Adaugă un bar la 40 m est de '+example]
  useEffect(()=>{if(activePage)document.title='Teren GIS · Festival Twin'},[activePage])
  useEffect(()=>{
    if(!activePage)return
    const ac=new AbortController()
    async function check(){
      try{
        const {configured,model,version}=await gisRequest({signal:ac.signal})
        setModel(model||'')
        connect(!configured?'Cheia OpenRouter lipsește pe server.':
          model?.startsWith('openai/gpt-6.')&&!(version>=3)?'Serverul folosește încă parametrii pentru modelul anterior. Repornește Festival Twin pentru GPT-6.':'ready')
      }catch(err){if(!ac.signal.aborted)connect(err.message)}
    }
    check()
    window.addEventListener('focus',check)
    return ()=>{window.removeEventListener('focus',check);ac.abort()}
  },[activePage])
  useEffect(()=>()=>controller.current?.abort(),[])
  useEffect(()=>{
    const guard=e=>{if(saved.current!==plan||proposal){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',guard)
    return ()=>window.removeEventListener('beforeunload',guard)
  },[plan,proposal])
  useEffect(()=>{if(activePage&&(proposal||error))bottom.current?.scrollIntoView({block:'nearest',behavior:'smooth'})},[proposal,error,activePage])
  function change(next,label,note,keepArea=false){
    past.current=[...past.current.slice(-24),{plan,source,selected}]
    future.current=[];setPlan(next);setSource(label);select(keepArea?selected:null);setError('');statusSet(note);setPrompt('')
  }
  function travel(back){
    const list=back?past:future,other=back?future:past
    if(!list.current.length||locked)return
    other.current.push({plan,source,selected})
    const previous=list.current.pop()
    setPlan(previous.plan);setSource(previous.source);select(previous.selected);setError('');statusSet(back?'Modificare anulată.':'Modificare refăcută.')
  }
  async function upload(f){
    if(!f||locked)return
    loading(true);setError('');statusSet('')
    try{
      const result=await readPlan(f)
      change(result.plan,f.name,result.estimated?'Dimensiuni estimate pentru '+result.estimated+' puncte importate.':'Fișier importat.')
    }catch(err){setError(err.message)}finally{loading(false)}
  }
  async function send(){
    if(!prompt.trim()||locked)return
    setError('');statusSet('');setPending(true)
    const ac=new AbortController()
    controller.current=ac
    try{
      const req=context(plan,selected,prompt.trim())
      const reply=await gisRequest({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:ac.signal})
      connect('ready')
      const result=propose(plan,reply,new Set(req.catalog.map(row=>row[0])),req)
      showOriginal(false);setProposal(result)
    }catch(e){if(!ac.signal.aborted)setError(e instanceof TypeError?'Nu am putut contacta serverul local.':e.message)}
    finally{setPending(false)}
  }
  function enter(){
    if(locked||!plan.name.trim())return
    const current={...plan,name:plan.name.trim()}
    try{if(saved.current!==plan)localStorage.setItem(key,JSON.stringify(current));saved.current=current}
    catch{setError('Salvarea locală a eșuat. Verifică spațiul disponibil în browser.');return}
    open(current)
  }
  return <div className="shell setup">
    <header>{brand}<div className="event"><span>Teren GIS</span></div>
      <div className="actions"><div className="undo">
        <button aria-label="Anulează modificarea" title="Anulează modificarea" disabled={locked||!past.current.length} onClick={()=>travel(true)}><Undo2/></button>
        <button aria-label="Refă" title="Refă" disabled={locked||!future.current.length} onClick={()=>travel(false)}><Redo2/></button>
      </div><button className="primary" onClick={enter} disabled={locked||!plan.name.trim()}>Deschide harta <ArrowRight/></button></div>
    </header>
    <main>
      <div className="setup-form scroll">
        <h1>Configurează terenul</h1>
        <label className="name-field">Numele evenimentului<input value={plan.name} disabled={locked} maxLength={100} onChange={e=>setPlan({...plan,name:e.target.value})}/></label>
        <div className="section-title">Harta terenului<a href={demoCSV} download="model-festival.csv"><Download size={13}/>Model CSV</a></div>
        <input ref={file} type="file" accept={formats} hidden onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/>
        <button className={'drop '+(drag?'drag':'')} disabled={locked} onClick={()=>file.current.click()}
          onDragOver={e=>{e.preventDefault();dragSet(true)}} onDragLeave={()=>dragSet(false)}
          onDrop={e=>{e.preventDefault();dragSet(false);upload(e.dataTransfer.files[0])}}>
          <UploadCloud/><span><strong>{busy?'Se încarcă…':'Încarcă o hartă'}</strong> sau trage fișierul aici<small>GeoJSON · KML · CSV · GPX &nbsp; / &nbsp; max. 5 MB</small></span>
        </button>
        <div className="loaded"><FileCheck2/><div><strong>{source==='NIBIRU'?'NIBIRU · Hartă demo':source}</strong>
          <small>{plan.features.length} elemente · {stages.length} scene · {plan.features.filter(f=>kind(f)==='exit').length} porți</small></div>
          {plan!==initial&&<button title="Încarcă harta demo NIBIRU" aria-label="Încarcă harta demo NIBIRU" disabled={locked} onClick={()=>change(initial,'NIBIRU','Harta demo a fost încărcată.')}><RotateCcw/></button>}
        </div>
        <section className="assistant">
          <div className="ai-title"><Sparkles/>Asistent GIS <small title={'OpenRouter · '+model}><i className={connection==='ready'?'online':''}/>{modelName(model)||'OpenRouter'}</small></div>
          {restricted?<p className="scope-note"><MapPin size={14}/> Doar în zona selectată{proposal?' · '+title(active):''}</p>:
            !plan.sitePolygons?.length&&<p className="notify">Fișierul nu are un contur de teren. Limitele nu pot fi verificate automat.</p>}
          {!proposal?<>{!restricted&&<p>Descrie modificarea sau selectează o zonă pentru a limita editările la conturul ei.</p>}
            {active&&<button className="selected-item" disabled={pending} onClick={()=>select(null)}><MapPin size={14}/>{title(active)}<X size={14}/></button>}
            <div className="composer"><textarea ref={field} disabled={pending||busy} rows={3} maxLength={1200} aria-label="Instrucțiune GIS" placeholder="Ce modificăm pe hartă?" value={prompt}
              onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}}/>
              <div><small>{pending?'Analizez harta…':'Enter pentru trimitere'}</small>
                {pending?<button title="Oprește" aria-label="Oprește" onClick={()=>controller.current?.abort()}><X/></button>:
                <button className="primary" onClick={send} disabled={!prompt.trim()||busy} title="Trimite" aria-label="Trimite"><ArrowUp/></button>}</div>
            </div>
            {connection&&connection!=='ready'&&!error&&<p className="notify">{connection}</p>}
            {!pending&&samples.map(s=><button key={s} className="example" onClick={()=>{setPrompt(s);field.current.focus()}}><ChevronRight size={14}/>{s}</button>)}
            <small className="privacy">La trimitere, OpenRouter primește instrucțiunea și un rezumat al elementelor cu poziții relative.{plan.features.length>1500?' Se includ cele mai apropiate 1.000 de elemente de selecție.':''}</small>
          </>:<div className="proposal">
            <p>{proposal.message}</p>
            <ul>{proposal.changes.map((c,i)=><li key={i}>{c}</li>)}</ul>
            <div className="switch"><button aria-pressed={original} onClick={()=>showOriginal(true)}>Înainte</button><button aria-pressed={!original} onClick={()=>showOriginal(false)}>După</button></div>
            <div className="pair"><button className="secondary" onClick={()=>setProposal(null)}>Renunță</button><button className="primary" onClick={()=>{change(proposal.next,source,'Modificări aplicate. Poți reveni cu Anulare.',restricted);setProposal(null)}}><Check/>Aplică</button></div>
          </div>}
        </section>
        <div ref={bottom} role="status">{(error||status)&&<div className={error?'notice error':'notice'}>{error?<AlertCircle/>:<Check/>}{error||status}</div>}</div>
        {saved.current!==plan&&<small className="privacy">„Deschide harta” salvează această versiune în browser și înlocuiește planul anterior.</small>}
      </div>
      <Preview {...{plan,proposal,original,selected,source}} select={uid=>{if(!locked)select(uid)}}/>
    </main>
  </div>
}
