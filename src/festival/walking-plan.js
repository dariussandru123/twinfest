import {weatherImpact} from './conditions'
import {isEvent,planningScore} from './lineup'
import {measure} from './lane-routing'
// A visit is one arrival, a stationary stay, and a walk to the next goal.
// Only actual walks have a velocity. There is no global movement quota.
const BAR=3,GATE=4,PATH=5,COMMON=6,OUTSIDE=7
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))

export function mix(key){
  let x=Math.imul(key^(key>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)/4294967296
}

// Keep stationary customers on the pedestrian side of the storefront.
export function atStand(layout,s,key){
  const point=s.spots?.length?s.spots[Math.floor(mix(key+55)*s.spots.length)]:
    layout.clearance?s.point:layout.nearby(s.point,null,3*Math.sqrt(mix(key+55)),key)
  return {point,name:s.name,placeId:s.placeId,kind:s.kind,node:s.node}
}

// Five-minute reservations are local to one simulated day. Avoid inviting
// multiple groups to a crowded counter if another is within walking range.
export function serviceDemand(){
  const load=new Map()
  function book(stop,start,end,n){
    if(!stop.placeId||!(end>start))return
    let bins=load.get(stop.placeId)
    if(!bins){bins=new Map();load.set(stop.placeId,bins)}
    for(let i=Math.floor(start/5);i*5<end;i++){
      const duration=Math.min(end,i*5+5)-Math.max(start,i*5)
      bins.set(i,(bins.get(i)||0)+n*duration/5)
    }
  }
  function expected(id,t){return load.get(id)?.get(Math.floor(t/5))||0}
  return {book,expected}
}

// Build the attraction field once per show and reuse it across groups.
// The entrance to each audience floor is the pedestrian reference point.
export function barProgram(layout,acts=[]){
  const bars=layout.byKind?.get('bar')??[]
  const sets=acts.flatMap(a=>{
    const floor=layout.graph?.stages[a.s]?.p
    if(!floor||isEvent(a))return []
    const appeal=((planningScore(a)??50)/100)**2
    const weights=new Map(bars.map(b=>[b,appeal*Math.exp(-(distance(b.point,floor)**2)/(2*58**2))]))
    return [{...a,appeal,weights}]
  })
  const cache=new Map()
  return minute=>{
    const t=Math.floor(minute)
    if(cache.has(t))return cache.get(t)
    const boost=new Map()
    let peak=0
    for(const a of sets){
      const f=Math.min(1,(t-a.start+15)/15,(a.end+10-t)/10)
      if(f<=0)continue
      peak=Math.max(peak,f*a.appeal)
      for(const [b,w] of a.weights)boost.set(b,Math.max(boost.get(b)||0,f*w))
    }
    const field={peak,boost}
    cache.set(t,field)
    return field
  }
}

export function barChoice(layout,bars,from,key,minute,previous){
  const field=layout.barProgram?.(minute)
  let best,cost=Infinity
  for(const [i,s] of bars.entries()){
    if(s.name===previous&&bars.length>1)continue
    const d=distance(from,s.point)
    const wait=layout.demand?.expected(s.placeId,minute+d/65)??0
    const pull=field?.boost.get(s)??0
    // A long queue still gives neighbouring counters an advantage.
    const score=.23*d+mix(key+i*127+14)*190+1.35*wait-345*pull
    if(score<cost){best=s;cost=score}
  }
  return atStand(layout,best??bars[0],key)
}

export function serviceStop(layout,from,key,minute,next,previous,initial=false){
  const services=layout.facilities??layout.services
  const hour=minute/60
  const r=mix(key+71)
  const meals=hour>=18&&hour<22
  const kind=r<.06?'toilet':r<.24?'bar':r<.43?'shop':r<(initial ? .61 : .49)?'topup':
    r<.51?'desk':r<(meals ? .85 : .77)?'food':'chill'
  const opening=minute<17*60
  const plazas=opening&&layout.meeting?.length?layout.meeting:layout.plazas
  if(plazas?.length&&(!services.length||mix(key+39)<(initial ? .4 : .38))){
    // Gather beside a junction, away from the fast centre of the aisle.
    // People disperse across the site before the stages are programmed.
    let chosen,cost=Infinity
    for(let i=0;i<7;i++){
      const s=plazas[Math.floor(mix(key+93*i)*plazas.length)]
      const d=distance(from,s.point)
      const score=Math.abs(d-(initial?175:120))+(next ? .35*distance(s.point,next) : 0)+mix(key+19*i+7)*125
      if(score<cost){chosen=s;cost=score}
    }
    return chosen
  }
  const bars=layout.byKind?.get('bar')
  if(bars?.length&&(kind==='bar'||kind==='chill'&&mix(key+22)<(layout.barProgram?.(minute)?.peak??0)))
    return barChoice(layout,bars,from,key,minute,previous)
  let selected,cost=Infinity
  // Sample the requested type across the entire site, independent of GIS
  // feature order. A food break should not turn into a nearby retail visit.
  const preferred=layout.byKind?.get(kind)
  const choices=preferred?.length?preferred:services
  const offset=Math.floor(mix(key+13)*choices.length)
  for(let i=0;i<Math.min(9,choices.length);i++){
    const s=choices[(offset+i)%choices.length]
    if(s.name===previous)continue
    const d=distance(from,s.point)
    const walk=next?distance(s.point,next):0
    const spur=s.approachMetres||0
    const expected=layout.demand?.expected(s.placeId,minute+d/65)??0
    const score=.45*Math.abs(d-(initial?125:65))+.35*walk+(s.kind===kind?0:68)
      +mix(key+i*127)*140+(opening?10:.25)*spur+expected*(opening?1.5:2.1)
    if(score<cost){selected=s;cost=score}
  }
  if(!selected){
    const spaces=layout.common
    return {point:spaces[Math.floor(mix(key)*spaces.length)]||from,name:'Spații comune',kind:'chill'}
  }
  return atStand(layout,selected,key)
}

function journey(layout,routing,a,b,id,pace,result){
  const t=b.initial||b.release?b.at:Math.max(a.at,b.at-distance(a.point,b.point)/pace)
  const leg=routing?routing.route(a,b,id,t):measure(layout.walk(a.point,b.point))
  const frame=result.frames[clamp(Math.round((t-result.open)/5),0,result.frames.length-1)]
  const {heat,wet}=weatherImpact(frame.weather)
  const slow=1+.25*wet+.16*heat
  const crowd=frame.zones.reduce((v,z)=>z.index===a.zone||z.index===b.zone||z.index===PATH?Math.max(v,z.v):v,0)
  const approach=1+Math.min(1,crowd/110)*Math.min(1,90/(leg.length||1))*.42
  leg.duration=leg.length*approach*slow*leg.delay/pace
  return leg
}

export function visitPlan(track,layout,result,routing){
  const pace=62+mix(track.id+141)*20
  const goals=track.stops
  const stops=[{...goals[0]}]
  const walk=(a,b)=>journey(layout,routing,a,b,track.id,pace,result)
  function commit(from,to,leg){
    from.depart=leg.length?Math.max(from.at,to.at-leg.duration):to.at
    if(leg.length&&(from.zone===GATE&&to.initial||to.junction))from.depart=from.at
    from.leg=leg
    stops.push(to)
  }
  for(let i=1;i<goals.length;i++){
    const goal=goals[i],next=goals[i+1]
    let from=stops.at(-1),to={...goal}
    let leg=walk(from,to)
    const scheduled=to.at
    if(next){
      const earliest=to.initial?from.at+leg.duration:to.release?Math.max(from.at,to.at)+leg.duration:Math.max(from.at+leg.duration,to.at)
      const stay=to.zone<3?2:1
      const onward=distance(to.point,next.point)/pace
      // Visits with insufficient time between shows can be skipped.
      if(earliest+stay+onward>next.at){
        if(next.split&&next.point===goal.point){
          const at=next.at
          Object.assign(next,from,{at,split:true,junction:false})
        }
        continue
      }
      to.at=earliest
    }
    // A scheduled exit is a hard deadline. Remove optional visits
    // backwards until there is enough time for the scheduled exit.
    if(!next){
      while(stops.length>1&&from.at+leg.duration>scheduled){
        stops.pop()
        from=stops.at(-1)
        leg=walk(from,to)
      }
    }
    if(from.zone===COMMON||from.zone===BAR){
      const seed=track.id*2857+Math.floor(from.at)*53
      let misses=0
      for(let j=0;to.at-from.at>Math.max(10,leg.duration+6)&&j<110&&(misses<5||to.at-from.at>30);j++){
        misses++
        const key=seed+j*157
        const stay=!from.placeId?4:from.kind==='chill'?14:from.kind==='food'?12:from.kind==='toilet'?4:7
        const leave=from.at+stay*(.65+mix(key+175))
        if(leave>to.at-4)break
        const s=serviceStop(layout,from.point,key,leave,to.point,from.name)
        const stop={...s,at:leave,zone:COMMON}
        const d=distance(from.point,stop.point)
        if(d<3||leave+3+d/pace>to.at)continue
        const out=walk(from,stop)
        if(out.duration>8||leave+out.duration+3+distance(stop.point,to.point)/pace>to.at)continue
        stop.at+=out.duration
        const onward=walk(stop,to)
        if(stop.at+3+onward.duration>to.at)continue
        misses=0
        commit(from,stop,out)
        from=stop;leg=onward
      }
    }
    if(to.split&&!to.junction&&from.at+leg.duration>to.at){
      // A family still on the way separates at the last stop they actually
      // reached. Children inherit that same address and time.
      Object.assign(goal,from,{at:scheduled,split:true,junction:false})
      to={...goal}
      leg=walk(from,to)
    }
    commit(from,to,leg)
  }
  for(let i=0;i<stops.length-1;i++){
    const s=stops[i]
    if(routing)routing.reserve(s.leg,s.depart,track.n)
    layout.demand?.book(s,s.at,s.depart,track.n)
    if(layout.clearance&&s.at<s.depart)s.space=layout.clearance(s.point)
    delete s.leg.edges
  }
  track.stops=stops
}

export function sampleParty(layout,track,t,p){
  const {stops}=track
  let i=track.cursor
  while(i>0&&stops[i].at>t)i--
  while(i<stops.length-2&&stops[i+1].at<=t)i++
  track.cursor=i
  const a=stops[i],b=stops[i+1]
  p.from=a.zone;p.to=b.zone===OUTSIDE?GATE:b.zone;p.lane=null
  p.placeId=a.placeId;p.nextPlaceId=b.placeId;p.current=a.name;p.destination=b.name;p.arrival=b.at;p.departure=a.depart
  p.x=a.point[0];p.y=a.point[1];p.zone=a.zone;p.space=a.space
  p.moving=p.travel=false
  p.vx=p.vy=0
  if(t<a.depart||b.at<=a.depart)return
  const route=a.leg
  const {path,lengths,length}=route
  if(!length)return
  const span=b.at-a.depart
  const f=clamp((t-a.depart)/span,0,1)
  // Smooth the first and last few metres of a walk, especially on the
  // approach to a stage. Intermediate vertices are traversed at equal speed.
  const ease=a.zone<3||b.zone<3 ? .45 : .2
  const d=length*f*(1-ease+ease*f*(3-2*f))
  const velocity=length/span*(1-ease+6*ease*f*(1-f))
  let j=1
  while(j<lengths.length-1&&lengths[j]<d)j++
  p.lane=route.lanes[j-1]??null
  const lengthHere=lengths[j]-lengths[j-1]||1
  const dx=(path[j][0]-path[j-1][0])/lengthHere
  const dy=(path[j][1]-path[j-1][1])/lengthHere
  p.x=path[j-1][0]+dx*(d-lengths[j-1])
  p.y=path[j-1][1]+dy*(d-lengths[j-1])
  p.vx=velocity*dx;p.vy=velocity*dy
  p.moving=true
  p.travel=!!p.lane||a.zone!==GATE||p.to!==GATE
  p.zone=p.travel?PATH:GATE
}
