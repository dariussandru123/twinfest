// The same source selection is used by the GIS preview, editor and simulation.
// MapLibre can render CARTO's vector style. Canvas uses its XYZ counterpart.
export const backgrounds={
 Satelit:{tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],attribution:'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community'},
 CARTO:{style:'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',tiles:['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png']},
 Plan:null
}

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
const rad=Math.PI/180
function tilePoint([lon,lat],n){
 return [(lon+180)/360*n,(1-Math.asinh(Math.tan(clamp(lat,-85.05112878,85.05112878)*rad))/Math.PI)*n/2]
}
function corner(x,y,n){
 return [x*360/n-180,Math.atan(Math.sinh(Math.PI*(1-2*y/n)))/rad]
}

// Invert all four corners so tilted and rotated views always get enough
// coverage. The scale is in CSS pixels per metre at the festival.
export function visibleTiles({width,height,scale,unproject}){
 if(!width||!height||!Number.isFinite(scale))return []
 const [,lat]=unproject(width/2,height/2)
 const corners=[[0,0],[width,0],[width,height],[0,height]].map(p=>unproject(...p))
 let z=clamp(Math.round(Math.log2(40075017*Math.cos(lat*rad)*scale/256)),0,19)
 if(!Number.isFinite(z))return []
 for(;z>=0;z--){
  const n=2**z,box=corners.map(p=>tilePoint(p,n))
  const xs=box.map(p=>Math.floor(p[0])),ys=box.map(p=>Math.floor(p[1]))
  const west=Math.min(...xs),east=Math.max(...xs),north=Math.max(0,Math.min(...ys)),south=Math.min(n-1,Math.max(...ys))
  if((east-west+1)*(south-north+1)>64)continue
  const tiles=[]
  for(let y=north;y<=south;y++)for(let x=west;x<=east;x++){
   tiles.push({z,x:((x%n)+n)%n,y,nw:corner(x,y,n),ne:corner(x+1,y,n),sw:corner(x,y+1,n)})
  }
  return tiles
 }
 return []
}

export function rasterLayer(redraw,notify){
 const cache=new Map()
 let pending,active=true,status,source
 function invalidate(){
  if(!active||pending)return
  pending=requestAnimationFrame(()=>{pending=null;redraw()})
 }
 function clear(){
  for(const image of cache.values())image.onload=image.onerror=null
  cache.clear()
 }
 function paint(ctx,base,view){
  if(source!==base){clear();source=base;status=null}
  const template=backgrounds[base]?.tiles[0]
  if(!template)return
  const tiles=visibleTiles(view)
  let loaded=0,failed=0
  ctx.save()
  ctx.globalAlpha=base==='Satelit' ? .72 : .95
  for(const {x,y,z,nw,ne,sw} of tiles){
   const url=template.replace('{x}',x).replace('{y}',y).replace('{z}',z)
   let img=cache.get(url)
   if(!img){
    img=new Image()
    img.onload=img.onerror=invalidate
    img.crossOrigin='anonymous'
    img.src=url
   }else cache.delete(url)
   cache.set(url,img)
   if(!img.complete)continue
   if(!img.naturalWidth){failed++;continue}
   const [a,b]=view.project(nw),[c,d]=view.project(ne),[e,f]=view.project(sw)
   ctx.save()
   ctx.transform((c-a)/256,(d-b)/256,(e-a)/256,(f-b)/256,a,b)
   ctx.drawImage(img,-.35,-.35,256.7,256.7)
   ctx.restore()
   loaded++
  }
  ctx.restore()
  while(cache.size>96){
   const key=cache.keys().next().value,img=cache.get(key)
   img.onload=img.onerror=null
   cache.delete(key)
  }
  const ok=loaded>0?true:failed===tiles.length&&failed>0?false:null
  if(ok!==null&&status!==ok){status=ok;notify(ok)}
 }
 return {paint,remove(){active=false;cancelAnimationFrame(pending);clear()}}
}
