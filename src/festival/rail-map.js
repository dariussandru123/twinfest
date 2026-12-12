import {person,silhouettes} from './people'
import {closedAt,interpolateQueue,walkMinutes} from './trains.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const between=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const cross=(x,y,u,v)=>x*v-y*u
// Project the marked footways onto the centre of the paired GIS rail edges.
// Do not guess a crossing at the gate when the track isn't on the plan.
export function railGeometry(shapes,gate){
 const shape=shapes.find(s=>s.type==='railway')
 if(!shape||!gate)return null
 const ring=shape.rings[0],n=(ring.length-1)/2
 if(shape.polygon&&!Number.isInteger(n))return null
 const axis=shape.polygon?ring.slice(0,n).map((p,i)=>between(p,ring[2*n-1-i],.5)):ring
 const segments=[]
 let total=0
 for(let i=1;i<axis.length;i++){
  const a=axis[i-1],b=axis[i],d=distance(a,b)
  if(d)segments.push({a,b,d,start:total})
  total+=d
 }
 if(!total)return null
 function at(m){
  const s=segments.find(v=>m<=v.start+v.d)??segments.at(-1)
  return between(s.a,s.b,(m-s.start)/s.d)
 }
 const locations=[],streets=new Map()
 for(const s of shapes){
  if(s.surface!=='alee')continue
  const road=s.rings[0],hits=[]
  for(const {a,b,d,start} of segments){
   const dx=b[0]-a[0],dy=b[1]-a[1]
   for(let j=1;j<road.length;j++){
    const [x,y]=road[j-1],ux=road[j][0]-x,uy=road[j][1]-y
    const det=cross(dx,dy,ux,uy)
    if(!det)continue
    const t=cross(x-a[0],y-a[1],ux,uy)/det,u=cross(x-a[0],y-a[1],dx,dy)/det
    if(t>=0&&t<1&&u>=0&&u<1)hits.push(start+d*t)
   }
  }
  hits.sort((a,b)=>a-b)
  for(let i=1;i<hits.length;i+=2){
   const m=(hits[i]+hits[i-1])/2
   locations.push(m)
   streets.set(m,road)
  }
 }
 if(!locations.length)return null
 const origin=locations.sort((a,b)=>distance(at(a),gate)-distance(at(b),gate))[0]
 const crossings=locations.filter(m=>Math.abs(m-origin)<32)
 const center=crossings.reduce((a,b)=>a+b)/crossings.length
 const approaches=crossings.map(m=>{
  const road=streets.get(m),mid=(a,b)=>between(road[a],road[b],.5)
  // Two mapped pavements have bends on the western approach and merge
  // on the east. Do not extrapolate straight through the bend.
  const west=road.length===7?[mid(0,3),mid(4,5)]:road.length===11?[mid(1,4),mid(0,5),mid(6,9)]:null
  const east=road.length===7?[mid(1,2)]:road.length===11?[mid(2,3)]:null
  if(!west||!east)return null
  const route=parkingPath(shapes,road,west,east,at(m),gate)
  const travel=(side,d,lat)=>{
   if(route){
    const path=side<0?route.outside:route.inside
    return path.sample(d,lat)
   }
   let a=at(m)
   const steps=side<0?west:east
   for(const b of steps){
    const len=distance(a,b)
    if(d<len){
     const [x,y]=between(a,b,d/len)
     return [x+lat*(a[1]-b[1])/len,y+lat*(b[0]-a[0])/len]
    }
    d-=len
    a=b
   }
   return a
  }
  travel.route=route
  return travel
 }).filter(Boolean)
 return {point:at(center),axis,approaches,parking:approaches.map(a=>a.route?.parking).filter(Boolean),along:t=>at(center+t),crossings:crossings.map(t=>t-center)}
}

export function paintRail(ctx,rail,view,result,minute,mode=0,approach){
 if(!rail)return
 const {scale,screen}=view,active=closedAt(result.barriers,minute)
 const at=t=>screen(rail.along(t))
 const line=(a,b,w,ink)=>{
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=w;ctx.strokeStyle=ink;ctx.stroke()
 }
 ctx.save()
 ctx.lineCap='butt'
 const color=active?'#ff6656':'#a2b3bf'
 for(let i=1;i<rail.axis.length;i++){
  const a=screen(rail.axis[i-1]),b=screen(rail.axis[i])
  line(a,b,Math.max(4,4.2*scale),color)
  line(a,b,Math.max(2,2.4*scale),'#222f38')
 }
 for(const m of rail.crossings){
  const a=at(m-6),b=at(m+6)
  line(a,b,Math.max(10,11*scale),active?'#ff614275':'#bfdaed36')
  if(!active)continue
  for(const sign of [-1,1]){
   const len=distance(a,b),dx=sign*(b[1]-a[1])*scale*4/len,dy=sign*(a[0]-b[0])*scale*4/len
   const c=[a[0]+dx,a[1]+dy],d=[b[0]+dx,b[1]+dy]
   line(c,d,4,'#ff453c')
   ctx.setLineDash([3,3]);line(c,d,2.5,'white');ctx.setLineDash([])
  }
 }
 if(mode!==2)paintApproach(ctx,rail,view,result,minute,approach)
 if(active)for(const train of active.trains){
  const shift=(minute-train.minute)*670
  if(Math.abs(shift)>605)continue
  for(let j=-3;j<=3;j++){
   const a=at(shift+j*17-7.8),b=at(shift+j*17+7.8)
   line(a,b,Math.max(6,scale*4),'#17232f')
   line(a,b,Math.max(4,scale*3),j===3?'#ffc656':'#f9fcff')
   line(a,b,Math.max(1,scale),'#df5343')
  }
 }
 ctx.restore()
}

// Cumulative flows identify the same people while they approach, wait and
// leave, including when seeking backwards. These are aggregate markers
// outside the venue, never added to its occupancy.
const schedules=new WeakMap()
function crossingSchedule(result){
 if(schedules.has(result))return schedules.get(result)
 const rows=[]
 for(const [side,demand,waiting] of [[-1,result.inbound,result.waiting],[1,result.outbound,result.outside]]){
  if(!demand)continue
  const cumulative=[]
  let total=0,cursor=0
  for(const n of demand){total+=n;cumulative.push(total)}
  const passed=cumulative.map((n,i)=>n-waiting[i])
  const minute=result.open+side*walkMinutes
  const unit=5
  let arrival=0
  for(let rank=unit/2;rank<total;rank+=unit){
   while(cumulative[arrival]<rank)arrival++
   while(cursor<passed.length&&passed[cursor]<rank)cursor++
   const timeAt=(list,i)=>{
    const start=list[i-1]??0
    return minute+i+(rank-start)/(list[i]-start)
   }
   const enter=timeAt(cumulative,arrival)
   let leave=cursor===passed.length?Infinity:timeAt(passed,cursor)
   // Reserve enough time for a party already released to clear the
   // final metres of the crossing before the next closure.
   const closure=result.barriers.find(r=>r.start>=leave&&r.start<leave+.23)
   if(closure)leave=closure.start-.23
   rows.push({side,enter,leave,rank:Math.floor(rank/unit),passed,minute,unit})
  }
 }
 rows.sort((a,b)=>a.enter-b.enter)
 schedules.set(result,rows)
 return rows
}

// Match the forecast's cumulative rail flow to whole festival parties.
// The gate booking is the source of truth for ID, size, lane and entry time.
// Passing a train can delay a party, never create another copy of it.
export function matchAdmissions(layout,result,tracks){
 const gate=layout.entrances?.find(g=>g.lane.gate===0)
 if(!gate?.rear||!layout.rail?.parking?.length||!result.inbound?.length)return null
 const passed=[],demand=[],rows=crossingSchedule(result).filter(p=>p.side>0)
 const admissions=result.frames.flatMap(f=>f.entryBuckets??[])
 const separate=layout.entrances.some(g=>g.lane.gate!==0&&g.lane.direction!=='reverse')
 const minute=result.open-walkMinutes
 let total=0,balance=0,index=0,cursor=0
 for(const [i,n] of result.inbound.entries()){
  total+=n
  demand.push(total)
  passed.push(total-result.waiting[i])
 }
 for(const track of tracks){
  if(track.parent!==null||track.stops[0].gate!==0)continue
  const offset=track.enter-result.open,i=Math.floor(offset)
  const before=passed[i-1]??0,flow=passed[i]-before
  if(!admissions[i]||!flow)continue
  const rear=gate.rear(track.stops[0].point)
  if(!rear)continue
  balance+=track.n*(separate?1:Math.min(1,flow/admissions[i]))
  if(balance<track.n/2)continue
  balance-=track.n
  const order=before+flow*(offset-i)
  while(cursor<demand.length-1&&demand[cursor]<order)cursor++
  const prior=demand[cursor-1]??0
  const enter=minute+cursor+(order-prior)/(demand[cursor]-prior)
  let leave=track.enter-walkMinutes
  const closure=result.barriers.find(r=>r.start>=leave&&r.start<leave+.23)
  if(closure)leave=closure.start-.23
  track.viaRail=true
  rows.push({enter,leave,rank:index++,passed,minute,side:-1,unit:track.n,id:track.id,
    order,rear,join:track.enter-1})
 }
 return rows.sort((a,b)=>a.enter-b.enter)
}

export function approachPoints(rail,result,t,schedule){
 if(!rail?.approaches.length)return []
 const count=rail.approaches.length,out=[]
 const stop=6.5
 for(const p of schedule??crossingSchedule(result)){
  if(p.enter>t+15)break
  if(p.leave<t-15||p.join<=t)continue
  const {side,enter,leave,rank,passed,minute,unit}=p
  const travel=rail.approaches[rank%count]
  const file=Math.floor(rank/count)%2
  // Both values are headcounts. A varying party size cannot be used as
  // a divisor for all the preceding visitors in the queue.
  const cleared=interpolateQueue(passed,t-minute)
  const lateral=(file?1.55:.5)+.18*Math.sin(rank*8.15)
  const order=p.order??(rank+.5)*unit
  const offset=(order-cleared)/(2*count*5)
  const back=1.6*Math.max(0,offset-.5)
  const route=travel.route
  // Meet the existing 90-second security queue at the rear of the entry lane.
  // Outbound parties have already left the festival headcount at the gate.
  const gateEnd=route?route.inside.length-(p.rear?24:side<0?39:0):31
  const path=route?.branches[Math.floor(rank/count)%route.branches.length]
  const westEnd=path?path.length-(rank*17%44):31
  const eastPace=side<0?(gateEnd+stop)/(p.rear?p.join-leave:walkMinutes-1.5):(gateEnd-stop)/walkMinutes
  const pace=57+rank%16
  let distance
  if(t>=leave){
    const dt=t-leave
    if(p.rear){
      // Clear the track first and then slow to the pace of the gate line.
      distance=dt<.23?stop-2*stop*dt/.23:-stop-(gateEnd-stop)*(dt-.23)/(p.join-leave-.23)
    }else distance=side<0?stop-dt*eastPace:stop-dt*pace
  }else{
    const speed=side<0?pace:eastPace
    distance=stop+Math.min((leave-t)*speed,Math.max(back,(enter-t)*speed))
  }
  const bank=distance<0?-side:side
  const limit=bank<0?westEnd:gateEnd
  if(Math.abs(distance)>limit)continue
  const shift=lateral*(distance<0?1:-1)
  let pos=bank<0&&path?path.sample(Math.abs(distance),shift):travel(bank,Math.abs(distance),shift)
  if(p.rear&&bank>0){
    const from=gateEnd-30
    if(-distance>from)pos=between(travel(1,from,shift),p.rear,(-distance-from)/30)
  }
  const waiting=t<leave&&leave-enter>.05&&distance<=stop+back+.25
  const fade=p.rear&&bank>0?1:Math.min(1,(limit-Math.abs(distance))/6)
  out.push({pos,waiting,fade,distance,side,rank,bank,unit,id:p.id,parking:route?.parking.id})
 }
 return out
}

// The crossing and car parks are on the same roads as the GIS polygons.
// Measure both banks from the railway axis so that a queue remains on its
// own pavement. The two parking branches use different level crossings.
function measured(line){
 let total=0
 const segments=[]
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],len=distance(a,b)
  if(len>0)segments.push({a,b,start:total,len})
  total+=len
 }
 function sample(d,lat){
  const {a,b,start,len}=segments.find(s=>s.start+s.len>=d)??segments.at(-1)
  const [x,y]=between(a,b,Math.min(1,Math.max(0,(d-start)/len)))
  return [x+lat*(a[1]-b[1])/len,y+lat*(b[0]-a[0])/len]
 }
 return {length:total,sample,line}
}

function parkingPath(shapes,road,west,east,origin,gate){
 const ids=new Map(shapes.map(s=>[s.id,s]))
 const branch=road.length===7?1:2
 const parking=ids.get('nib-40'+(branch+1)),link=ids.get('surf-166')?.rings[0]
 if(!parking||parking.type!=='parking'||!link||link.length<7||!ids.has('nib-156'))return
 const ring=parking.rings[0]
 if(ring.length<5)return
 const exit=branch===1?between(ring[0],ring[1],.55):between(ring[3],ring[0],.46)
 const path=branch===1?[origin,...west,between(link[2],link[5],.5),exit]:[origin,...west,exit]
 // The southern footway joins the northern one just east of the tracks.
 const merge=ids.get('surf-162')?.rings[0]
 if(!merge||merge.length<4)return
 const plaza=between(merge[1],merge[2],.5)
 // People approach the walkway from several rows of parked cars.
 const far=branch===1?[ring[2],ring[3]]:[ring[2],ring[1]]
 const branches=[.12,.5,.88].map((t,i)=>{
  const row=between(exit,between(...far,t),[.7,.84,.69][i])
  return measured([...path,row])
 })
 const outside=branches[1]
 const inside=measured([origin,...east,...(branch===2?[plaza]:[]),gate])
 return {outside,branches,inside,parking,branch}
}

export function paintParkingRoutes(ctx,rail,view){
 if(!rail)return
 ctx.save()
 ctx.lineJoin='round'
 for(const {route} of rail.approaches){
  if(!route)continue
  for(const {line} of [route.outside,route.inside]){
   ctx.beginPath()
   line.forEach((p,i)=>{const [x,y]=view.screen(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)})
   ctx.strokeStyle='#72d5c550'
   ctx.lineWidth=Math.max(4,4*view.scale)
   ctx.stroke()
   ctx.strokeStyle='#ade8ddac'
   ctx.lineWidth=1.1
   ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([])
  }
  ctx.strokeStyle='#ade8dd77'
  ctx.setLineDash([4,4])
  for(const path of route.branches){
   if(path===route.outside)continue
   ctx.beginPath()
   ctx.moveTo(...view.screen(path.line.at(-2)))
   ctx.lineTo(...view.screen(path.line.at(-1)))
   ctx.stroke()
  }
  ctx.setLineDash([])
 }
 ctx.restore()
}

export function parkingTraffic(rail,result,minute,placeId,schedule){
 const counts={inbound:0,outbound:0}
 for(const p of approachPoints(rail,result,minute,schedule)){
  if(p.parking===placeId)counts[p.side<0?'inbound':'outbound']+=p.unit
 }
 return counts
}

function paintApproach(ctx,rail,view,result,minute,approach){
 const height=Math.min(15,Math.max(7.4,view.scale*2.25))
 const groups=[[],[],[]]
 for(const p of approach??approachPoints(rail,result,minute)){
  if(p.id!=null)continue
  const [x,y]=view.screen(p.pos)
  if(x< -16||y< -16||x>view.width+16||y>view.height+16)continue
  const group=groups[p.waiting?2:p.side<0?0:1]
  const n=view.scale>4?5:view.scale>2?2+p.rank%2:1
  for(let i=0;i<n;i++){
   const angle=i*2.4+p.rank*1.7,r=Math.sqrt(i)*view.scale*.63
   const size=height*(.98+.09*Math.sin(p.rank*7+i))*Math.sqrt(p.fade)
   person(group,x+Math.cos(angle)*r,y+Math.sin(angle)*r*.78,size,p.rank+i,p.waiting?0:-p.side)
  }
 }
 groups.forEach((list,i)=>{
  ctx.fillStyle=['#e3f5ff','#b8d5fa','#ffcb63'][i]
  silhouettes(ctx,list,.96,minute)
 })
 ctx.globalAlpha=1
}
