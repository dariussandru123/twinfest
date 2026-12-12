export const placeKinds={bar:'Bar',food:'Mâncare',desk:'Servicii',shop:'Magazin',chill:'Relaxare',ride:'Atracție',
  topup:'Top-up',toilet:'Toalete',parking:'Parcare',medical:'Medical',other:'Alte locații'}

export function normalizeName(value){
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
}

// Staff counts are unknown. Use footprint and service type as scenario
// assumptions, with separate upper bounds for stands, bars and toilets.
// A single order serves several visitors. Payment desks and toilets
// process individual people. Values are minutes per order / party size.
const serviceMinutes={bar:.8/3,food:1.55/3,desk:1.1/2,topup:.6,shop:1.3/3,toilet:2,ride:1.2/4}
function servingPositions(kind,ring){
  let area=0
  for(let i=1;i<ring.length;i++)area+=ring[i-1][0]*ring[i][1]-ring[i-1][1]*ring[i][0]
  const max=kind==='bar'?12:kind==='toilet'?18:6
  return Math.min(max,Math.max(2,Math.round(Math.sqrt(Math.abs(area)/2)/(kind==='toilet'?1.5:3.6))))
}

// Estimated number served over a typical seven-minute bar visit.
export function barCapacity(geometry,bars){
  const ids=new Set(bars?.map(b=>b.placeId))
  const counters=geometry.shapes.reduce((sum,s)=>ids.has(s.id)&&s.polygon?sum+servingPositions('bar',s.rings[0]):sum,0)
  return Math.round(7*counters/serviceMinutes.bar)
}

export function collectPlaces(geometry,facilities){
  const stops=new Map(facilities.map(s=>[s.placeId,s]))
  const places=[],names=new Map()
  for(const s of geometry.shapes){
    const stop=stops.get(s.id)
    if(!s.polygon||!stop&&!['bar','service','obstacle','medical','toilet','parking'].includes(s.type))continue
    const ride=stop?.kind==='chill'&&!/art area|book zone|love beach|chill|lounge|basketball|padel court/i.test(stop.name)
    const kind=ride?'ride':stop?.kind||(['medical','parking'].includes(s.type)?s.type:'other')
    const name=stop?.name||s.name||placeKinds[kind]
    const ring=s.rings[0],period=serviceMinutes[kind]
    places.push({id:s.id,kind,name,ring,height:s.height,center:s.base,approach:stop?.approach,
      period,counters:period?servingPositions(kind,ring):0})
    names.set(name,(names.get(name)||0)+1)
  }
  const landmarks=geometry.shapes.filter(s=>s.type==='stage'||s.type==='exit')
  for(const p of places){
    if(names.get(p.name)>1){
      let nearest,distance=Infinity
      for(const s of landmarks){
        const d=Math.hypot(s.base[0]-p.center[0],s.base[1]-p.center[1])
        if(d<distance){nearest=s;distance=d}
      }
      if(nearest)p.nearby=Math.round(distance)+' m de '+nearest.name
    }
    p.label=p.nearby?p.name+' · '+p.nearby:p.name
    p.text=normalizeName([p.label,placeKinds[p.kind]].join(' '))
  }
  return places.sort((a,b)=>a.label.localeCompare(b.label,'ro',{numeric:true}))
}

// Batch per-location arrival and departure events once per day. Drain the
// workload between events and cap it at the people who are actually there.
// Seeking backwards produces the same result as playing through the day.
export function visitsByPlace(places,tracks){
  const events=new Map(places.map(p=>[p.id,[]]))
  for(const {n,stops} of tracks){
    for(let i=0;i<stops.length;i++){
      const s=stops[i],list=events.get(s.placeId)
      if(!list)continue
      const prev=stops[i-1]
      // A family can arrive at the stand and immediately split. Its
      // children own the stay, while the parent owns the incoming walk.
      if(prev?.depart<s.at&&prev.leg?.length!==0)list.push([prev.depart,0,n],[s.at,0,-n])
      if(s.depart>s.at)list.push([s.at,n,0],[s.depart,-n,0])
    }
  }
  for(const place of places){
    const list=events.get(place.id)
    list.sort((a,b)=>a[0]-b[0])
    let here=0,coming=0,pending=0,previous=0
    const rate=place.period?place.counters/place.period:0
    for(let i=0;i<list.length;){
      const t=list[i][0]
      let delta=0
      const first=i
      // If a group splits at a location, retain its place in line.
      while(i<list.length&&list[i][0]===t){
        delta+=list[i][1]
        coming+=list[i++][2]
      }
      here+=delta
      pending=Math.min(here,Math.max(0,pending-rate*(t-previous))+Math.max(0,delta))
      for(let j=first;j<i;j++)list[j]=[t,here,coming,pending]
      previous=t
    }
  }
  return events
}

export function estimateWait(place,events,t){
  const list=events.get(place.id)||[]
  let lo=0,hi=list.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(list[mid][0]<=t)lo=mid+1
    else hi=mid
  }
  const [at,here,coming,pending]=list[lo-1]||[t,0,0,0]
  if(!place.period)return {here,coming,queue:null,wait:null}
  const rate=place.counters/place.period
  const queue=Math.max(0,Math.ceil(pending-rate*(t-at))-place.counters)
  return {here,coming,queue,wait:Math.ceil(queue/rate)}
}

function contains(ring,x,y){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [u,v]=ring[i],[a,b]=ring[j]
    if((v>y)!==(b>y)&&x<u+(a-u)*(y-v)/(b-v))inside=!inside
  }
  return inside
}
export function projectPlaces(places,view){
  return places.map(p=>{
    const roof=p.ring.map(v=>view.screen(v,p.height)),base=p.ring.map(v=>view.screen(v))
    const [x,y]=view.screen(p.center,p.height)
    const xs=roof.map(v=>v[0]),ys=roof.map(v=>v[1])
    return {...p,x,y,base,roof,depth:view.screen(p.center)[1],left:Math.min(...xs),right:Math.max(...xs),
      top:Math.min(...ys),bottom:Math.max(...base.map(v=>v[1]))}
  }).sort((a,b)=>a.depth-b.depth)
}
export function hitPlace(projected,x,y){
  for(let j=projected.length-1;j>=0;j--){
    const p=projected[j]
    const {roof,base,left,right,top,bottom}=p
    if(x<left||x>right||y<top||y>bottom)continue
    if(contains(roof,x,y))return p
    for(let i=1;i<roof.length;i++){
      if(contains([base[i-1],roof[i-1],roof[i],base[i]],x,y))return p
    }
  }
  return null
}
