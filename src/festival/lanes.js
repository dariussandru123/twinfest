import {defaultLanes} from './lane-plan'
import {makeEntrance} from './entrance'
import {barCapacity} from './locations'
import {anchors} from './plan'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const session=new Map()
const directions=['both','forward','reverse','closed']
// Projected metre coordinates are local to the specific version of the GIS.
function storageKey(plan,version=3){
  let hash=2166136261
  const source=JSON.stringify(plan.features.map(f=>[f.properties.id,f.properties.kind,f.geometry]))
  for(let i=0;i<source.length;i++)hash=Math.imul(hash^source.charCodeAt(i),16777619)
  return 'festival-lanes-v'+version+'-'+(hash>>>0).toString(36)
}
function shapeError(lanes){
  if(!Array.isArray(lanes)||!lanes.length||lanes.length>80)return 'Sunt necesare între 1 și 80 de trasee.'
  const ids=new Set()
  for(const l of lanes){
    if(!l||typeof l.id!=='string'||!l.id||ids.has(l.id)||typeof l.name!=='string'||!l.name.trim()||l.name.length>64)return 'Verifică numele și identificatorii traseelor.'
    ids.add(l.id)
    if(!directions.includes(l.direction)||!Number.isFinite(l.width)||l.width<1||l.width>40)return 'Verifică sensul și lățimea traseelor (1–40 m).'
    if(!Array.isArray(l.points)||l.points.length<2||l.points.length>100||l.points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))return 'Fiecare traseu trebuie să aibă între 2 și 100 de puncte.'
  }
  return ''
}
export function loadLanes(plan,geometry){
  const key=storageKey(plan)
  try{
    const saved=session.get(key)??localStorage.getItem(key)
    if(saved){
      const lanes=JSON.parse(saved)
      if(!shapeError(lanes))return lanes
    }
    // Reopen the second gate only on untouched legacy presets. A saved
    // change of width, direction, geometry or name remains an operator choice.
    const v2=localStorage.getItem(storageKey(plan,2))
    const lanes=JSON.parse(v2||localStorage.getItem(storageKey(plan,1)))
    if(!shapeError(lanes)){
      // Extend the original preset only. Leave hand-drawn networks intact.
      const current=defaultLanes(plan,geometry)
      const previous=current.filter(l=>!l.id.startsWith('market-')&&l.id!=='garden-route')
      const preset=v2?current:previous
      if(preset.length===lanes.length&&preset.every(l=>lanes.some(p=>p.id===l.id&&p.name===l.name&&p.width===l.width&&
        p.direction===(l.id==='entry-2'?'closed':l.direction)&&JSON.stringify(p.points)===JSON.stringify(l.points))))return current
      if(!v2&&previous.length===lanes.length&&previous.every(l=>lanes.some(p=>p.id===l.id&&JSON.stringify(p.points)===JSON.stringify(l.points)))){
        return lanes.concat(current.filter(l=>!previous.includes(l)))
      }
      return lanes
    }
  }catch{}
  return defaultLanes(plan,geometry)
}
export function saveLanes(plan,geometry,lanes){
  const key=storageKey(plan),value=JSON.stringify(lanes)
  session.set(key,value)
  try{localStorage.setItem(key,value);return true}catch{return false}
}

// Split each polyline at all of its vertices. Shared coordinates are the
// only junctions. Passing close to a parallel lane never enables a shortcut.
export function laneGraph(lanes){
  const nodes=[],edges=[],lookup=new Map(),gates=[],stages=[]
  function node(p){
    const key=p.join(',')
    if(!lookup.has(key)){
      const n={index:nodes.length,p,out:[],in:[],adjacent:new Set()}
      lookup.set(key,n)
      nodes.push(n)
    }
    return lookup.get(key)
  }
  for(const lane of lanes){
    const vs=lane.points.map(node)
    if(lane.stage!=null)stages[lane.stage]=vs.at(-1)
    if(lane.gate!=null)gates.push({lane,node:vs[0],junction:vs.at(-1)})
    if(lane.direction==='closed')continue
    for(let i=1;i<vs.length;i++){
      const a=vs[i-1],b=vs[i],d=distance(a.p,b.p)
      const edge={lane,d,index:edges.length,a,b}
      edges.push(edge)
      a.adjacent.add(b);b.adjacent.add(a)
      if(lane.gate==null)for(const v of [a,b])v.lane??=lane
      const add=(from,to,forward)=>{
        const arc={from,to,edge,forward}
        from.out.push(arc);to.in.push(arc)
      }
      if(lane.direction!=='reverse')add(a,b,true)
      if(lane.direction!=='forward')add(b,a,false)
    }
  }
  return {nodes,edges,gates,stages}
}
function reachable(root,back=false){
  const seen=new Set([root])
  for(const n of seen)for(const e of back?n.in:n.out)seen.add(back?e.from:e.to)
  return seen
}

export function validateLanes(lanes,layout){
  const error=shapeError(lanes)
  if(error)return error
  for(const l of lanes){
    for(let i=1;i<l.points.length;i++){
      const a=l.points[i-1],b=l.points[i]
      if(distance(a,b)<.05)return 'Două puncte se suprapun pe „'+l.name+'”.'
      if(l.direction!=='closed'&&layout.walk(a,b).length!==2)return 'Traseul „'+l.name+'” părăsește zona pietonală între punctele '+i+' și '+(i+1)+'.'
    }
  }
  const {gates,stages,nodes}=laneGraph(lanes)
  const root=stages.find(Boolean)
  if(!root)return 'Lipsește legătura spre scene.'
  const forward=reachable(root),back=reachable(root,true)
  if(stages.some(n=>!forward.has(n)||!back.has(n)))return 'Păstrează un drum între scene în ambele sensuri.'
  if(!gates.some(g=>['both','forward'].includes(g.lane.direction)&&back.has(g.node)))return 'Păstrează cel puțin o intrare spre scene.'
  if(!gates.some(g=>['both','reverse'].includes(g.lane.direction)&&forward.has(g.node)))return 'Păstrează cel puțin o ieșire dinspre scene.'
  for(const g of gates){
    if(g.node.out.length&&!back.has(g.node)||g.node.in.length&&!forward.has(g.node))return 'Verifică legătura dintre poartă și scene.'
  }
  if(nodes.some(n=>n.lane&&(!back.has(n)||!forward.has(n))))return 'Conectează fiecare alee deschisă la rețea, cu drum de intrare și ieșire.'
  return ''
}

// Distance to the edge of a live pedestrian corridor. Use the same
// widths as the painted ribbons, including the round ends at junctions.
function laneClearance(edges){
  const sections=edges.filter(e=>e.lane.direction!=='closed').map(({a,b,d,lane})=>{
    const [x,y]=a.p,dx=b.p[0]-x,dy=b.p[1]-y
    return {x,y,dx,dy,len2:d*d,r:lane.width/2}
  })
  return ([x,y])=>{
    let nearest=Infinity
    for(const s of sections){
      const u=x-s.x,v=y-s.y,limit=s.r+Math.min(nearest,10)
      if(Math.abs(u)>Math.abs(s.dx)+limit||Math.abs(v)>Math.abs(s.dy)+limit)continue
      const t=Math.max(0,Math.min(1,(u*s.dx+v*s.dy)/s.len2))
      const a=u-t*s.dx,b=v-t*s.dy
      nearest=Math.min(nearest,Math.sqrt(a*a+b*b)-s.r)
    }
    return nearest
  }
}

export function withLanes(plan,geometry,layout,lanes=loadLanes(plan,geometry)){
  if(!lanes.length||!layout.door)return layout
  const error=validateLanes(lanes,layout)
  if(error)return {...layout,laneError:error}
  const graph=laneGraph(lanes)
  const main=anchors(plan)[4]
  const doors=[main,...plan.features.filter(f=>f.properties.kind==='exit'&&f!==main)]
  const entrances=graph.gates.filter(g=>g.lane.direction!=='closed').map(g=>{
    const f=doors[g.lane.gate]
    return {...g,...makeEntrance(f,geometry.project,layout,g.lane.points[1]),name:f.properties.name||g.lane.name}
  })
  // Only short, visible spurs are allowed between a public destination and
  // the network. A visitor never uses a shop frontage as a through route.
  const stops=graph.nodes.filter(n=>n.lane)
  function access(point,max=Infinity){
    let best,d=max
    for(const n of stops){
      const q=distance(point,n.p)
      if(q<d&&layout.walk(point,n.p).length===2){d=q;best=n}
    }
    return best
  }
  const clearance=laneClearance(graph.edges)
  const facilities=[]
  for(const s of layout.services){
    let point=s.point,node=access(point,30)
    if(!node)for(const candidate of s.doors){
      node=access(candidate,38)
      if(node){point=candidate;break}
    }
    if(!node){
      let best=140
      for(const n of stops){
        if(distance(n.p,s.point)>best)continue
        const path=layout.walk(n.p,s.point)
        const d=path.reduce((sum,p,i)=>i?sum+distance(path[i-1],p):0,0)
        if(d>0&&d<best){best=d;node=n}
      }
    }
    if(!node)continue
    // Find a public frontage with room for a queue beside the through route.
    // Keep multiple real walkable positions so parties spread along the stand.
    const options=[]
    for(const origin of [point,...s.doors]){
      for(let j=0;j<20;j++){
        const p=j?layout.nearby(origin,null,.75+(j%5)*1.12,j*237):origin
        const space=clearance(p)
        if(space<1.6)continue
        const dist=distance(p,point)
        if(dist>12&&options.length)continue
        const path=layout.walk(node.p,p)
        if(!path.length)continue
        options.push({p,score:dist+2*(path.length-2)-Math.min(space,3)})
      }
      if(options.length>=12)break
    }
    options.sort((a,b)=>a.score-b.score)
    if(options.length)point=options[0].p
    const spots=options.map(o=>o.p).filter(p=>distance(point,p)<6&&layout.walk(point,p).length===2)
    const approach=layout.walk(node.p,point)
    const approachMetres=approach.reduce((m,p,i)=>i?m+distance(approach[i-1],p):0,0)
    facilities.push({...s,point,spots,node:node.index,approach,approachMetres})
  }
  const byKind=new Map()
  for(const s of facilities){
    if(!byKind.has(s.kind))byKind.set(s.kind,[])
    byKind.get(s.kind).push(s)
  }
  const plazas=[]
  for(const point of layout.common){
    const node=access(point,22)
    if(!node||distance(point,node.p)<3||distance(point,layout.door)<44)continue
    // Keep meeting points off the through lane, including the space in
    // the middle of long edges where distance to either node is large.
    if(clearance(point)<2.1)continue
    plazas.push({point,node:node.index,kind:'chill',name:'Punct de întâlnire · '+node.lane.name})
  }
  // An audience floor may overlap isolated pockets behind kiosks. Fill
  // the continuous space facing the stage from the end of its walkway.
  const seats=graph.stages.map((node,i)=>layout.audience(i).filter(point=>clearance(point)>=1.6&&layout.walk(node.p,point).length===2))
  const meeting=plazas.filter(s=>distance(s.point,graph.nodes[s.node].p)<10)
  return {...layout,lanes,graph,entrances,plazas,meeting,facilities,access,seats,clearance,byKind,barCapacity:barCapacity(geometry,byKind.get('bar')),rail:geometry.rail}
}
