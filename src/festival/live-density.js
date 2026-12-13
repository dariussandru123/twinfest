import {densityBand,densityText,approachArea} from './live-map'

// Place a reading at the middle of its corridor. The exact live peak is
// kept separately, so a change of segment never drags the label along.
function midpoint(points){
 const lengths=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]))
 let left=lengths.reduce((sum,d)=>sum+d,0)/2
 for(const [i,d] of lengths.entries()){
  if(d&&left<=d)return points[i].map((v,j)=>v+(points[i+1][j]-v)*left/d)
  left-=d
 }
 return points[0]
}

// Only use readings from the current clock. During a hazard exercise the
// accelerated forecast has a different time and cannot supply lane peaks.
export function densityReadings({zones,hot},monitor,layout,geometry,projection){
 const frame=monitor.live?.demo?null:monitor.live?.frame
 const project=p=>projection.project(geometry.unproject(p))
 const readings=[]
 function add(id,name,pos,value,zone,peak=false,missing='Fără date',anchor=pos){
  const density=Number.isFinite(value)&&value>=0?value:null
  const label=density==null?missing:density>0&&density<.05?'<0,1 pers./m²':densityText(density)
  const text=density==null?'—':label.split(' ')[0]
  readings.push({id,name,pos,anchor,density,zone,peak,label,text,
   band:density==null?'unknown':densityBand(density)??'low'})
 }
 const entries=layout?.entrances??[]
 for(const z of zones){
  // The aggregate for every bar has no single footprint on the map.
  if(z.index===3&&frame&&layout?.barCapacity&&z.density==null)continue
  if(z.index===4&&geometry&&entries.length&&frame?.gates?.length){
   for(const {lane,name} of entries){
    const gate=frame.gates.find(g=>g.gate===lane.gate)
    const area=approachArea(lane)
    if(!lane.points.length)continue
    const density=z.n!=null&&area>0&&gate?.n!=null?gate.n/area:null
    add('gate-'+lane.id,name,project(lane.points[0]),density,z.index,false,z.n==null?'Fără semnal':'Fără date')
   }
   continue
  }
  const peak=geometry&&z.peak&&z.density>0&&frame?.zones?.find(v=>v.index===z.index)?.peakPoint
  add('zone-'+z.index,z.name,peak?project(peak):z.pos,z.density,z.index,z.peak,z.n==null?'Fără semnal':'Fără date',z.pos)
 }
 const lanes=new Map(hot.map(l=>[l.id,l]))
 if(geometry&&frame?.lanePeaks&&monitor.model?.recentLanes){
  const recent=monitor.model.recentLanes(frame.minute)
  for(const l of frame.lanePeaks){
   if(recent.has(l.id)&&!lanes.has(l.id)&&l.point)lanes.set(l.id,{...l,pos:project(l.point)})
  }
 }
 for(const lane of lanes.values()){
  if(entries.some(g=>g.lane.id===lane.id))continue
  const path=layout?.lanes?.find(l=>l.id===lane.id)
  const anchor=geometry&&path?.points.length?project(midpoint(path.points)):lane.pos
  add('lane-'+lane.id,lane.name,lane.pos,lane.peak,null,true,undefined,anchor)
 }
 return readings
}

// Captions are only visible on hover, focus or selection.
function placeNames(points,width,height){
 const taken=[{x:width-57,y:0,w:57,h:128},{x:0,y:height-31,w:98,h:31}]
 if(width>=500)taken.push({x:0,y:0,w:236,h:62})
 for(const p of points){
  const w=Math.min(170,Math.max(52,p.name.length*6.8+18)),h=23
  const gap=p.r+6
  const options=[[0,gap+h/2],[0,-gap-h/2],[gap+w/2,0],[-gap-w/2,0]]
  for(const [dx,dy] of options){
   const x=Math.max(4,Math.min(width-w-4,p.x+dx-w/2)),y=p.y+dy-h/2
   if(y<3||y+h>height-3)continue
   if(taken.some(b=>x<b.x+b.w+3&&x+w+3>b.x&&y<b.y+b.h+3&&y+h+3>b.y))continue
   if(points.some(q=>Math.hypot(Math.max(0,x-q.x,q.x-x-w),Math.max(0,y-q.y,q.y-y-h))<q.r+4))continue
   p.caption={left:x+w/2-p.x,top:dy,maxWidth:w}
   break
  }
 }
}

// Keep each existing circle in its slot when another lane appears. Only a
// new viewport or a changed GIS anchor should make us find a new slot.
export function placeDensities(readings,view,width,height,selected,previous=[]){
 const compact=width<500,r=compact?18:21,pad=r+5
 const placed=[]
 const slots=new Map(previous.map(p=>[p.id,p]))
 const ordered=[...readings].sort((a,b)=>Number(a.zone==null)-Number(b.zone==null)
  ||Number(slots.has(b.id))-Number(slots.has(a.id))||a.id.localeCompare(b.id))
 for(const item of ordered){
  const [ax,ay]=view.screen(item.anchor??item.pos)
  if(ax<0||ay<0||ax>width||ay>height)continue
  const [px,py]=item.id===selected&&item.density>0?view.screen(item.pos):[ax,ay]
  function fits(x,y){
   return !placed.some(p=>Math.hypot(x-p.x,y-p.y)<r+p.r+6)
  }
  const old=slots.get(item.id)
  const keep=old&&old.ax===ax&&old.ay===ay&&old.width===width&&old.height===height&&fits(old.x,old.y)
  let best=keep?old:null
  for(let distance=0;distance<=pad*3&&!best;distance+=8){
   const count=distance?16:1
   for(let i=0;i<count;i++){
    const angle=Math.PI*2*i/count
    const x=Math.max(pad,Math.min(width-pad,ax+distance*Math.cos(angle)))
    const y=Math.max(pad,Math.min(height-pad,ay+distance*Math.sin(angle)))
    if((!compact&&x-pad<244&&y-pad<62)||(x+pad>width-56&&y-pad<128)||(x-pad<98&&y+pad>height-31))continue
    if(!fits(x,y))continue
    best={x,y}
    break
   }
  }
  if(!best)continue
  const {x,y}=best
  placed.push({...item,x,y,r,ax,ay,width,height,px,py,offset:Math.hypot(x-px,y-py)>r})
 }
 placeNames(placed,width,height)
 return placed.sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))
}
