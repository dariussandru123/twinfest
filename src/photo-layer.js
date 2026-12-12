export const densityColors=['#60cfc4','#a5d769','#ffb643','#ff565f']
export const densityLabels=['Liber','Rar','Moderat','Dens']

// Keep observations entirely separate from editable/exportable GIS features.
// Both MapLibre and the offline renderer project WGS84 to CSS pixels.
export function paintPhotoLayer(canvas,map,points){
 const {clientWidth:w,clientHeight:h}=map.getContainer()
 if(!w||!h)return
 const dpr=Math.min(globalThis.devicePixelRatio||1,2)
 if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr)
 if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr)
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 ctx.setTransform(dpr,0,0,dpr,0,0)
 ctx.clearRect(0,0,w,h)
 const spots=[]
 for(const {point,level} of points){
  if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||!Number.isInteger(level)||!densityColors[level])continue
  const [lon,lat]=point
  if(Math.abs(lon)>180||Math.abs(lat)>90)continue
  const {x,y}=map.project(point)
  if(!Number.isFinite(x+y)||x<0||y<0||x>w||y>h)continue
  // A local east/north basis follows pitch, zoom and bearing. The soft
  // radius is visual only, never a claim about a cell's measured extent.
  const delta=14/111320
  const east=map.project([lon+delta/Math.max(.01,Math.cos(lat*Math.PI/180)),lat])
  const north=map.project([lon,lat+delta])
  const a=east.x-x,b=east.y-y,c=north.x-x,d=north.y-y
  const r=Math.max(Math.hypot(a,b),Math.hypot(c,d))
  if(!Number.isFinite(r)||!r)continue
  const scale=Math.min(46,Math.max(8,r))/r,color=densityColors[level]
  ctx.save()
  ctx.transform(a*scale,b*scale,c*scale,d*scale,x,y)
  const fill=ctx.createRadialGradient(0,0,0,0,0,1)
  fill.addColorStop(0,color+'c4')
  fill.addColorStop(.42,color+'73')
  fill.addColorStop(1,color+'00')
  ctx.fillStyle=fill
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
  spots.push({x,y,color,radius:Math.min(4.5,Math.max(2,r*.16))})
 }
 // Paint the actual sample locations above every halo. No inference in
 // empty space and no feature hit targets that could intercept map clicks.
 ctx.lineWidth=1.2
 ctx.strokeStyle='#101622ce'
 for(const {x,y,radius,color} of spots){
  ctx.beginPath()
  ctx.arc(x,y,radius,0,2*Math.PI)
  ctx.fillStyle=color
  ctx.fill()
  ctx.stroke()
 }
}
