import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {Layers,ChevronDown,KeyRound,X,ExternalLink} from 'lucide-react'
import {backgrounds,usesBrowserKey,clearBrowserKey,connectCarto} from './basemap'

const key='festival-twin:background'
let selected='CARTO',revision=0
try{
 const choice=localStorage.getItem(key)
 if(Object.hasOwn(backgrounds,choice))selected=choice
}catch{}
const subscribers=new Set()
function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn)}
function choose(name,reload=false){
 if(!Object.hasOwn(backgrounds,name)||selected===name&&!reload)return
 selected=name
 revision++
 try{localStorage.setItem(key,name)}catch{}
 for(const notify of subscribers)notify()
}
export function useBackground(){
 const version=useSyncExternalStore(subscribe,()=>revision,()=>0)
 return [typeof window==='undefined'?'CARTO':selected,choose,version]
}

const problems={
 network:'Serverul local nu poate contacta CARTO. Poți conecta harta direct din browser.',
 refused:'CARTO a refuzat cheia serverului. Verifică dacă este activă și ce domenii permite.',
 limit:'Limita de cereri CARTO a fost atinsă.',
 missing:'Serverul nu are o cheie CARTO Basemaps.',
 unavailable:'Fundalul nu s-a încărcat. Poți reîncerca sau poți conecta harta direct din browser.',
 offline:'Serverul CARTO local nu este disponibil în această pagină.'
}

export function CartoAccess({failed,wide=false}){
 const dialog=useRef(),field=useRef(),pending=useRef()
 const [server,report]=useState(null),[busy,wait]=useState(false),[error,showError]=useState('')
 const direct=usesBrowserKey()
 useEffect(()=>()=>pending.current?.abort(),[])
 async function open(){
   pending.current?.abort()
   const task=pending.current=new AbortController()
   showError('')
   report(null)
   dialog.current.showModal()
   try{
     if(location.protocol==='file:')throw Error()
     const r=await fetch('/api/carto/status',{signal:AbortSignal.any([task.signal,AbortSignal.timeout(3500)]),cache:'no-store'})
     // A server already running before the status endpoint was added can
     // still serve the vector style and its signed tiles.
     if(r.status===404){
       const style=await fetch(backgrounds.CARTO.style,{signal:task.signal})
       if(!style.ok)throw Error()
       const data=await style.json()
       if(!Object.values(data.sources||{}).some(s=>s.type==='vector'))throw Error()
       if(!task.signal.aborted)report({configured:true,status:'ok'})
       return
     }
     if(!r.ok)throw Error()
     const status=await r.json()
     if(!task.signal.aborted)report(status)
   }catch{if(!task.signal.aborted)report({status:'offline'})}
 }
 function close(){
   pending.current?.abort()
   field.current.value=''
   wait(false)
   if(dialog.current.open)dialog.current.close()
 }
 async function submit(e){
   e.preventDefault()
   if(busy)return
   pending.current?.abort()
   const task=pending.current=new AbortController()
   wait(true)
   showError('')
   try{
     await connectCarto(field.current.value,AbortSignal.any([task.signal,AbortSignal.timeout(12000)]))
     if(task.signal.aborted)return
     close()
     choose('CARTO',true)
   }catch(err){
     if(!task.signal.aborted){
       showError(err.name==='Error'?err.message:'Conexiunea la CARTO a expirat.')
       wait(false)
     }
   }
 }
 const configured=direct||server?.configured
 const detail=direct?(failed?problems.unavailable:'Conexiune directă din browser.'):
   problems[server?.status]||(failed?problems.unavailable:'Harta folosește cheia serverului local.')
 return <>
   <button type="button" className={'carto-access'+(wide?' carto-wide':'')} title="Cheie API CARTO" aria-label="Cheie API CARTO" aria-haspopup="dialog" data-error={!!failed} onClick={open}>
     <KeyRound size={15}/>{wide&&'Cheie API CARTO'}
   </button>
   <dialog className="carto-dialog" ref={dialog} aria-label="Cheie API CARTO" onCancel={e=>{e.preventDefault();close()}} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current)close()}}>
     <form onSubmit={submit} autoComplete="off">
       <header><strong>Cheie API CARTO</strong><button type="button" aria-label="Închide" onClick={close}><X size={17}/></button></header>
       <div className="carto-status" role="status">
         <b>{configured?'•••• ••••  ·  '+(direct?'Cheie în browser':'Cheie configurată'):server?server.status==='offline'?'Server indisponibil':'Cheie lipsă':'Verific cheia…'}</b>
         {(direct||server)&&<p>{detail}</p>}
       </div>
       <label>Cheie CARTO Basemaps pentru browser
         <input ref={field} type="password" autoComplete="new-password" spellCheck={false} required maxLength={1024} placeholder="Introdu cheia pentru conectare directă"/>
       </label>
       <p>Cheia introdusă aici se trimite doar către CARTO și se șterge la reîncărcarea paginii.</p>
       {error&&<p role="alert">{error}</p>}
       <a href="https://carto.com/basemaps/apikey/" target="_blank" rel="noreferrer">Obține o cheie <ExternalLink size={12}/></a>
       <footer>
         <button type="button" onClick={()=>{close();clearBrowserKey();choose('CARTO',true)}}>{direct?'Folosește serverul':'Reîncearcă pe server'}</button>
         <button type="submit" disabled={busy}>{busy?'Verific…':'Conectează'}</button>
       </footer>
     </form>
   </dialog>
 </>
}
export function BackgroundPicker({failed}){
 const [name,set]=useBackground()
 return <div className="map-background">
  <label title="Fundal hartă">
    <Layers size={15}/><span>{name==='Plan'?'Plan local':name}</span><ChevronDown size={14}/>
    <select value={name} onChange={e=>set(e.target.value)} aria-label="Fundal hartă">
     <option>CARTO</option><option>Satelit</option><option value="Plan">Plan local</option>
    </select>
  </label>
  {name==='CARTO'&&<CartoAccess failed={failed}/>}
 </div>
}
export function Credit({base}){
 if(base==='Plan')return null
 return <div className="map-credit">{base==='CARTO'?<>
  <a href="https://carto.com/attribution/" target="_blank" rel="noreferrer">© CARTO</a>
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
 </>:backgrounds[base].attribution}</div>
}
