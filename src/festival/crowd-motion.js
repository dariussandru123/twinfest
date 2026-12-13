import {matchAdmissions} from './rail-map'
import {lanePressures} from './draw-lanes'
import {laneRouting} from './lane-routing'
import {intervalAt,occupancy as percentage} from './forecast'
import {visitPlan,sampleParty,serviceStop,barChoice,barProgram,serviceDemand,mix as random} from './walking-plan'

// The forecast counts people. A visible group carries a whole number of them
// until it either reaches the gate or divides into two smaller parties.
const BAR=3,GATE=4,PATH=5,COMMON=6,OUTSIDE=7
// A path is a means of getting somewhere, never a place to park a group.
const zones=[COMMON,BAR,0,1,2,GATE]

function itineraries(result,layout,places,unit){
  const tracks=[]
  const pools=places.map(()=>[])
  const counts=places.map(()=>0)
  const {door,nearby}=layout
  const gates=layout.entrances??[]
  const bars=(layout.facilities??layout.services??[]).filter(s=>s.kind==='bar')
  const inbound=gates.filter(g=>g.lane.direction!=='reverse')
  const outbound=gates.filter(g=>g.lane.direction!=='forward')
  const admissions=result.frames.flatMap(f=>f.entryBuckets??[])
  let remainder=0
  function gateStop(options,id,at,zone,n){
    if(!options.length)return {point:door,zone,at}
    let g=options[0]
    if(options.length>1){
      // A family crosses together. Carry the rounding error into the next
      // choice, never send a family through the closed crossing.
      const i=Math.floor(at-result.open)
      const passed=(result.inbound?.[i]??0)-(result.waiting?.[i]??0)+(result.waiting?.[i-1]??0)
      let main=random(id+813)<.65
      if(zone===GATE&&admissions[i]&&result.inbound?.length){
        const share=Math.max(0,Math.min(1,passed/admissions[i]))
        remainder+=share*n
        main=share>0&&(share===1||remainder>=n/2)
        if(main)remainder-=n
      }
      g=options.find(o=>o.lane.gate===(main?0:1))??g
    }
    return {point:g.crossing(id),node:g.node.index,gate:g.lane.gate,zone,name:g.name,at}
  }
  function group(n,stop,parent=null){
    const id=tracks.length
    const track={id,n,parent,enter:stop.at,exit:Infinity,stops:[stop],cursor:0}
    tracks.push(track)
    return track
  }
  function put(track,z){
    pools[z].push(track)
    counts[z]+=track.n
  }
  function divide(track,n,at,point){
    const prev=track.stops.at(-1)
    const stop={...prev,at,point,split:true,release:false}
    track.stops.push(stop)
    track.exit=at
    const a=group(n,stop,track.id),b=group(track.n-n,stop,track.id)
    track.children=[a.id,b.id]
    return [a,b]
  }
  // When part of a group leaves, both branches share the last stop.
  function take(pool,need,begin,deadline){
    const track=pool.pop()
    if(track.n<=need)return track
    const origin=track.stops.at(-1)
    const earliest=Math.max(origin.at,begin)
    // Separations happen at the family's current stop.
    const at=earliest+Math.max(.0001,(deadline-earliest)*(.07+.14*random(track.id+71)))
    const [leaving,staying]=divide(track,need,at,origin.point)
    pool.push(staying)
    return leaving
  }
  function admit(headcount,start,span,immediate=false,buckets){
    let arrived=0
    const early=Math.min(1,(start-result.open)/65)
    const scale=Math.max(1,unit*(.42+.58*early))
    while(arrived<headcount){
      const id=tracks.length
      // Frequent small parties at opening. Bigger cohorts arrive later
      // in the day. Their scheduled entry time is never rounded to a tick.
      const big=random(id+17)<.22
      const amount=big?1.8+random(id+101)*1.6:.3+random(id+89)*.92
      const n=Math.min(headcount-arrived,Math.max(1,Math.round(amount*scale)))
      let enter=start+span*(arrived+n/2)/headcount
      if(buckets?.length){
        let offset=arrived+n/2
        for(let i=0;i<buckets.length;i++){
          if(offset<buckets[i]){enter=start+i+offset/buckets[i];break}
          offset-=buckets[i]
        }
      }
      const initial=gateStop(inbound,id,enter,GATE,n)
      const parent=group(n,initial)
      arrived+=n
      if(immediate){put(parent,GATE);continue}
      const g=gates.find(g=>g.lane.gate===initial.gate)
      const length=g?.lane.points.reduce((d,p,i,list)=>i?d+Math.hypot(p[0]-list[i-1][0],p[1]-list[i-1][1]):0,0)??0
      const splitTime=enter+length/(47+random(id+37)*12)
      let parties=[parent]
      if(g&&big&&n>6&&splitTime<start+span-.15&&result.close-enter>20){
        // The entire cohort crosses together. Both daughters start at
        // the first junction, where their paths can actually fork.
        const junction=g.junction
        const point=nearby(junction.p,null,random(id+42)*1.8,id)
        const branch=Math.round(n*(.23+.46*random(id+21)))
        parties=divide(parent,branch,splitTime,point)
        Object.assign(parent.stops.at(-1),{node:junction.index,gate:null,name:'Prima intersecție',junction:true})
      }
      for(const party of parties){
        const source=party.stops.at(-1)
        const choice=serviceStop(layout,source.point,party.id*271+37,source.at,null,null,true)
        party.stops.push({...choice,at:source.at+.001,zone:COMMON,initial:true})
        layout.demand.book(choice,source.at+2,source.at+10,party.n)
        put(party,COMMON)
      }
    }
  }
  // Attendance forecasts serve as reservations. Once admitted to a floor a
  // group keeps its spot. The back rows empty before the first rows do.
  function destination(track,z,start,span){
    const source=track.stops.at(-1)
    const key=track.id*139+track.stops.length*313+z
    const earliest=Math.max(start,source.at)
    const at=earliest+(start+span-earliest)*(.015+.97*random(key+41))
    if(z===COMMON){
      const service=serviceStop(layout,source.point,key,at)
      track.stops.push({...service,zone:z,at,release:true})
      return
    }
    if(z===BAR&&bars.length){
      const choice=barChoice(layout,bars,source.point,key,at)
      layout.demand.book(choice,at,at+7,track.n)
      track.stops.push({...choice,zone:z,at})
      return
    }
    const candidates=places[z]
    const slot=pools[z].length
    let point
    if(z<3){
      // A dense audience can exceed the number of sample locations. Put
      // additional parties beside occupied spots, never on a building.
      point=candidates[slot%candidates.length]
      if(slot>=candidates.length){
        const offset=nearby(point,null,1.3+random(key),key)
        if(!layout.clearance||layout.clearance(offset)>=1.6)point=offset
      }
    }else point=candidates[Math.floor(random(key)*candidates.length)]||door
    track.stops.push({zone:z,point,at})
  }
  function send(track,z,start,span){
    if(z===GATE){put(track,GATE);return}
    const source=track.stops.at(-1)
    const earliest=Math.max(start,source.at)
    const by=start+span
    const n=track.n
    // Let parties travel together past the gate. More of them separate
    // when they set out for a show or leave a stage after a set.
    const threshold=source.zone===GATE?4.7:source.zone<3?1.45:1.9
    if(n>unit*(threshold+random(track.id+61))&&n>=3&&by-earliest>.8){
      const at=earliest+(by-earliest)*(.13+.14*random(track.id+31))
      const point=source.zone===GATE?nearby(source.point,places[z][0],Math.min((at-earliest)*21,15),track.id+31):source.point
      const part=Math.round(n*(.25+.5*random(track.id+53)))
      for(const child of divide(track,part,at,point))send(child,z,start,span)
      return
    }
    destination(track,z,start,span)
    put(track,z)
  }

  for(let i=1;i<result.frames.length;i++){
    const f=result.frames[i],start=result.frames[i-1].minute,span=f.minute-start
    const target=places.map(()=>0)
    // Reserve outgoing visitors. Their actual departure time is set by
    // walking distance to their exit, with no artificial wait at the gate.
    const expectedExit=result.frames[i+1]?.leaving||0
    target[GATE]=Math.min(f.total,expectedExit)
    let spare=f.total-target[GATE]
    for(const z of f.zones){
      if(z.index===GATE||z.index===PATH||!places[z.index].length)continue
      target[z.index]=Math.min(spare,z.n)
      spare-=target[z.index]
    }
    target[COMMON]=spare

    // In a very short event the same interval can include entry and exit.
    // Let these groups pass the gate first, then close it behind them.
    const immediate=Math.max(0,f.leaving-counts[GATE])
    if(immediate)admit(immediate,start,.35*span,true)
    pools[GATE].reverse()
    let left=0
    while(left<f.leaving){
      const gate=pools[GATE]
      const n=Math.min(gate.at(-1).n,f.leaving-left)
      const due=start+span*(left+n/2)/f.leaving
      const exit=Math.max(due,gate.at(-1).stops.at(-1).at+.001)
      const track=take(gate,n,start,exit)
      track.exit=exit
      track.stops.push(gateStop(outbound,track.id,exit,OUTSIDE))
      left+=n
      counts[GATE]-=n
    }
    pools[GATE].reverse()
    admit(f.entering-immediate,start,span,false,immediate?null:f.entryBuckets)

    // Prefer visitors who have already spent time at a public destination.
    const transfers=[]
    for(const z of zones){
      const pool=pools[z]
      if(z>=BAR)pool.reverse()
      while(counts[z]>target[z]){
        const track=take(pool,counts[z]-target[z],start,start+span*.45)
        counts[z]-=track.n
        transfers.push(track)
      }
      if(z>=BAR)pool.reverse()
    }
    for(const z of zones){
      while(counts[z]<target[z]){
        const track=take(transfers,target[z]-counts[z],start,start+span*.7)
        send(track,z,start,span)
      }
    }

  }
  return tracks
}

// An exit booking may split off part of a stationary family. On a longer
// diversion the family must part earlier, before the next forecast tick.
// Move the common boundary, never the positions or the gate crossing.
function allowExitTime(tracks){
  // Process parents before their descendants. If a sibling also exits it
  // can make use of the earlier split selected by its travelling companion.
  for(const track of tracks){
    const first=track.stops[0]
    if(track.parent==null||track.children||track.stops.length!==2)continue
    const parent=tracks[track.parent],previous=parent.stops.at(-2)
    if(first.junction)continue
    const t=Math.max(previous.at+previous.leg.duration+.001,track.exit-first.leg.duration)
    if(t>=track.enter)continue
    parent.exit=parent.stops.at(-1).at=t
    previous.depart=t-previous.leg.duration
    for(const id of parent.children){
      const child=tracks[id]
      child.enter=child.stops[0].at=t
    }
  }
  for(const track of tracks){
    if(!track.children&&track.stops.length===2){
      const first=track.stops[0]
      first.depart=Math.max(first.at,track.exit-first.leg.duration)
    }
  }
}

export function crowdMotion(result,layout){
  if(!layout?.door||!layout.connected(GATE))return null
  const places=layout.clouds.map((cloud,i)=>{
    if(!layout.connected(i))return []
    const floor=layout.seats?.[i]?.length?layout.seats[i]:layout.audience(i)
    return i<3&&floor.length?floor:cloud
  })
  places.push(layout.common.length?layout.common:places[PATH].length?places[PATH]:places[GATE])
  // A later weather change must not regroup the people already on site.
  const size=Math.max(1,(result.plannedAttendance??result.attendance)/4800)
  // First reserve provisional opening visits, then replace these estimates
  // with actual start and departure times as full itineraries are assigned.
  const dayLayout={...layout,barProgram:barProgram(layout,result.acts),demand:serviceDemand()}
  const tracks=itineraries(result,{...dayLayout,demand:serviceDemand()},places,size)
  const routing=layout.graph?laneRouting(layout):null
  for(const track of tracks)visitPlan(track,dayLayout,result,routing)
  allowExitTime(tracks)
  const railSchedule=matchAdmissions(layout,result,tracks)
  const queues=(layout.entrances??[]).map(g=>{
    const people=tracks.filter(t=>t.parent===null&&t.stops[0].gate===g.lane.gate).sort((a,b)=>a.enter-b.enter)
    return t=>g.queue(people,t,result.open)
  })
  const waiting=t=>queues.flatMap(queue=>queue(t))
  const buffer=tracks.map(({id,n})=>({id,n}))
  // Only test groups whose lifetimes intersect the current time interval.
  const active=result.frames.map(()=>[])
  for(const track of tracks){
    const first=Math.floor((track.enter-result.open)/5)
    for(let i=first;i<active.length&&result.frames[i].minute<track.exit;i++)active[i].push(track)
  }
  const occupancy=Array(6).fill(0)
  function sample(minute){
    const {a,b,t,f}=intervalAt(result,minute)
    for(let k=0;k<a.zones.length;k++){
      const z=a.zones[k]
      occupancy[z.index]=(z.n+(b.zones[k].n-z.n)*f)*100/z.cap
    }
    const points=[]
    for(const track of active[Math.floor((t-result.open)/5)]){
      if(track.enter>t||track.exit<=t)continue
      const point=buffer[track.id]
      sampleParty(layout,track,t,point)
      points.push(point)
    }
    return {points,queue:waiting(t),occupancy,size}
  }
  // Count visits from the same clock as the canvas, without touching its
  // mutable point buffers. People en route are not counted at either end.
  function activity(minute){
    const t=Math.max(result.open,Math.min(result.close,minute))
    const areas=places.map(()=>({here:0,incoming:0,outgoing:0}))
    let walking=0
    for(const track of active[Math.floor((t-result.open)/5)]){
      if(track.enter>t||track.exit<=t)continue
      let i=0
      const {stops,n}=track
      while(i<stops.length-2&&stops[i+1].at<=t)i++
      const a=stops[i],b=stops[i+1]
      if(t<a.depart){areas[a.zone].here+=n;continue}
      walking+=n
      areas[a.zone].outgoing+=n
      areas[b.zone===OUTSIDE?GATE:b.zone].incoming+=n
    }
    return {areas,walking,waiting:waiting(t).reduce((n,p)=>n+p.n,0)}
  }
  const barIds=new Set(layout.services?.filter(s=>s.kind==='bar').map(s=>s.placeId))
  const entries=layout.entrances??[]
  const gateIds=new Map(entries.map((g,i)=>[g.lane.id,i]))
  const width=entries.reduce((n,g)=>n+g.lane.width,0)
  // The forecast drives demand. The on-screen counter uses the actual
  // walking schedule, including its access times and detours.
  function countFrame(frame,includeLanes=false){
    const counts=Array(7).fill(0)
    const perGate=entries.map(()=>0)
    let total=0
    const {points}=sample(frame.minute)
    const pressure=lanePressures(layout.lanes,points)
    const central=pressure.find(l=>l.id==='central')
    for(const p of points){
      let z=p.zone
      if(gateIds.has(p.lane)){
        perGate[gateIds.get(p.lane)]+=p.n
        z=GATE
      }else if(z===PATH&&layout.lanes&&p.lane!=='central')z=COMMON
      else if(!p.travel&&p.placeId&&barIds.has(p.placeId))z=BAR
      counts[z]+=p.n
      total+=p.n
    }
    const zones=frame.zones.map(z=>{
      const n=counts[z.index]
      const name=z.index===BAR?"Baruri":z.index!==GATE||!gateIds.size?z.name:gateIds.size>1?'Porți de acces':layout.entrances[0].name
      if(z.index===PATH&&layout.lanes)return {...z,name:central?.name??z.name,n,v:central?.v??0,density:central?.peak??0,peakPoint:central?.point}
      const cap=z.index===BAR&&layout.barCapacity||z.cap
      return {...z,name,n,cap,v:percentage(n,cap)}
    })
    const gate=zones.find(z=>z.index===GATE)
    const gates=gate?entries.map((g,i)=>{
      const n=perGate[i],cap=Math.max(1,Math.round(gate.cap*g.lane.width/width))
      return {index:i===0?GATE:8,name:g.name,n,cap,v:percentage(n,cap),gate:g.lane.gate}
    }):[]
    const hot=includeLanes?pressure.filter(l=>l.id!=='central'&&l.sustained>=80):[]
    return {...frame,zones,total,hot,gates,lanePeaks:includeLanes?pressure:undefined}
  }
  return {sample,activity,countFrame,tracks,railSchedule,size,lanes:layout.lanes,walkable:layout.walkable}
}
