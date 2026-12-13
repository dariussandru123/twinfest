import {amber,red} from './draw-lanes'

// The live map uses the same display bands as the GIS corridors. A percentage
// of capacity by itself is never a measurement in people per square metre.
export const densityBand=n=>n>=red?'high':n>=amber?'busy':null
export function densityText(n){
 // Do not round a reading across a colour threshold.
 const rounded=Number(n.toFixed(1))
 const value=densityBand(rounded)===densityBand(n)?rounded:rounded-.1
 return value.toFixed(1).replace('.',',')+' pers./m²'
}

export function approachArea({points,width}){
 let area=0
 for(let i=1;i<points.length;i++){
  area+=width*Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
 }
 return area
}

export function zoneDensity(z,reading,layout){
 if(z.n==null)return null
 if(Number.isFinite(reading?.density))return reading.density
 // The combined count across several bars cannot be assigned to BAR 09.
 if(z.index===3&&reading&&layout?.barCapacity)return null
 // Counts for the entrances cover all open approach lanes.
 if(z.index===4&&reading&&layout?.entrances?.length){
  const area=layout.entrances.reduce((sum,g)=>sum+approachArea(g.lane),0)
  return area>0?z.n/area:null
 }
 const area=layout?.areas?.[z.index]
 return area>0?z.n/area:null
}

export function mapReadings(monitor,layout,geometry,projection){
 const frame=monitor.live?.demo?null:monitor.live?.frame
 const point=p=>projection.project(geometry.unproject(p))
 const zones=monitor.zones.filter(z=>projection.markers[z.index]).map(z=>{
  const reading=frame?.zones.find(v=>v.index===z.index)
  const density=zoneDensity(z,reading,layout)
  const marker=projection.markers[z.index]
  // A surge can move along the path. Only the bubble follows that surge.
  const peakPos=geometry&&reading?.peakPoint&&densityBand(density)?point(reading.peakPoint):null
  const path=geometry&&z.index===5?layout?.lanes?.find(l=>l.id==='central'&&l.direction!=='closed'):null
  const entry=geometry&&z.index===4&&reading&&layout?.entrances?.length===1?layout.entrances[0]:null
  const pos=path?point(path.points[Math.floor(path.points.length/2)]):entry?point(entry.lane.points[0]):[marker.x,marker.y]
  return {...z,pos,density,peakPos,peak:reading?.density!=null}
 })
 const hot=geometry?(frame?.hot??[]).filter(l=>densityBand(l.peak)&&l.point)
  .sort((a,b)=>b.peak-a.peak).map(l=>({...l,pos:point(l.point)})):[]
 return {zones,hot,rail:geometry?.rail?point(geometry.rail.point):null}
}

// Use a single GIS target for the incident card, the live map and the team.
// Weather warnings cover the whole venue, even when a bar is mentioned.
export function alertPosition(alert,zones,rail,projection){
 if(alert.site==='Tot festivalul')return null
 const point=alert.thermal?.spot?.point??alert.point
 if(point)return projection.project(point)
 if(alert.zone===7)return rail
 const camera=zones.find(z=>z.index===alert.zone)
 return (alert.key?.startsWith('live:crowd-')&&!alert.review&&camera?.peakPos)||camera?.pos||null
}

export function cameraMarker(z,width){
 const band=z.peakPos?null:densityBand(z.density)
 const w=Math.min(width<470?116:158,Math.max(band?110:74,42+z.name.length*6.7))
 return {id:'z'+z.index,pos:z.pos,z,band,width:w,height:band?53:31}
}

// Preserve north and scale on narrow displays. Pan in plan coordinates so
// resizing the page does not displace a camera relative to its GIS footprint.
export function viewport(width,height,zoom,center){
 const scale=Math.min(width/606,height/498)*zoom
 const w=width/scale,h=height/scale
 const left=center[0]-w/2,top=center[1]-h/2
 return {scale,box:[left,top,w,h].join(' '),screen:([x,y])=>[(x-left)*scale,(y-top)*scale]}
}

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
// Keep buttons at a readable screen size at any zoom. Give alerts priority
// and connect displaced labels to the original coordinates with a fine line.
export function placeLabels(items,view,width,height){
 const used=[{x:0,y:0,w:width<500?124:244,h:width<500?49:62},{x:width-56,y:0,w:56,h:132}]
 // Do not hide a nearby camera or the end of another leader line.
 for(const item of items){
  const [x,y]=view.screen(item.pos)
  const r=item.pin?36:5
  used.push({x:x-r,y:y-r,w:r*2,h:r*2})
 }
 const placed=[]
 for(const item of items){
  if(item.pin)continue
  const [px,py]=view.screen(item.pos)
  if(px<0||py<0||px>width||py>height)continue
  const w=Math.max(1,Math.min(item.width,width-16)),h=item.height
  let best
  for(const [dx,dy] of [[-.5,-1],[-.5,0],[0,-.5],[-1,-.5],[0,-1],[-1,0],[0,0],[-1,-1],[-.5,-2],[-.5,1],[0,-2],[-1,-2],[0,1],[-1,1]]){
   const x=clamp(px+w*dx+Math.sign(dx+.5)*10,8,width-w-8)
   const y=clamp(py+h*dy+Math.sign(dy+.5)*12,8,height-h-8)
   let score=Math.hypot(x+w/2-px,y+h/2-py)
   for(const r of used){
    const overlapX=Math.min(x+w,r.x+r.w)-Math.max(x,r.x)+5
    const overlapY=Math.min(y+h,r.y+r.h)-Math.max(y,r.y)+5
    if(overlapX>0&&overlapY>0)score+=overlapX*overlapY
   }
   if(!best||score<best.score)best={x,y,w,h,score}
  }
  if(item.optional&&best.score>160)continue
  used.push(best)
  placed.push({...item,...best,px,py})
 }
 return placed
}
