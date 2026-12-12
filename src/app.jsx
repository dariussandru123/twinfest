import {Surface as Layers,Structure as Box,Atlas as Fold,Controls as SlidersHorizontal,ImportFile as Upload,Help as HelpCircle,Focus as Scan,Command,Broadcast as Radio} from './signs'
import React,{useEffect,useRef,useState,useMemo} from 'react'
import {Search,MapPin,Eye,EyeOff,Plus,Minus,Maximize,Minimize,Undo2,Redo2,Download,RotateCcw,Check,X,Move,Trash2,Copy,PanelLeftClose,PanelLeftOpen,LocateFixed,ChevronRight,Type,RotateCw,ArrowLeft,MousePointer2,Save} from 'lucide-react'
import {names,kind,id,title,create,initial,restore,key,transform,reshape,center} from './geo'
import {groups,group,color,Icon} from './layers'
import {mount,update,camera,layout,backgrounds,setBase,regionalCamera,toggleNames} from './map'
import {densityColors,densityLabels,paintPhotoLayer} from './photo-layer'
import './app.css'
import './photo-layer.css'
import Setup from './Setup'
import {formats,readPlan} from './imports'
import {perimeter} from './perimeter'

import {BackgroundPicker,CartoAccess,Credit,useBackground} from './map-background'
import {localPlan} from './plan'
const fmt=n=>n.toLocaleString('ro-RO',{maximumFractionDigits:2})
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const queue=['stage','exit','bar','food','medical','toilet','venue','service','obstacle','zone','camping','parking','bus_stop','walkable','walkable_slow']
function Btn({label,children,...rest}){return <button title={label} aria-label={label} {...rest}>{children}</button>}
function Badge({k}){return <span className="badge" style={{'--tint':color(k)}}><Icon k={k}/></span>}
const brand=<div className="brand"><svg width="35" height="35" viewBox="0 0 36 36" fill="none"><path fill="#ad91ff" d="M1 11 18 2l17 9-17 9z"/><path fill="#8760ff" d="m1 18 5-2.7 12 6.4 12-6.4 5 2.7-17 9z"/><path fill="#6747dc" d="m1 25 5-2.7 12 6.4 12-6.4 5 2.7-17 9z"/></svg><span>Festival <b>Twin</b></span></div>
// live: {stageFeatureId: {name, when, set}} for the stages with a set on now; onLive(set) opens it.
export default function MapEditor({starting,menu=brand,active=true,onSave,live,onLive,photoData}){
 const [page,setPage]=useState({setup:true,plan:starting})
 function enter(plan){
   onSave?.(plan)
   setPage({plan,setup:false})
 }
 return page.setup?<Setup brand={menu} starting={page.plan} open={enter} activePage={active}/>:<Workspace menu={menu} activePage={active} onSave={onSave} live={live} onLive={onLive} photoData={photoData} starting={page.plan} configure={plan=>setPage({plan,setup:true})}/>
}
function Workspace({starting,configure,menu,activePage,onSave,live,onLive,photoData}){
 const [plan,setPlan]=useState(starting||restore),history=useRef([]),future=useRef([]),baseline=useRef(plan)
 const [edit,setEdit]=useState(false),[selected,setSelected]=useState(null),[tool,setTool]=useState(''),[mode,setMode]=useState(true)
 const [base,setBackground,baseRevision]=useBackground(),[bad,setBad]=useState(false),[ready,setReady]=useState(false),[fail,setFail]=useState(false)
 const [area,setArea]=useState('Festival')
 const [aside,setAside]=useState(window.innerWidth>740),[hidden,setHidden]=useState([]),[labels,setLabels]=useState(true),[pins,setPins]=useState([]),[spots,setSpots]=useState([])
 const [query,setQuery]=useState(''),[filter,setFilter]=useState(null),[popup,setPopup]=useState(''),[msg,setMsg]=useState(''),[expanded,setExpanded]=useState(false)
 const view=useRef(),map=useRef(),cb=useRef(),tip=useRef(),compass=useRef(),timer=useRef(),input=useRef(),file=useRef()
 const features=plan.features,active=features.find(f=>id(f)===selected),dirty=baseline.current!==plan
 const photoCanvas=useRef(),[showPhotos,setShowPhotos]=useState(true)
 const samples=ready&&!edit&&!dirty&&photoData?.points?.length?photoData.points:null
 useEffect(()=>{if(activePage)document.title=plan.name+' · Festival Twin'},[plan.name,activePage])
 const shown=useMemo(()=>features.filter(f=>!hidden.includes(group(kind(f))[0])),[features,hidden])
 const flash=s=>{clearTimeout(timer.current);setMsg(s);timer.current=setTimeout(()=>setMsg(''),3400)}
 const select=f=>{setSelected(f?id(f):null);setTool('');setQuery('');setFilter(null);setPopup('');if(f)setAside(true)}
 function focus(f){
 setHidden(h=>h.filter(g=>g!==group(kind(f))[0]));select(f)
 map.current.easeTo({center:center(f),zoom:Math.max(17.5,map.current.getZoom()),duration:500})
 }
 function resetView(all=false){camera(map.current,features,mode,all);if(all)setMode(false)}
 function commit(next){
 history.current=[...history.current.slice(-49),plan];future.current=[];setPlan(next)
 }
 function inside(f){
   if(perimeter(plan).contains(f))return true
   flash('Elementul depășește terenul importat. Modificarea a fost blocată.')
   return false
 }
 function replace(f){
   if(f.geometry!==active.geometry&&!inside(f))return false
   commit({...plan,features:features.map(v=>id(v)===id(f)?f:v)})
   return true
 }
 function patch(p){replace({...active,properties:{...active.properties,...p}})}
 function step(back){
 const from=back?history:future,to=back?future:history
 if(!from.current.length)return
 const prev=from.current.pop()
 to.current.push(plan);setPlan(prev);select(null);setHidden([])
 if(prev.name!==plan.name||Math.abs(prev.features.length-features.length)>2)camera(map.current,prev.features,mode)
 }
 function start(){setEdit(true);setAside(true);setPopup('');setTool('');history.current=[];future.current=[]}
 function end(save){
 if(save&&!features.length){flash("Adaugă cel puțin un element înainte de salvare.");return}
 if(save)try{localStorage.setItem(key,JSON.stringify(plan));baseline.current=plan;flash('Plan salvat în acest browser')}catch{flash('Salvarea locală a eșuat. Exportă planul GeoJSON.');return}
 else {setPlan(baseline.current);if(dirty)camera(map.current,baseline.current.features,mode)}
 if(save)onSave?.(plan)
 setEdit(false);select(null);setHidden([]);setAside(window.innerWidth>740)
 }
 function place(pos){
 let f
 if(tool==='move'||tool==='copy'){
 const [x,y]=center(active)
 f=transform(active,([a,b])=>[a+pos[0]-x,b+pos[1]-y])
 if(tool==='move'){if(replace(f))select(f);return}
 f.properties={...active.properties,id:crypto.randomUUID(),name:title(active)+' · copie'}
 }else f=create(tool,pos,features.filter(t=>kind(t)===tool).length+1)
 if(!inside(f))return
 commit({...plan,features:[...features,f]});setHidden(h=>h.filter(g=>g!==group(kind(f))[0]));select(f)
 }
 function choose(uid,pos){
 if(tool&&edit){place(pos);return}
 select(features.find(f=>id(f)===uid))
 }
 function arm(k){setTool(tool===k?'':k);if(innerWidth<741)setAside(false)}
 function load(data){
 commit(data);setHidden([]);select(null);camera(map.current,data.features,mode);flash('Plan încărcat · '+data.features.length+' elemente')
 }
 async function upload(e){
 const source=e.target.files[0];e.target.value=''
 if(!source)return
 try{
 const {plan:data,estimated}=await readPlan(source)
 load(data)
 if(estimated)flash("Puncte cu dimensiuni estimate: "+estimated)
 }catch(err){flash(err instanceof SyntaxError?'Fișier JSON invalid':err.message)}
 }
 function download(){
 const url=URL.createObjectURL(new Blob([JSON.stringify(plan)],{type:'application/geo+json'}))
 const a=document.createElement('a');a.href=url;a.download=plan.name+'-plan.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 function angle(three){setMode(three);map.current.easeTo({pitch:three?52:0,bearing:three?14:0,duration:540})}
 function refresh(m){
   if(photoCanvas.current&&samples)paintPhotoLayer(photoCanvas.current,m,samples)
   if(compass.current)compass.current.style.transform='rotate('+(-m.getBearing())+'deg)'
   const z=m.getZoom()
   setArea(z<13.7?'Zonă':z<15.3?'Teren':'Festival')
   setPins(labels?layout(m,shown,selected):[])
   // Screen positions of the stages, for the LIVE badges; shown even with labels off.
   const {clientWidth:w,clientHeight:h}=m.getContainer()
   setSpots(shown.filter(f=>kind(f)==='stage').map(f=>{const p=m.project(center(f));return {id:id(f),x:p.x,y:p.y}}).filter(({x,y})=>x>=0&&y>=0&&x<=w&&y<=h))
 }
 function frame(name){
   select(null)
   if(name==='Zonă'){
     setMode(false)
     regionalCamera(map.current,features)
   }else if(name==='Festival'){
     setMode(true)
     camera(map.current,features,true)
   }else resetView(true)
   if(innerWidth<741)setAside(false)
 }
 cb.current={
 ready:m=>{camera(m,features,mode,false,true);setReady(true)},pitch:setMode,
 choose,move:refresh,tile:(ok,reason)=>setBad(previous=>ok?false:reason||previous||'Fundal indisponibil'),
 hover:(uid,p)=>{
 const f=features.find(f=>id(f)===uid),t=tip.current
 if(!t)return
 t.hidden=!f||!!tool
 if(f&&!tool){t.textContent=title(f);t.style.left=Math.min(view.current.clientWidth-180,p.x+15)+'px';t.style.top=Math.max(0,p.y-40)+'px'}
 view.current.style.setProperty('--pointer',tool?'crosshair':f?'pointer':'grab')
 }}
 useEffect(()=>{
 try{map.current=mount(view.current,cb)}
 catch(err){
 console.warn('WebGL indisponibil',err)
 view.current.replaceChildren()
 setFail(true)
 map.current=localPlan(view.current,cb)
 }
 return ()=>map.current?.remove()
 },[])
 useEffect(()=>{if(ready){update(map.current,shown,active,mode);refresh(map.current)}},[ready,shown,selected,mode])
 useEffect(()=>{if(ready)toggleNames(map.current,labels)},[ready,labels])
 useEffect(()=>{if(ready)refresh(map.current)},[ready,labels,samples,showPhotos,activePage])
 useEffect(()=>{if(ready){setBad(false);setBase(map.current,base)}},[base,ready,baseRevision])
 useEffect(()=>{tip.current.hidden=true;view.current.style.setProperty('--pointer',tool?'crosshair':'grab')},[tool,selected])
 useEffect(()=>{
 const keys=e=>{
 if(!activePage)return
 if(e.key==='Escape'){if(popup)setPopup('');else if(tool)setTool('');else select(null);return}
 if(e.target.matches('input,textarea,select'))return
 if(e.key==='/'){e.preventDefault();select(null);setAside(true);requestAnimationFrame(()=>input.current?.focus())}
 if(edit&&e.key==='Delete'&&active)setPopup('delete')
 if(edit&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();step(!e.shiftKey)}
 }
 const guard=e=>{if(edit&&dirty){e.preventDefault();e.returnValue=''}}
 window.addEventListener('keydown',keys);window.addEventListener('beforeunload',guard)
 return ()=>{window.removeEventListener('keydown',keys);window.removeEventListener('beforeunload',guard)}
 })
 const search=filter||query
 const results=features.filter(f=>(!filter||group(kind(f))[0]===filter)&&clean(title(f)+' '+names[kind(f)]+' '+id(f)).includes(clean(query)))
 const action=tool==='move'?'Alege poziția nouă':tool==='copy'?'Alege poziția copiei':'Click pe hartă pentru a plasa elementul'
 const nib=plan.name==='NIBIRU'
 return <div className={'shell '+(expanded?'expanded ':'')+(aside?'open ':'')+(edit?'editing':'')}>
 <header>
 {menu}
 <div className="event"><span>{plan.name}</span>{nib&&<small><MapPin size={13}/> Costinești, RO</small>}</div>
 <div className="actions">
 {edit?<><div className="undo"><Btn label="Anulează modificarea" disabled={!history.current.length} onClick={()=>step(true)}><Undo2/></Btn><Btn label="Refă" disabled={!future.current.length} onClick={()=>step(false)}><Redo2/></Btn></div>
 <button className="cancel" onClick={()=>dirty?setPopup('discard'):end(false)}>Renunță</button>
 <button className="primary" onClick={()=>end(true)}><Save/>Salvează</button></>:<>
 <Btn label="Configurare AI" className="back-setup" onClick={()=>configure(plan)}><Command/><span>Configurare AI</span></Btn>
 <Btn label="Ajutor" className="help" onClick={()=>setPopup('help')}><HelpCircle/></Btn>
 <Btn label="Exportă GeoJSON" className="secondary export" onClick={download}><Download/><span>Exportă</span></Btn>
 <button className="primary" onClick={start} disabled={!ready}><SlidersHorizontal/>Editează harta</button></>}
 </div></header>
 <main>
 {aside&&<aside>
 <div className="sidehead"><h2>{active?<><Btn label="Înapoi la straturi" onClick={()=>select(null)}><ArrowLeft/></Btn>Detalii element</>:edit?<><SlidersHorizontal/>Configurare</>:<><Layers/>Straturi</>}</h2><Btn label="Închide panoul" onClick={()=>setAside(false)}><PanelLeftClose/></Btn></div>
 {active?<div className="details scroll">
 <div className="itemtitle"><Badge k={kind(active)}/><div><h3>{title(active)}</h3><small>{names[kind(active)]}</small></div></div>
 {edit&&<label>Denumire<input value={active.properties.name||''} placeholder={names[kind(active)]} onChange={e=>patch({name:e.target.value})}/></label>}
 {edit&&active.geometry.type==='Polygon'&&<label>Tip de element<select value={kind(active)} onChange={e=>{patch({kind:e.target.value});setHidden([])}}>{Object.keys(names).filter(k=>k!=='exit'&&k!=='path').map(k=><option value={k} key={k}>{names[k]}</option>)}</select></label>}
 {edit&&active.geometry.type==='Polygon'&&<label>Înălțime (m)<input type="number" step=".5" min="0" max="300" value={active.properties.height_m??0} onChange={e=>patch({height_m:Math.min(300,Math.max(0,Number(e.target.value)))})}/></label>}
 <dl>{[['Suprafață','area_m2','m²'],['Înălțime','height_m','m'],['Lățime','width_m','m']].map(([label,key,unit])=>active.properties[key]!=null&&<div key={key}><dt>{label}</dt><dd>{fmt(active.properties[key])} {unit}</dd></div>)}
 <div><dt>Latitudine</dt><dd>{center(active)[1].toFixed(6)}°</dd></div><div><dt>Longitudine</dt><dd>{center(active)[0].toFixed(6)}°</dd></div></dl>
 {active.properties.width_note&&<p>Lățime nominală. Numărul de culoare nu este confirmat.</p>}
 {edit?<><div className="adjust"><span>Dimensiune</span><Btn label="Micșorează cu 10%" onClick={()=>replace(reshape(active,.9,0))}><Minus/></Btn><Btn label="Mărește cu 10%" onClick={()=>replace(reshape(active,1.1,0))}><Plus/></Btn></div>
 <div className="adjust"><span>Rotire cu 15°</span><Btn label="Rotește spre stânga" onClick={()=>replace(reshape(active,1,-15))}><RotateCcw/></Btn><Btn label="Rotește spre dreapta" onClick={()=>replace(reshape(active,1,15))}><RotateCw/></Btn></div>
 <div className="pair"><button className="secondary" onClick={()=>arm('move')}><Move/>Mută</button><button className="secondary" onClick={()=>arm('copy')}><Copy/>Duplică</button></div>
 <button className="danger wide" onClick={()=>setPopup('delete')}><Trash2/>Șterge elementul</button></>:<button className="secondary wide" onClick={start}><SlidersHorizontal/>Editează elementul</button>}
 </div>:<>
 <div className="find"><Search size={16}/><input ref={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Caută un element..." aria-label="Caută un element"/>{search?<Btn label="Șterge filtrul" onClick={()=>select(null)}><X/></Btn>:<kbd>/</kbd>}</div>
 {search?<div className="scroll results"><h4>{filter||'Rezultate'} · {results.length}</h4>{results.map(f=><button key={id(f)} onClick={()=>focus(f)}><Badge k={kind(f)}/><span>{title(f)}</span><ChevronRight/></button>)}{!results.length&&<p>Nu am găsit niciun element.</p>}</div>:
 edit?<div className="scroll editor"><h4>Adaugă pe hartă</h4><div className="palette">{queue.map(k=><button key={k} className={tool===k?'chosen':''} onClick={()=>arm(k)}><Badge k={k}/>{names[k]}</button>)}</div>
 <h4>Fișier teren</h4><button className="secondary wide" onClick={()=>file.current.click()}><Upload/>Importă hartă</button><button className="secondary wide" onClick={download}><Download/>Exportă GeoJSON</button>
 <button className="wide subtle" onClick={()=>setPopup('reset')}><RotateCcw/>Restabilește NIBIRU</button></div>:
 <div className="scroll layers">
 <div className="summary"><h4>Elemente</h4><span>{shown.length} / {features.length}</span><Btn label={hidden.length?'Arată tot':'Ascunde tot'} onClick={()=>setHidden(hidden.length?[]:groups.map(g=>g[0]))}>{hidden.length?<EyeOff/>:<Eye/>}</Btn></div>
 {groups.map(([name,I,tint,...keys])=>{
 const count=features.filter(f=>keys.includes(kind(f))).length,off=hidden.includes(name)
 return <div className={'layer '+(off?'off':'')} key={name}>
 <button className="cat" disabled={!count} onClick={()=>setFilter(name)}><span className="badge" style={{'--tint':tint}}><I size={16}/></span><span>{name}</span><small>{count}</small></button>
 <Btn label={(off?'Arată ':'Ascunde ')+name} onClick={()=>setHidden(off?hidden.filter(h=>h!==name):[...hidden,name])}>{off?<EyeOff/>:<Eye/>}</Btn></div>
 })}
 <button className="toggle" onClick={()=>setLabels(!labels)}><Type/>Etichete pe hartă<i className={labels?'on':''}/></button>
 </div>}
 </>}
 <div className="basemaps"><h4>Fundal hartă</h4><div>{Object.keys(backgrounds).map((b,i)=><button key={b} aria-pressed={base===b} className={base===b?'current':''} onClick={()=>{
   setBackground(b)
 }}><span className={'sample sample'+i}>{base===b&&<Check size={14}/>}</span>{b==='Plan'?'Plan local':b}</button>)}</div>{base==='CARTO'&&<CartoAccess wide failed={bad}/>}</div>
 </aside>}
 <section className="workspace">
 <div ref={view} className="map"/>{base==='Plan'&&<div className="grid"/>}
 {samples&&showPhotos&&<canvas ref={photoCanvas} className="photo-layer" aria-hidden="true"/>}
 <div className="markers" style={{visibility:tool?"hidden":"visible"}}>{pins.map(({f,x,y,full,overview})=>overview?
  <button className="event-pin" key="overview" style={{left:x,top:y}} title="Apropie festivalul" onClick={()=>frame('Festival')}><MapPin size={16}/><span>{plan.name}</span><ChevronRight size={14}/></button>:
  <button className={'pin '+kind(f)+' '+(id(f)===selected?'selected ':'')+(full?'':'compact ')+(live?.[id(f)]?'airing':'')} style={{left:x,top:y,'--tint':color(kind(f))}} key={id(f)} title={title(f)} onClick={()=>choose(id(f),center(f))}><Icon k={kind(f)} size={15}/>{full&&<span>{title(f)}</span>}</button>)}
  {live&&spots.map(({id:key,x,y})=>live[key]&&<button key={'live-'+key} className="live-badge" style={{left:x,top:y-78}} title={live[key].name+' · '+live[key].when} onClick={()=>onLive?.(live[key].set)}><Radio size={14}/><span className="live-badge-tag">LIVE</span><span className="live-badge-name">{live[key].name}</span></button>)}</div>
 {ready&&!edit&&<div className="float framing" role="group" aria-label="Încadrare hartă">
 {['Zonă','Teren','Festival'].map((name,i)=>{
   const Symbol=[Fold,Scan,LocateFixed][i]
   return <button key={name} title={['Vezi împrejurimile','Vezi tot terenul','Vezi scenele în 3D'][i]} aria-pressed={name===area} onClick={()=>frame(name)}><Symbol size={15}/>{name}</button>
 })}
 </div>}
 {samples&&<button className="float photo-legend" aria-pressed={showPhotos} onClick={()=>setShowPhotos(v=>!v)}
  title={showPhotos?'Ascunde densitatea din imagini':'Arată densitatea din imagini'}>
  <span>Densitate din imagini · simulare {showPhotos?<Eye size={16}/>:<EyeOff size={16}/>}</span>
  {showPhotos&&<span className="photo-scale">{densityLabels.map((label,i)=><span key={label}><i style={{background:densityColors[i]}}/>{label}</span>)}</span>}
 </button>}
 <span ref={tip} hidden className="tooltip"/>
 {!aside&&<Btn label="Deschide panoul" className="float opener" onClick={()=>setAside(true)}><PanelLeftOpen/></Btn>}
 <div className="float modes"><button className={!mode?'active':''} onClick={()=>angle(false)}><Fold/>2D</button><button className={mode?'active':''} onClick={()=>angle(true)}><Box/>3D</button></div>
 <div className="tools">
 <Btn label="Orientează spre nord" className="float north" onClick={()=>map.current.resetNorth()}><svg ref={compass} viewBox="0 0 32 32"><path fill="#ff6fba" d="M16 1 24 19 16 15 8 19Z"/><path fill="#454352" d="M16 31 8 19 16 15 24 19Z"/></svg></Btn>
 <div className="float zoom"><Btn label="Apropie" onClick={()=>map.current.zoomIn()}><Plus/></Btn><Btn label="Depărtează" onClick={()=>map.current.zoomOut()}><Minus/></Btn></div>
 <Btn className="float" label="Centrează festivalul" onClick={()=>resetView()}><LocateFixed/></Btn>
 <Btn className="float" label="Arată tot terenul" onClick={()=>resetView(true)}><Scan/></Btn>
 <Btn className="float" label={expanded?'Ieși din ecran complet':'Ecran complet'} onClick={()=>{setExpanded(!expanded);setAside(expanded&&window.innerWidth>740)}}>{expanded?<Minimize/>:<Maximize/>}</Btn></div>
 {tool?<div className="float instruction"><MousePointer2/>{action}<Btn label="Anulează plasarea" onClick={()=>setTool('')}><X/></Btn></div>:edit&&<div className="float instruction"><MousePointer2/>Selectează un element sau adaugă unul din panou.</div>}
 {bad&&base!=='Plan'&&<button className="float offline" onClick={()=>setBackground('Plan')}>{bad} · Treci la plan</button>}
 {!aside&&<BackgroundPicker failed={bad}/>}
 {fail&&!bad&&<Credit base={base}/>}
 </section>
 </main>
 <input hidden ref={file} type="file" accept={formats} onChange={upload}/>
 {msg&&<div role="status" className="toast float">{msg}</div>}
 {popup&&<div className="backdrop" onClick={()=>setPopup('')}><div className="dialog" role="dialog" onClick={e=>e.stopPropagation()}>
 <Btn label="Închide" className="close" onClick={()=>setPopup('')}><X/></Btn>
 {popup==='help'?<><h3>Controlul hărții</h3><p>Trage pentru deplasare și folosește rotița pentru zoom. În 3D, trage cu butonul drept pentru rotire și înclinare.</p><p>Apasă pe o categorie ca să vezi lista sau pe pictograma ochi pentru a o ascunde. Folosește / pentru căutare.</p><p>În configurare, alege un tip și apasă pe hartă. Pentru mutare, selectează elementul, apasă Mută și indică poziția. Ctrl + Z anulează ultima modificare.</p><p>Planul se salvează în acest browser. Exportă GeoJSON pentru transfer. Înălțimile sunt orientative. Imaginile din satelit pot fi mai vechi decât amenajarea.</p></>:<>
 <h3>{popup==='delete'?'Ștergi elementul?':popup==='reset'?'Restabilești planul inițial?':'Renunți la modificări?'}</h3>
 <p>{popup==='delete'?title(active)+' va fi scos de pe hartă. Poți anula înainte de salvare.':popup==='reset'?'Planul curent va fi înlocuit cu cele 380 de elemente originale.':'Vei reveni la ultima versiune salvată.'}</p>
 <div className="pair"><button className="secondary" onClick={()=>setPopup('')}>Anulează</button><button className="danger" onClick={()=>{
   setPopup('')
   if(popup==='delete'){
     if(!inside(active))return
     commit({...plan,features:features.filter(f=>id(f)!==selected)})
     select(null)
   }else if(popup==='reset')load(initial)
   else end(false)
 }}>{popup==='delete'?'Șterge':popup==='reset'?'Restabilește':'Renunță'}</button></div></>}
 </div></div>}
 </div>
}
