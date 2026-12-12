import React,{useMemo,useRef,useState} from 'react'
import {ChevronDown,Maximize,Minus,Plus,Trash2,Undo2} from 'lucide-react'
import {Button,IconButton,useUI} from './ui'
import {center,kind,title} from '../geo'
import {uid} from './lineup'
import {twinGeometry} from './twin-geometry'
import {pedestrianLayout} from './pedestrians'
import {loadLanes,saveLanes,validateLanes} from './lanes'
import {defaultLanes} from './lane-plan'
import './lane-editor.css'

const same=(p,q)=>p[0]===q[0]&&p[1]===q[1]
const distance=([x,y],[a,b])=>Math.hypot(x-a,y-b)
const midpoint=([x,y],[a,b])=>[(x+a)/2,(y+b)/2]
const colors={stage:'#dd92c6',walkable:'#414a62',walkable_slow:'#203642',venue:'#3b425c',bar:'#a58267',exit:'#ffd584'}
const closed='#ff928b',selected='#ffe195',normal='#6be4cf'

// All occurrences of a junction share exactly the same metric coordinates.
function moveVertex(lanes,from,to){
 return lanes.map(l=>({...l,points:l.points.map(p=>same(p,from)?to:p)}))
}
function snap(nodes,point,radius,except){
 let best=point
 for(const p of nodes){
  if(except&&same(p,except))continue
  const d=distance(point,p)
  if(d<radius){best=p;radius=d}
 }
 return best
}
function extent(points){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
 return {x:(l+r)/2,y:(t+b)/2,size:Math.max(90,r-l,(b-t)*1.3)*1.2}
}
const Background=React.memo(function Background({geometry}){
 return <g pointerEvents="none">{geometry.shapes.map((s,i)=>
  <path key={i} d={s.rings.map(r=>'M'+r.join('L')+(s.polygon?'Z':'')).join(' ')}
   fill={s.polygon&&!s.boundary?colors[s.type]||'#575c73':'none'} fillRule="evenodd"
   stroke={s.type==='exit'?colors.exit:'#929eb957'} strokeWidth={s.type==='exit'?3:.7} vectorEffect="non-scaling-stroke"/>)}</g>
})

function LaneMap({geometry,lanes,active,choose,change,draft,add,junctions,labels}){
 const home=useMemo(()=>extent([...geometry.landmarks.filter(Boolean),...geometry.shapes.filter(s=>s.type==='exit').map(s=>s.base)]),[geometry])
 const [view,setView]=useState(home),[ghost,preview]=useState(null)
 const drag=useRef(null)
 const focus=lanes[active],locked=p=>lanes.some(l=>l.gate!=null&&same(l.points[0],p)||l.stage!=null&&same(l.points.at(-1),p))
 const unit=view.size/545
 const zoom=factor=>setView({...view,size:Math.min(home.size*1.5,Math.max(home.size/12,view.size*factor))})
 function start(e){
  if(e.button!==0||drag.current)return
  const svg=e.currentTarget,inv=svg.getScreenCTM().inverse()
  const world=ev=>{
   const p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(inv)
   return [p.x,p.y]
  }
  const {lane,vertex,insert}=e.target.dataset
  const from=vertex!=null?focus.points[+vertex]:null
  if(from&&locked(from))return
  svg.setPointerCapture(e.pointerId)
  drag.current={id:e.pointerId,world,scale:inv.a,anchor:world(e),view,lane,from,insert}
 }
 function move(e,up=false){
  const state=drag.current
  if(!state||e.pointerId!==state.id)return
  const {world,anchor,scale,view:original,from,lane,insert}=state
  const point=world(e)
  state.moved||=distance(point,anchor)>3*scale
  if(state.moved){
   if(from){
    const to=snap(junctions,point,8*scale,from)
    if(up)change(moveVertex(lanes,from,to))
    else preview({from,to})
   }else setView({...original,x:original.x+anchor[0]-point[0],y:original.y+anchor[1]-point[1]})
  }else if(up){
   if(draft)add(snap(junctions,point,12*scale))
   else if(insert!=null){
    const points=focus.points.slice(),i=+insert
    points.splice(i,0,midpoint(points[i-1],points[i]))
    change(lanes.map(l=>l===focus?{...l,points}:l))
   }else if(lane!=null)choose(+lane)
  }
  if(up)cancel()
 }
 function cancel(){drag.current=null;preview(null)}
 const shown=ghost?moveVertex(lanes,ghost.from,ghost.to):lanes
 const nodes=draft?junctions:shown[active].points
 return <div className="lane-preview">
  <svg className="lane-map" role="group" aria-label="Plan GIS al traseelor pietonale" data-drawing={!!draft}
   viewBox={[view.x-view.size/2,view.y-view.size/2.6,view.size,view.size/1.3].join(' ')}
   onPointerDown={start} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)}
   onLostPointerCapture={cancel} onPointerCancel={cancel}>
   <Background geometry={geometry}/>
   {shown.map(({id,name,width,direction,points},i)=>{
    const color=direction==='closed'?closed:active===i&&!draft?selected:normal
    const reverse=direction==='reverse'
    return <g key={id} fill="none" stroke={color} strokeLinejoin="round" strokeLinecap="round">
     <polyline points={points.join(' ')} strokeOpacity=".24" strokeWidth={Math.min(+width||1,40)} pointerEvents="none"/>
     <polyline points={points.join(' ')} strokeDasharray={direction==='closed'?'6 5':undefined}
      strokeWidth={i===active?3:2} vectorEffect="non-scaling-stroke" pointerEvents="none"/>
     {(reverse||direction==='forward')&&points.slice(1).map((b,j)=>{
      const a=points[j]
      if(distance(a,b)<unit*12)return null
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI+(reverse?180:0)
      const mid=midpoint(a,b),pos=i===active&&distance(a,b)>=unit*27?midpoint(mid,reverse?a:b):mid
      return <path key={j} d="M-4 -4L1 0L-4 4" strokeWidth={2} transform={'translate('+pos+') rotate('+angle+') scale('+unit+')'} pointerEvents="none"/>
     })}
     <polyline data-lane={i} points={points.join(' ')} vectorEffect="non-scaling-stroke"
      stroke="transparent" strokeWidth="14" pointerEvents="stroke"><title>{name}</title></polyline>
    </g>
   })}
   {labels.map(({name,point:[x,y]},i)=>
    <text key={i} x={x} y={y-unit*13} fontSize={unit*13} fill="white" textAnchor="middle"
     stroke="#141927" strokeWidth={unit*4} paintOrder="stroke" pointerEvents="none">{name}</text>)}
   {!draft&&!ghost&&focus.points.length<100&&focus.points.slice(1).map((b,j)=>{
    const a=focus.points[j]
    if(distance(a,b)<unit*27)return null
    return <g key={j} transform={'translate('+midpoint(a,b)+') scale('+unit+')'}>
     <circle data-insert={j+1} r="6" fill="#141927" stroke={selected} strokeWidth="1.5" cursor="pointer">
      <title>Adaugă un punct</title>
     </circle>
     <path d="M-3 0H3M0-3V3" stroke={selected} strokeWidth="1.5" pointerEvents="none"/>
    </g>
   })}
   {nodes.map(([x,y],j)=>{
    const fixed=!draft&&locked([x,y])
    return <circle key={j} cx={x} cy={y} r={unit*(draft?3:5)} data-vertex={draft?undefined:j}
     fill={fixed?'#141927':'white'} stroke={draft?normal:selected} strokeWidth={unit*2} style={{cursor:fixed?'default':draft?'crosshair':'move'}}/>
   })}
   {draft&&<g pointerEvents="none"><polyline points={draft.join(' ')} fill="none" stroke={selected} strokeWidth={unit*3}/>
    {draft.map(([x,y],i)=><circle cx={x} cy={y} key={i} fill={selected} r={unit*4}/>)}</g>}
   {!draft&&[shown[active].points[0],shown[active].points.at(-1)].map(([x,y],i)=><text key={i} x={x+unit*8} y={y+unit*16}
    fontSize={unit*14} fontWeight="bold" fill={selected} stroke="#141927" strokeWidth={unit*4}
    paintOrder="stroke" pointerEvents="none">{i?'B':'A'}</text>)}
  </svg>
  <div className="lane-zoom">
   <IconButton label="Apropie" icon={Plus} onClick={()=>zoom(.67)}/>
   <IconButton label="Depărtează" icon={Minus} onClick={()=>zoom(1.5)}/>
   <IconButton label="Încadrează toate traseele" icon={Maximize} onClick={()=>setView(home)}/>
  </div>
  <div className="lane-key">{[[selected,'Selecție'],[normal,'Deschis'],[closed,'Închis']].map(([color,label])=>
   <span key={label}><i style={{background:color}}/>{label}</span>)}</div>
 </div>
}

function LaneForm({plan,geometry,initial}){
 const {notify,simDay,simulate}=useUI()
 const layout=useMemo(()=>pedestrianLayout(plan,geometry.project),[plan,geometry])
 const labels=useMemo(()=>plan.features.filter(f=>kind(f)==='stage'||kind(f)==='exit')
  .map(f=>({name:title(f),point:geometry.project(center(f))})),[plan,geometry])
 const [saved,remember]=useState(initial),[lanes,setLanes]=useState(initial),[active,choose]=useState(0)
 const [history,record]=useState([]),[draft,draw]=useState(null),[error,report]=useState('')
 const lane=lanes[active],dirty=lanes!==saved||!!draft
 // Side paths may meet the network at a gate's public junction, never
 // at the barrier or inside a closed entrance corridor.
 const junctions=lanes.flatMap(l=>l.gate==null?l.points:[l.points.at(-1)])
 function change(next,index=active){
  record([...history.slice(-39),{lanes,active}])
  setLanes(next);choose(index);report('');draw(null)
 }
 function update(key,value){
  change(lanes.map(l=>l===lane?{...l,[key]:value}:l))
 }
 function undo(){
  const last=history.at(-1)
  setLanes(last.lanes);choose(last.active);record(history.slice(0,-1));report('')
 }
 function add(point){
  if(!layout.walkable(...point))return report('Alege un punct pe o suprafață pietonală.')
  if(draft.length===0&&!junctions.some(p=>same(point,p)))return report('Începe de la un punct alb de pe o alee existentă.')
  if(draft.some(p=>same(point,p)))return report('Acest punct face deja parte din traseu.')
  if(draft.length>=100)return report('Poți marca maximum 100 de puncte pe o alee.')
  draw([...draft,point]);report('')
 }
 function finish(){
  if(!junctions.some(p=>same(draft.at(-1),p)))return report('Încheie traseul pe un punct alb de pe rețea.')
  change([...lanes,{id:uid(),name:'Alee nouă',width:5,direction:'both',points:draft}],lanes.length)
 }
 function save(){
  const next=lanes.map(l=>({...l,name:l.name.trim()}))
  const issue=validateLanes(next,layout)
  if(issue)return report(issue)
  const ok=saveLanes(plan,geometry,next)
  remember(next);setLanes(next);record([]);report('')
  notify(ok?'Traseele pietonale au fost salvate.':'Stocarea locală nu este disponibilă. Traseele se păstrează doar în sesiunea curentă.')
 }
 const gate=lane.gate!=null
 return <div className="lane-body">
  <LaneMap {...{geometry,lanes,active,choose,change,draft,add,junctions,labels}}/>
  <div className="lane-panel">
   {draft?<><strong>Desenează o alee</strong>
    <p>Începe și încheie pe punctele albe ale rețelei. Apasă pe hartă pentru a marca fiecare cotitură.</p>
    <div className="between"><span>{draft.length} puncte</span>
     <IconButton icon={Undo2} label="Elimină ultimul punct" disabled={!draft.length} onClick={()=>{draw(draft.slice(0,-1));report('')}}/></div>
    <div className="between wrap"><Button onClick={()=>{draw(null);report('')}}>Renunță</Button>
     <Button variant="primary" onClick={finish} disabled={draft.length<2}>Adaugă aleea</Button></div>
   </>:<>
    <div className="between wrap">
     <Button icon={Plus} disabled={lanes.length>=80} onClick={()=>{draw([]);report('')}}>Desenează alee</Button>
     <IconButton label="Anulează modificarea" icon={Undo2} disabled={!history.length} onClick={undo}/>
    </div>
    <label className="field">Traseu selectat<select value={active} onChange={e=>choose(+e.target.value)}>
     {lanes.map((l,i)=><option key={l.id} value={i}>{l.name||'Fără nume'}{l.direction==='closed'?' · închis':''}</option>)}
    </select></label>
    <label className="field">Denumire<input value={lane.name} maxLength={64} onChange={e=>update('name',e.target.value)}/></label>
    <div className="lane-pair">
     <label className="field">Lățime (m)<input type="number" min={1} max={40} step="any"
      value={lane.width||''} onChange={e=>update('width',+e.target.value)}/></label>
     <label className="field">{gate?'Acces poartă':'Sens de mers'}<select value={lane.direction} onChange={e=>update('direction',e.target.value)}>
      <option value="both">{gate?'Intrare și ieșire':'Ambele sensuri'}</option>
      <option value="forward">{gate?'Doar intrare':'A → B'}</option>
      <option value="reverse">{gate?'Doar ieșire':'B → A'}</option>
      <option value="closed">{gate?'Poartă închisă':'Alee închisă'}</option>
     </select></label>
    </div>
    <p>Trage punctele albe sau apasă pe + de pe traseu pentru a adăuga un punct. La intersecții, aleile conectate se mută împreună.</p>
    {!gate&&lane.stage==null&&lanes.length>1&&<button className="link row" onClick={()=>change(lanes.filter(l=>l!==lane),0)}><Trash2 size={15}/>Șterge aleea</button>}
   </>}
   {error&&<p role="alert" className="red">{error}</p>}
  </div>
  <div className="lane-bottom between wrap">
   <button className="link" disabled={!!draft} onClick={()=>change(defaultLanes(plan,geometry),0)}>Restabilește traseele inițiale</button>
   <div className="row wrap">
    {dirty?<small>Modificări nesalvate</small>:<button className="link" onClick={()=>simulate(simDay,null)}>Vezi simularea ↗</button>}
    <Button variant="primary" disabled={!dirty||!!draft} onClick={save}>Salvează traseele</Button>
   </div>
  </div>
 </div>
}

export function LaneEditor(){
 const {plan}=useUI()
 const [expanded,toggle]=useState(null)
 const geometry=useMemo(()=>twinGeometry(plan),[plan])
 const initial=useMemo(()=>loadLanes(plan,geometry),[plan,geometry])
 return <section className="settings-section lane-editor">
  <div className="between wrap">
   <div><h2>Trasee pietonale</h2><p>{initial.length?'Alege aleile și porțile pe care le folosește publicul în simulare.':'Planul importat folosește suprafețele pietonale din GIS. Editorul de alei este disponibil pe planul Nibiru.'}</p></div>
   {!!initial.length&&<Button icon={ChevronDown} aria-expanded={!!expanded} onClick={()=>toggle(!expanded)}>{expanded?'Restrânge':'Editează traseele'}</Button>}
  </div>
  {expanded!=null&&!!initial.length&&<div hidden={!expanded}><LaneForm {...{plan,geometry,initial}}/></div>}
 </section>
}
