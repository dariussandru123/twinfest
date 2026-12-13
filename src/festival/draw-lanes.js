// The centreline is fixed in GIS space. Distances along it allow us to show
// separate hot spots even along a single long alley, independently of zoom.
const laneCache=new WeakMap()
const step=6,free=.45
export const amber=1.5,red=3
function loadPercent(density){
  return Math.floor(density<amber?80*density/amber:80+20*(density-amber)/(red-amber))
}
function corridors(lanes){
  if(laneCache.has(lanes))return laneCache.get(lanes)
  const result=new Map()
  for(const lane of lanes){
    if(lane.direction==='closed')continue
    const segments=[]
    let length=0
    for(let i=1;i<lane.points.length;i++){
      const a=lane.points[i-1],b=lane.points[i]
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)
      if(!d)continue
      segments.push({a,b,start:length,d,ux:dx/d,uy:dy/d})
      length+=d
    }
    if(!segments.length)continue
    result.set(lane.id,{...lane,segments,bins:new Float64Array(Math.ceil(length/step)+3)})
  }
  laneCache.set(lanes,result)
  return result
}

// Project a group's weight onto its own corridor, never onto the nearest
// neighbouring route or across a wall. Spread it continuously over 3 bins.
function pass({segments,bins,width},p){
  let at=0,best=Infinity
  for(const {a,d,start,ux,uy} of segments){
    const x=p.x-a[0],y=p.y-a[1]
    const t=Math.max(0,Math.min(d,x*ux+y*uy))
    const delta=(x-t*ux)**2+(y-t*uy)**2
    if(delta<best){best=delta;at=start+t}
  }
  const v=p.n/(step*width),u=at/step,i=Math.round(u),f=u-i
  bins[i]+=.5*(.5-f)**2*v
  bins[i+1]+=(.75-f*f)*v
  bins[i+2]+=.5*(.5+f)**2*v
  return at
}

// A continuous display scale for moving traffic. It isn't a safety
// threshold. At a distance the dots and the ribbon share the same scale,
// so large groups don't conceal the very bottleneck they are creating.
function level(bins,metres){
  const i=Math.floor(metres/step),f=metres/step-i
  const v=(1-f)*bins[i+1]+f*bins[i+2]
  return v<amber?Math.max(0,(v-free)/(amber-free)):Math.min(2,1+(v-amber)/(red-amber))
}
function tint(bins,metres){
  const value=level(bins,metres)
  const p=Math.min(1,value),heat=Math.max(0,value-1)
  return 'rgba(255,'+Math.round(206-101*heat)+','+Math.round(104-10*heat)+','+p*p*(3-2*p)+')'
}

function chevrons(ctx,line,reverse,depth){
  // Place by accumulated screen distance so even a curved one-way alley
  // marked up with a lot of short segments has legible direction symbols.
  const lengths=[]
  let total=0
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    total+=Math.hypot(b[0]-a[0],(b[1]-a[1])*depth)
    lengths.push(total)
  }
  if(total<15)return
  const spacing=total/Math.max(1,Math.round(total/90))
  const r=reverse?-4.5:4.5
  ctx.beginPath()
  for(let t=spacing/2,j=0;t<total;t+=spacing){
    while(lengths[j]<t)j++
    const d=lengths[j]-(lengths[j-1]||0)
    const [u,v]=line[j+1],dx=(u-line[j][0])/d,dy=(v-line[j][1])*depth/d
    const x=u+dx*(t-lengths[j]),y=v+dy*(t-lengths[j])/depth
    ctx.moveTo(x-r*(dx+dy),y-r*(dy-dx)/depth)
    ctx.lineTo(x+r*.15*dx,y+r*.15*dy/depth)
    ctx.lineTo(x-r*(dx-dy),y-r*(dy+dx)/depth)
  }
  ctx.lineWidth=1.65
  ctx.strokeStyle='#e5fffc'
  ctx.stroke()
}

// Use the very same six-metre samples for the alert and its map colour.
// A single large party cannot trigger a corridor-wide stop on its own.
export function lanePressures(lanes,points){
 if(!lanes?.length)return []
 const routes=corridors(lanes),loads=[]
 for(const lane of routes.values())lane.bins.fill(0)
 for(const p of points){
  const lane=p.travel&&routes.get(p.lane)
  if(lane)pass(lane,p)
 }
 for(const lane of routes.values()){
  let peak=0,sustained=0,at=0
  const bins=lane.bins
  for(let i=1;i<bins.length-1;i++){
   if(bins[i]>peak){peak=bins[i];at=(i-1)*step}
   sustained=Math.max(sustained,Math.min(bins[i-1],bins[i],bins[i+1]))
  }
  const segment=lane.segments.find(s=>s.start+s.d>=at)??lane.segments.at(-1)
  const d=Math.min(segment.d,at-segment.start)
  const point=[segment.a[0]+segment.ux*d,segment.a[1]+segment.uy*d]
  loads.push({id:lane.id,name:lane.name,peak,point,v:loadPercent(peak),sustained:loadPercent(sustained)})
 }
 return loads
}

export function drawLanes(ctx,view,lanes,points,mode,traffic){
  traffic.clear()
  if(!lanes?.length)return
  const routes=corridors(lanes)
  for(const lane of routes.values())lane.bins.fill(0)
  for(const p of points){
    if(p.lane==null||!(p.travel||p.moving))continue
    const lane=routes.get(p.lane)
    if(lane)traffic.set(p,pass(lane,p))
  }
  for(const [p,at] of traffic)traffic.set(p,level(routes.get(p.lane).bins,at))
  const {depth,scale,screen}=view
  // Use the same foreshortening for the width and length of a corridor.
  ctx.save()
  ctx.scale(1,depth)
  ctx.lineCap='round'
  const pixel=([x,y])=>[x,y/depth]
  for(const {direction,segments,width,bins} of routes.values()){
    const line=[pixel(screen(segments[0].a)),...segments.map(s=>pixel(screen(s.b)))]
    const ribbon=Math.max(6,scale*width)
    ctx.beginPath()
    ctx.moveTo(...line[0])
    for(let i=1;i<line.length;i++)ctx.lineTo(...line[i])
    ctx.lineWidth=ribbon
    ctx.strokeStyle='#7ed6cd'
    ctx.globalAlpha=mode===1 ? .43 : .26
    ctx.stroke()
    ctx.lineWidth=mode===1?1.6:1.1
    ctx.globalAlpha=mode===1 ? .87 : .55
    ctx.stroke()
    if(bins.some(v=>v>free)){
      const critical=bins.some(v=>v>=red)
      for(let j=0;j<segments.length;j++){
        const {start,d}=segments[j],end=start+d
        const gradient=ctx.createLinearGradient(...line[j],...line[j+1])
        gradient.addColorStop(0,tint(bins,start))
        for(let t=step*(1+Math.floor(start/step));t<end;t+=step)
          gradient.addColorStop((t-start)/d,tint(bins,t))
        gradient.addColorStop(1,tint(bins,end))
        ctx.beginPath()
        ctx.moveTo(...line[j])
        ctx.lineTo(...line[j+1])
        ctx.strokeStyle=gradient
        // In the overview the white flow markers can cover a narrow alley.
        // Leave a small coloured rim around the busy sections in this mode.
        if(critical||mode===1&&ribbon<16){
          ctx.globalAlpha=critical ? .5 : .27
          ctx.lineWidth=ribbon+(critical?12:6)
          ctx.stroke()
        }
        ctx.globalAlpha=critical ? .96 : mode===1 ? .78 : .65
        ctx.lineWidth=ribbon
        ctx.stroke()
      }
    }
    if(direction==='forward'||direction==='reverse'){
      ctx.globalAlpha=mode===1 ? .95 : .7
      chevrons(ctx,line,direction==='reverse',depth)
    }
  }
  ctx.restore()
}
