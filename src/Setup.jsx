import {ImportFile as UploadCloud,Surface as Layers,Command as Terminal,Structure as Box,Atlas as MapIcon} from './signs'
import React,{useEffect,useRef,useState} from 'react'
import {ArrowUp,ArrowRight,MapPin,ChevronDown,ChevronUp,LocateFixed,Plus,Minus,Pencil,Check,X,Undo2,Redo2,RotateCcw,Download,ChevronRight,AlertCircle} from 'lucide-react'
import {formats,readPlan} from './imports'
import {initial,restore,key,kind,id,title,bounds,isArea} from './geo'
import {context,propose} from './gis'
import {mount,camera,layout,update,setBase} from './map'
import {BackgroundPicker,Credit,useBackground} from './map-background'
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
  const [base,,baseRevision]=useBackground()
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
  useEffect(()=>{if(ready){setMissing(false);setBase(map.current,base)}},[ready,base,baseRevision])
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
    {base==='Plan'&&<div className="grid"/>}
    <BackgroundPicker failed={missing}/>
    {ready&&map.current?.local&&!missing&&<Credit base={base}/>}
    <div className="markers">{!proposal&&pins.map(({f,x,y,full,overview})=>overview?
      <button key="overview" className="event-pin" style={{left:x,top:y}} onClick={()=>camera(map.current,features,true)}>{shown.name}</button>:
      <button className={'pin '+kind(f)+(selected===id(f)?' selected':'')+(full?'':' compact')} style={{left:x,top:y,'--tint':color(kind(f))}} key={id(f)} title={title(f)} onClick={()=>pick(id(f))}>
        <Icon k={kind(f)} size={15}/>{full&&<span>{title(f)}</span>}
      </button>)}</div>
    {proposal&&<div className="float setup-preview">{original?'Înainte':'Propunere AI'}</div>}
    <div className="float modes">{[true,false].map(t=><button key={String(t)} disabled={!ready} className={flat===t?'active':''} onClick={()=>tilt(t)}>{t?<MapIcon size={15}/>:<Box size={15}/>}{t?'2D':'3D'}</button>)}</div>
    <div className="tools">
      <button className="float" disabled={!ready} title="Centrează" aria-label="Centrează" onClick={()=>home()}><LocateFixed/></button>
      <div className="float zoom"><button aria-label="Apropie" onClick={()=>map.current.zoomIn()}><Plus/></button><button aria-label="Depărtează" onClick={()=>map.current.zoomOut()}><Minus/></button></div>
    </div>
    {proposal&&!original&&!map.current?.local&&<div className="float comparison"><span>Inițial</span><span>Propus</span></div>}
    {missing&&base!=='Plan'&&<div className="map-warning">{base} indisponibil · Plan local</div>}
  </section>
}

export default function Setup({open,starting,brand,activePage=true}){
  const [plan,setPlan]=useState(starting||restore),[source,setSource]=useState(plan!==initial?'Plan salvat':'NIBIRU')
  const [selected,select]=useState(null),[prompt,setPrompt]=useState(''),[pending,setPending]=useState(false)
  const [proposal,setProposal]=useState(null),[original,showOriginal]=useState(false)
  const [error,setError]=useState(''),[status,statusSet]=useState(''),[drag,dragSet]=useState(false)
  const [connection,connect]=useState(''),[busy,loading]=useState(false),[model,setModel]=useState('')
  const past=useRef([]),future=useRef([]),file=useRef(),field=useRef(),controller=useRef(),saved=useRef(plan)
  const [filesOpen,showFiles]=useState(false),[hints,showHints]=useState(false)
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
  useEffect(()=>{
    if(!activePage)return
    function shortcuts(e){
      if(e.key==='Escape'){showFiles(false);showHints(false);field.current?.blur()}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();field.current?.focus()
      }
    }
    window.addEventListener('keydown',shortcuts)
    return ()=>window.removeEventListener('keydown',shortcuts)
  },[activePage])
  function change(next,label,note,keepArea=false){
    showFiles(false);showHints(false)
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
    showFiles(false);loading(true);setError('');statusSet('')
    try{
      const result=await readPlan(f)
      change(result.plan,f.name,result.estimated?'Dimensiuni estimate pentru '+result.estimated+' puncte importate.':'Fișier importat.')
    }catch(err){setError(err.message)}finally{loading(false)}
  }
  async function send(){
    if(!prompt.trim()||locked)return
    showHints(false);showFiles(false);setError('');statusSet('');setPending(true)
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
  const gates=plan.features.filter(f=>kind(f)==='exit').length
  const warning=error||(!proposal&&connection!=='ready'&&connection)
  const displaySource=source==='NIBIRU'?'site.geojson':source
  return <div className="shell setup" onDragOver={e=>{if(!locked&&e.dataTransfer.types.includes('Files')){e.preventDefault();dragSet(true)}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))dragSet(false)}}
    onDrop={e=>{e.preventDefault();dragSet(false);upload(e.dataTransfer.files[0])}}>
    <header>{brand}<div className="gis-crumb"><h1>Teren GIS</h1><ChevronRight size={15}/>
      <label title="Redenumește evenimentul"><input aria-label="Numele evenimentului" value={plan.name} disabled={locked} maxLength={100} onChange={e=>setPlan({...plan,name:e.target.value})} onFocus={e=>e.target.select()} onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/><Pencil size={13}/></label>
    </div>
    <div className="actions"><div className="undo">
      <button aria-label="Anulează modificarea" title="Anulează modificarea" disabled={locked||!past.current.length} onClick={()=>travel(true)}><Undo2/></button>
      <button aria-label="Refă" title="Refă" disabled={locked||!future.current.length} onClick={()=>travel(false)}><Redo2/></button>
    </div>
    <input ref={file} type="file" accept={formats} hidden onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/>
    <button className="import-btn secondary" aria-label="Importă hartă" title="Importă hartă" disabled={locked} onClick={()=>file.current.click()}><UploadCloud/><span>Importă</span></button>
    <button className="primary" onClick={enter} disabled={locked||!plan.name.trim()}>{saved.current!==plan?'Salvează și deschide':'Deschide harta'}<ArrowRight/></button></div>
    </header>
    <main>
     <div className="map-frame" onPointerDown={e=>{if(!e.target.closest('.source-menu'))showFiles(false);showHints(false)}}>
      <Preview {...{plan,proposal,original,selected,source}} select={uid=>{if(!locked)select(uid)}}/>
      {!proposal&&<div className="source-menu">
        <button className="source-btn" onClick={()=>showFiles(!filesOpen)} aria-expanded={filesOpen} title="Detalii și import hartă">
          <Layers/><span><strong>{displaySource}</strong><small>{plan.features.length} elemente · {stages.length} scene · {gates} porți</small></span><ChevronDown size={16}/>
        </button>
        {filesOpen&&<div className="source-panel">
          <label>Numele evenimentului<input value={plan.name} disabled={locked} maxLength={100} onChange={e=>setPlan({...plan,name:e.target.value})}/></label>
          <button className="drop" disabled={locked} onClick={()=>file.current.click()}><UploadCloud/><strong>Încarcă o hartă</strong><small>GeoJSON, KML, CSV sau GPX · 5 MB</small></button>
          <a href={demoCSV} download="model-festival.csv"><Download size={15}/>Descarcă modelul CSV</a>
          {plan!==initial&&<button disabled={locked} onClick={()=>change(initial,'NIBIRU','Harta demo a fost încărcată.')}><RotateCcw size={15}/>Restabilește NIBIRU</button>}
        </div>}
      </div>}
      {drag&&<div className="file-hover"><UploadCloud/>Plasează harta aici</div>}
     </div>
     <section className="command-deck" aria-label="Asistent GIS">
      <div role="status">{(warning||status)&&<div className={'notice'+(warning?' error':'')}>{warning?<AlertCircle size={16}/>:<Check size={16}/>}<span>{warning||status}</span>
        {(error||status)&&<button aria-label="Închide mesajul" onClick={()=>{setError('');statusSet('')}}><X size={15}/></button>}</div>}</div>
      {proposal?<div className="proposal">
        <div className="proposal-summary"><div className="deck-title"><Terminal size={17}/>{proposal.changes.length} {proposal.changes.length===1?'modificare':'modificări'}</div>
        <p>{proposal.message}</p>{restricted&&<small>În zona selectată · {title(active)}</small>}</div>
        <ul>{proposal.changes.map((c,i)=><li key={i}>{c}</li>)}</ul>
        <div className="decisions"><div className="switch"><button aria-pressed={original} onClick={()=>showOriginal(true)}>Înainte</button><button aria-pressed={!original} onClick={()=>showOriginal(false)}>După</button></div>
        <div className="pair"><button className="secondary" onClick={()=>setProposal(null)}>Renunță</button><button className="primary" onClick={()=>{change(proposal.next,source,'Modificări aplicate. Poți reveni cu Anulare.',restricted);setProposal(null)}}><Check/>Aplică</button></div></div>
      </div>:<>
        {hints&&!pending&&<div className="suggestions">
          <div className="suggest-head">Exemple de comenzi<button aria-label="Închide exemplele" onClick={()=>showHints(false)}><X size={15}/></button></div>
          {samples.map(s=><button key={s} onClick={()=>{setPrompt(s);field.current.focus();showHints(false)}}><ArrowRight size={15}/>{s}</button>)}
          <small>OpenRouter primește instrucțiunea și un rezumat al elementelor cu poziții relative.{plan.features.length>1500?' Se includ cele mai apropiate 1.000 de elemente.':''}</small>
        </div>}
        {active&&<div className="selected-line"><MapPin size={14}/><span>{restricted?'Doar în zona selectată · ':''}{title(active)}</span><button aria-label="Elimină selecția" disabled={pending} onClick={()=>select(null)}><X size={14}/></button></div>}
        {!restricted&&!plan.sitePolygons?.length&&<p className="no-area">Fără contur de teren. Limitele nu pot fi verificate automat.</p>}
        <div className="command-row">
          <button className="deck-title" aria-label="Exemple de comenzi" aria-expanded={hints} title="Exemple de comenzi" onClick={()=>{showFiles(false);showHints(!hints)}}><Terminal/><span>Asistent GIS<small title={'OpenRouter · '+model}><i className={connection==='ready'?'online':''}/>{modelName(model)||'OpenRouter'}</small></span><ChevronUp size={14}/></button>
          <div className="composer">
            <textarea ref={field} disabled={pending||busy} rows={1} maxLength={1200} aria-label="Instrucțiune GIS" placeholder="Ce vrei să schimbi pe hartă?" value={prompt}
              onFocus={()=>{showFiles(false);if(!prompt)showHints(true)}} onChange={e=>{setPrompt(e.target.value);showHints(!e.target.value)}} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}}/>
            {pending?<button className="stop" aria-label="Oprește" onClick={()=>controller.current?.abort()}>Analizez… <X/></button>:<>
            {!prompt&&<kbd>Ctrl K</kbd>}<button className="primary" onClick={send} disabled={!prompt.trim()||busy} title="Trimite" aria-label="Trimite"><ArrowUp/></button></>}
          </div>
        </div>
      </>}
     </section>
    </main>
  </div>
}
