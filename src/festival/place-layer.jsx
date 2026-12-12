import React,{useMemo} from 'react'
import {Star,Car,Clock3,ShoppingBag,Search,Store,Utensils,Ticket,Martini,X,Users,Armchair,MapPin,ChevronLeft,Plus} from 'lucide-react'
import {normalizeName,placeKinds,estimateWait} from './locations'
import {isEvent,planningScore} from './lineup'
import {parkingTraffic} from './rail-map'
import './places.css'

const icons={ride:Star,bar:Martini,shop:ShoppingBag,desk:Store,topup:Ticket,food:Utensils,parking:Car,chill:Armchair,toilet:Users,medical:Plus}
function PlaceIcon({kind,size=15}){
  const Icon=icons[kind]||MapPin
  return <Icon size={size} aria-hidden="true"/>
}
function Minutes({value,kind}){
  if(kind==='chill')return <span className="pl-minutes">Liber</span>
  if(value==null)return null
  return <span className="pl-minutes" data-busy={value>=10}>{value} min</span>
}
const filters=[['','Toate'],['bar','Baruri'],['food','Mâncare'],['topup','Top-up'],['shop','Magazine'],['desk','Servicii'],['toilet','Toalete'],['parking','Parcări'],['ride','Atracții'],['chill','Relaxare'],['medical','Medical'],['other','Altele']]

function Directory({places,filter,change,select,close,stats}){
  const {kind,query,order='wait'}=filter
  const list=useMemo(()=>{
    const terms=normalizeName(query).split(/\s+/)
    return places.filter(p=>(!kind||p.kind===kind)&&terms.every(t=>p.text.includes(t)))
  },[places,kind,query])
  const sorted=list.slice().sort((a,b)=>{
    if(order==='name')return 0
    const x=stats(a),y=stats(b)
    return (y[order]??-1)-(x[order]??-1)||y.here-x.here||y.coming-x.coming
  })
  return <section className="pl-directory pl-window" aria-label="Caută locații">
    <div className="pl-head"><strong>Locații <small>{list.length}</small></strong><button type="button" onClick={close} aria-label="Închide lista"><X size={17}/></button></div>
    <div className="pl-filters">
      <label><Search size={15}/><input autoFocus type="search" value={query} placeholder="Caută pe hartă" aria-label="Numele locației" onChange={e=>change({...filter,query:e.target.value})}/></label>
      <select aria-label="Tipul locației" value={kind} onChange={e=>change({...filter,kind:e.target.value})}>
        {filters.map(([k,label])=><option key={k} value={k}>{label}</option>)}
      </select>
    </div>
    <div className="pl-columns">
      {[['name','Locație'],['here','Clienți'],['wait','Așteptare']].map(([key,title])=>
        <button type="button" key={key} aria-pressed={order===key} onClick={()=>change({...filter,order:key})}>
          {title}{order===key&&(key==='name'?' ↑':' ↓')}
        </button>)}
    </div>
    <div className="pl-rows">
      {sorted.map(p=>{
        const {here,coming,wait}=stats(p)
        return <button type="button" key={p.id} onClick={()=>select(p)} data-location={p.id}>
          <span className="pl-name"><PlaceIcon kind={p.kind}/><span>{p.label}{coming>0&&<small>{coming} pe drum</small>}</span></span>
          <span className="pl-count">{wait!=null||p.kind==='chill'?here:'—'}</span>
          {wait==null&&p.kind!=='chill'?<span>—</span>:<Minutes kind={p.kind} value={wait}/>}
        </button>
      })}
      {!list.length&&<p>Nicio locație găsită.</p>}
    </div>
    <footer><Clock3 size={13}/> Așteptare estimată la ora simulată</footer>
  </section>
}

function Details({place,close,back,stats,traffic,concert}){
  const {here,coming,wait,queue}=stats(place)
  return <section className="pl-detail pl-window" aria-label="Detalii locație">
    <div className="pl-head">
      <button type="button" onClick={back}><ChevronLeft size={15}/> Locații</button>
      <button type="button" onClick={close} aria-label="Închide detaliile"><X size={17}/></button>
    </div>
    <div className="pl-body">
      <small><PlaceIcon kind={place.kind}/>{placeKinds[place.kind]}</small>
      <h3>{place.label}</h3>
      {concert&&<p className="pl-live">{concert.name} · Live<br/>{concert.stage} · Popularitate {planningScore(concert)??50}/100</p>}
      {place.kind==='chill'&&<div className="pl-wait">Acces liber</div>}
      {wait!=null&&<div className="pl-wait"><Clock3 size={17}/> Așteptare estimată <Minutes value={wait}/></div>}
      {place.kind==='parking'?traffic?<dl>
        <div><dt>Spre festival</dt><dd>{traffic.inbound}</dd></div>
        <div><dt>Spre parcare</dt><dd>{traffic.outbound}</dd></div>
      </dl>:<p>Parcare fără traseu pietonal simulat.</p>:
       place.kind==='other'||place.kind==='medical'?<p>Această locație nu are o coadă simulată.</p>:
       <dl>
        <div><dt>{place.kind==='bar'||place.kind==='food'||place.kind==='shop'?'Clienți':'La locație'}</dt><dd>{here}</dd></div>
        {queue!=null&&<div><dt>Din care la coadă</dt><dd>{queue}</dd></div>}
        <div><dt>Pe drum</dt><dd>{coming}</dd></div>
       </dl>}
    </div>
  </section>
}

// Prefer active service points in crowded areas. Icons occupy the roof,
// while all unlabelled buildings stay clickable at any zoom.
function pinLayout(projected,view,labels,rail,parking,selected,stats){
  const {width:w,height:h,scale}=view
  const pins=[]
  const reserved=labels.map(b=>({l:b.left-6,r:b.left+b.width+6,t:b.top-b.extra-6,b:b.top+34}))
  if(rail)reserved.push({l:rail[0]-24,r:rail[0]+24,t:rail[1]-26,b:rail[1]+24})
  if(selected){
    reserved.push({l:selected.left-10,r:selected.right+10,t:selected.top-10,b:selected.bottom+12})
    reserved.push(w>655?{l:w-338,r:w-50,t:54,b:355}:{l:0,r:343,t:h-235,b:h})
  }
  const priority=p=>{
    const {wait,here}=stats(p)
    const vendor=p.kind==='food'||p.kind==='bar'
    if(p.kind==='parking')return 12
    if(wait>0)return vendor?9+Math.min(wait,60)/40:7
    if(here>0)return vendor?8:6
    return p.kind==='medical'?3:vendor?2:1
  }
  const visible=projected.filter(p=>p.x>0&&p.x<w&&p.y>0&&p.y<h&&p.kind!=='other'&&(!parking||p.kind==='parking'))
  visible.sort((a,b)=>priority(b)-priority(a)||(b.right-b.left)-(a.right-a.left))
  for(const p of visible){
    const {x,y}=p
    const {here,wait}=stats(p)
    const active=here>0&&wait!=null
    const detail=p.kind==='parking'||active||scale>4.5
    const named=scale>4.5||p.kind==='parking'||scale>2.65&&p.kind==='bar'
    const width=named?Math.min(205,36+p.name.length*6+(p.period&&detail?46:0)+(active?35:0)):active?105:26
    const l=x-width/2,r=x+width/2,t=y-14,b=y+14
    if(l<6||r>w-6||t<(w<545?99:59)||b>h-53||r>w-57&&Math.abs(y-h/2)<94)continue
    if(reserved.some(box=>r>box.l&&l<box.r&&t<box.b&&b>box.t))continue
    pins.push({place:p,named,detail,width})
    const gap=scale>4?9:scale>2?24:active?32:53
    reserved.push({l:l-gap,r:r+gap,t:t-gap*.72,b:b+gap*.72})
    if(pins.length>=Math.max(6,Math.floor(w*h/(scale>4?19000:scale>2?35000:60000))))break
  }
  return pins
}

export function PlaceLayer({stages,projected,places,visits,minute,view,labels,rail,track,result,schedule,selected,hovered,select,close,filter,change,open,parking,showParking}){
  const values=useMemo(()=>new Map(places.map(p=>[p.id,estimateWait(p,visits,minute)])),[places,visits,minute])
  const stats=p=>values.get(p.id)
  const target=projected.find(p=>p.id===(hovered||selected))
  const chosen=projected.find(p=>p.id===selected)
  const traffic=chosen?.kind==='parking'&&track?.parking.some(p=>p.id===chosen.id)?parkingTraffic(track,result,minute,chosen.id,schedule):null
  const concert=chosen?.kind==='bar'&&stages&&result.acts.find(a=>{
    const p=stages[a.s]?.p
    return p&&!isEvent(a)&&a.start<=minute&&minute<a.end&&Math.hypot(p[0]-chosen.center[0],p[1]-chosen.center[1])<=90
  })
  const pins=pinLayout(projected,view,labels,rail,parking,chosen,stats)
  return <>
    {chosen?.approach&&<svg className="pl-spot" width="100%" height="100%" viewBox={'0 0 '+view.width+' '+view.height} preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" strokeDasharray="5 6" points={chosen.approach.map(p=>view.screen(p).join(',')).join(' ')}/>
    </svg>}
    {[chosen,target!==chosen&&target].map(p=>p&&<svg key={p.id} className="pl-spot" width="100%" height="100%" viewBox={'0 0 '+view.width+' '+view.height} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={p.roof.map(v=>v.join(',')).join(' ')}/>
    </svg>)}
    <div className="pl-tools">
      <button type="button" aria-expanded={!!filter} onClick={()=>filter?close():open()}><Search size={15}/>Locații</button>
      {places.some(p=>p.kind==='parking')&&<button type="button" aria-pressed={!!parking} onClick={showParking}><Car size={16}/>Parcări</button>}
    </div>
    {!filter&&pins.map(({place:p,named,detail,width})=>{
      const {here,wait}=stats(p)
      const active=here>0&&wait!=null
      const title=active?p.label+' · '+here+' clienți · '+wait+' min de așteptare':p.label
      return <button type="button" key={p.id} className="pl-pin" data-kind={p.kind} data-queue={wait>0}
        title={title} aria-label={title} style={{left:p.x,top:p.y,width}} onClick={()=>select(p)}>
        <PlaceIcon kind={p.kind} size={14}/>{named&&<span>{p.name}</span>}
        {active&&<b className="pl-present"><Users size={11}/>{here}</b>}
        {detail&&<Minutes kind={p.kind} value={wait}/>}
      </button>
    })}
    {target&&target.id===hovered&&!filter&&hovered!==selected&&<div className="pl-tip" style={{left:Math.max(8,Math.min(view.width-226,target.x-80)),top:Math.max(8,target.top-40)}}>
      <span>{target.label}</span>
      {stats(target).here>0&&<b className="pl-present"><Users size={12}/>{stats(target).here}</b>}
      <Minutes value={stats(target).wait}/>
    </div>}
    {filter&&<Directory filter={filter} places={places} stats={stats} select={select} close={close} change={change}/>}
    {chosen&&!filter&&<Details concert={concert&&{...concert,stage:result.frames[0].zones.find(z=>z.index===concert.s)?.name}} traffic={traffic} place={chosen} stats={stats} close={close} back={()=>open(true)}/>}
  </>
}
