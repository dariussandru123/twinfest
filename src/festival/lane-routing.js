// A reverse Dijkstra tree gives everyone bound for the same destination
// the same next turn, until another corridor becomes faster. Keep the
// chosen polyline on the visit so a seek cannot reroute a party mid-walk.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function tree(nodes,goal,cost){
  const best=new Float64Array(nodes.length).fill(Infinity)
  const next=Array(nodes.length)
  best[goal.index]=0
  const queue=[goal]
  while(queue.length){
    let j=0
    for(let i=1;i<queue.length;i++)if(best[queue[i].index]<best[queue[j].index])j=i
    const n=queue[j]
    queue[j]=queue.at(-1);queue.pop()
    for(const arc of n.in){
      const k=arc.from.index,d=best[n.index]+cost(arc.edge)
      if(d<best[k]){
        if(!isFinite(best[k]))queue.push(arc.from)
        best[k]=d;next[k]=arc
      }
    }
  }
  return next
}

// Make a family of parallel tracks for each direction. At a bend we
// offset along the bisector. Constrict the strip near a wall or junction.
function stripes(layout){
  const {nodes}=layout.graph
  const lines=new Map()
  function offset(v,other,side,width){
    let dx=other.p[0]-v.p[0],dy=other.p[1]-v.p[1]
    const len=Math.hypot(dx,dy)
    dx/=len;dy/=len
    if(v.adjacent.size===2){
      for(const n of v.adjacent)if(n!==other){
        const d=distance(n.p,v.p)
        dx+=(v.p[0]-n.p[0])/d
        dy+=(v.p[1]-n.p[1])/d
      }
    }
    const r=side*Math.min(width*.425,len*.31)/Math.max(.5,Math.hypot(dx,dy))
    return [v.p[0]-dy*r,v.p[1]+dx*r]
  }
  for(const n of nodes)for(const arc of n.out){
    const {from,to,edge}=arc
    const strips=[]
    for(let i=0;i<11;i++){
      const side=edge.lane.direction==='both'?(i-2)/8:(i-5)/5
      let strip=[from.p,to.p]
      for(const factor of [1,.65,.32]){
        const w=edge.lane.width*factor
        const a=offset(from,to,side,w),b=offset(to,from,-side,w)
        if(layout.walk(a,b).length===2&&layout.walk(from.p,a).length===2&&layout.walk(to.p,b).length===2){
          strip=[a,b];break
        }
      }
      strips.push(strip)
    }
    lines.set(arc,strips)
  }
  return lines
}

export function measure(path,lanes=[],edges=[],delay=1){
  const lengths=[0]
  for(let i=1;i<path.length;i++)lengths.push(lengths.at(-1)+distance(path[i-1],path[i]))
  return {path,lanes,edges,lengths,length:lengths.at(-1),delay}
}
export function laneRouting(layout){
  const {nodes,edges,stages}=layout.graph
  const lines=stripes(layout),windows=new Map()
  // Five-minute assignment windows store projected demand by edge. The
  // extra travel time and route changes both depend on its usable width.
  function windowAt(t){
    const i=Math.floor(t/5)
    let w=windows.get(i)
    if(!w){
      w={load:new Float64Array(edges.length),trees:new Map()}
      windows.set(i,w)
    }
    return w
  }
  const pressure=(load,e)=>load[e.index]/(e.lane.width*140)
  const delay=(load,e)=>1+Math.min(1.35,pressure(load,e)**2*.52)
  function reserve(leg,minute,n){
    const w=windowAt(minute)
    let changed=false
    for(const e of leg.edges){
      const before=pressure(w.load,e)
      w.load[e.index]+=n
      if(before<2&&Math.floor(before*4)!==Math.floor(pressure(w.load,e)*4))changed=true
    }
    if(changed)w.trees.clear()
  }
  const nearest=new WeakMap()
  function nodeFor(s){
    if(s.node!=null)return nodes[s.node]
    if(s.zone<3&&stages[s.zone])return stages[s.zone]
    if(!nearest.has(s.point)){
      const node=layout.access(s.point)??nodes.filter(n=>n.lane).sort((a,b)=>distance(s.point,a.p)-distance(s.point,b.p))[0]
      nearest.set(s.point,node)
    }
    return nearest.get(s.point)
  }
  function route(a,b,id,minute){
    if(distance(a.point,b.point)<.00001)return measure([a.point,b.point])
    const start=nodeFor(a),end=nodeFor(b)
    const w=windowAt(minute)
    let next=w.trees.get(end)
    if(!next){
      next=tree(nodes,end,e=>e.d*(1+1.6/e.lane.width)*delay(w.load,e))
      w.trees.set(end,next)
    }
    const path=[a.point],lanes=[],used=[]
    const stripe=(Math.imul(id+19,0x9e3779b1)>>>0)%11
    function add(p,name){
      if(distance(path.at(-1),p)<.00001)return
      path.push(p);lanes.push(name)
    }
    function join(to,name,via){
      const from=path.at(-1)
      if(distance(from,to)<.00001)return
      const local=layout.walk(from,to)
      if(via&&local.length>2){add(via,name);add(to,name);return}
      for(let j=1;j<local.length;j++)add(local[j],name)
    }
    let time=0,total=0
    for(let n=start;n!==end;){
      const arc=next[n.index]
      if(!arc)throw new Error('Traseu fără legătură pietonală.')
      const {edge,to}=arc,tag=edge.lane.id
      const [u,v]=lines.get(arc)[stripe]
      if(n===start&&a.gate!=null)join(v,tag)
      else if(to===end&&b.gate!=null){
        join(u,n===start?undefined:tag,n===start?null:n.p)
        join(b.point,tag)
      }else{
        join(u,n===start?undefined:tag,n===start?null:n.p)
        add(v,tag)
      }
      used.push(edge)
      total+=edge.d;time+=edge.d*delay(w.load,edge)
      n=to
    }
    if(start===end&&layout.walk(a.point,b.point).length>2)join(start.p)
    else if(start!==end&&layout.walk(path.at(-1),b.point).length>2)join(end.p,used.at(-1).lane.id)
    join(b.point)
    return measure(path,lanes,used,total?time/total:1)
  }
  return {route,reserve}
}
