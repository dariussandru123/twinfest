// The same source selection is used by the GIS preview, editor and simulation.
// Both views use CARTO vector streets. Only the satellite layer uses image tiles.
export const backgrounds={
 Satelit:{tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],attribution:'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community'},
 CARTO:{style:'/api/carto/basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'},
 Plan:null
}

// A browser Basemaps key is opt-in and only lives in this page's memory.
// Server credentials never leave the server.
let browserKey=''
export const usesBrowserKey=()=>!!browserKey
export function cartoStyle(key=browserKey){
 return key?'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json?key='+encodeURIComponent(key):backgrounds.CARTO.style
}
export function clearBrowserKey(){browserKey=''}
export async function connectCarto(value,signal){
 const key=value.trim()
 if(!key||/\s|:\/\//.test(key))throw Error('Introdu doar cheia CARTO Basemaps.')
 const style=cartoStyle(key)
 const options={signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}
 const verify=async url=>{
   let response
   try{response=await fetch(url,options)}catch{throw Error('Browserul nu a putut contacta CARTO.')}
   if([401,403].includes(response.status))throw Error('CARTO a refuzat cheia. Verifică și domeniile permise.')
   if(response.status===429)throw Error('Limita de cereri CARTO a fost atinsă.')
   if(!response.ok)throw Error('CARTO nu răspunde momentan.')
   return response
 }
 const data=await (await verify(style)).json().catch(()=>null)
 if(!data?.sources||!data?.layers?.length)throw Error('CARTO nu a returnat un stil de hartă valid.')
 const vector=Object.values(data.sources).find(s=>s.type==='vector')
 if(!vector)throw Error('Stilul nu conține straturi vectoriale.')
 // Validate a real streets tile, not just the style or a successful HTTP status.
 const authorized=url=>{
   const target=new URL(url)
   if(target.protocol!=='https:'||!/^(?:[a-z0-9-]+\.)?basemaps\.cartocdn\.com$/i.test(target.hostname)||target.port||target.username||target.password)throw Error('Sursă de hartă necunoscută.')
   target.searchParams.set('key',key)
   return target.href
 }
 const info=vector.url?await (await verify(authorized(vector.url))).json():vector
 const test=info.tiles?.[0]?.replace('{z}',14).replace('{x}',9495).replace('{y}',5959)
 if(!test)throw Error('Lipsesc datele vectoriale CARTO.')
 const bytes=new Uint8Array(await (await verify(authorized(test))).arrayBuffer())
 if(bytes.length<4||bytes[0]!==26)throw Error('CARTO nu a returnat date vectoriale.')
 signal?.throwIfAborted()
 browserKey=key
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
  const template=backgrounds[base]?.tiles?.[0]
  if(source!==template){clear();source=template;status=null}
  if(!template)return
  const tiles=visibleTiles(view)
  let loaded=0,failed=0
  ctx.save()
  ctx.globalAlpha=.72
  for(const {x,y,z,nw,ne,sw} of tiles){
   const url=template.replace('{x}',x).replace('{y}',y).replace('{z}',z)
   let img=cache.get(url)
   if(!img){
    img=new Image()
    img.onload=img.onerror=invalidate
    img.crossOrigin='anonymous'
    img.referrerPolicy='no-referrer'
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
 return {paint,reset(){clear();status=null},remove(){active=false;cancelAnimationFrame(pending);clear()}}
}
