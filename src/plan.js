// Local plan for devices with WebGL 2 disabled. Mercator metres around the current centre.
import {rank,kind,id} from './geo'
import {rasterLayer} from './basemap'
import {paint} from './layers'
export function localPlan(container,cb){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 container.appendChild(canvas)
 canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:var(--pointer,grab)'
 let w=0,h=0,zoom=16,pitch=46,bearing=14,origin=[28.6436,43.9646],items=[],selected,paths=[],start
 let background='Plan'
 const tiles=rasterLayer(draw,ok=>cb.current.tile(ok))
 const rad=Math.PI/180
 const unit=()=>512*2**zoom/40075017/Math.cos(origin[1]*rad)
 function project([x,y],z=0){
 const t=bearing*rad,s=unit(),a=(x-origin[0])*111320*Math.cos(origin[1]*rad),b=(origin[1]-y)*111320
 return {x:w/2+s*(a*Math.cos(t)+b*Math.sin(t)),y:h/2+s*((b*Math.cos(t)-a*Math.sin(t))*Math.cos(pitch*rad)-z*Math.sin(pitch*rad))}
 }
 function unproject(x,y){
 const t=bearing*rad,a=(x-w/2)/unit(),b=(y-h/2)/unit()/Math.cos(pitch*rad)
 return [origin[0]+(a*Math.cos(t)-b*Math.sin(t))/111320/Math.cos(origin[1]*rad),origin[1]-(a*Math.sin(t)+b*Math.cos(t))/111320]
 }
 function draw(){
 ctx.setTransform(1,0,0,1,0,0)
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.scale(devicePixelRatio,devicePixelRatio)
 tiles.paint(ctx,background,{width:w,height:h,scale:unit(),unproject,project:p=>{
  const {x,y}=project(p)
  return [x,y]
 }})
 paths=[]
 const sorted=items.slice().sort((a,b)=>rank(a)-rank(b))
 for(const f of sorted){
 const line=f.geometry.type==='LineString',rings=line?[f.geometry.coordinates]:f.geometry.coordinates
 const rise=rank(f)>=9&&pitch?Math.min(300,f.properties.height_m??3):0
 const top=new Path2D(),wall=new Path2D()
 for(const ring of rings){
 let last,foot
 for(const p of ring){
 const pt=project(p,rise),base=project(p)
 if(last){
 top.lineTo(pt.x,pt.y)
 if(rise){wall.moveTo(last.x,last.y);wall.lineTo(pt.x,pt.y);wall.lineTo(base.x,base.y);wall.lineTo(foot.x,foot.y);wall.closePath()}
 }else top.moveTo(pt.x,pt.y)
 last=pt;foot=base
 }
 if(!line)top.closePath()
 }
 ctx.fillStyle=ctx.strokeStyle=paint(kind(f))
 if(rise){ctx.fill(wall);ctx.fillStyle='#0006';ctx.fill(wall);ctx.fillStyle=ctx.strokeStyle}
 ctx.globalAlpha=rank(f)<9?.74:1
 if(!line)ctx.fill(top,'evenodd')
 ctx.globalAlpha=1
 ctx.lineWidth=line?6:1
 ctx.stroke(top)
 if(selected===f){ctx.strokeStyle='white';ctx.lineWidth=3;ctx.stroke(top)}
 paths.push({top,line,f})
 }
 cb.current.move(api)
 }
 function resize(){
 w=container.clientWidth;h=container.clientHeight
 canvas.width=w*devicePixelRatio;canvas.height=h*devicePixelRatio
 draw()
 }
 function hit(x,y){
 ctx.save();ctx.resetTransform();ctx.lineWidth=10
 const r=paths.findLast(o=>o.line?ctx.isPointInStroke(o.top,x,y):ctx.isPointInPath(o.top,x,y,'evenodd'))
 ctx.restore();return r&&id(r.f)
 }
 const observer=new ResizeObserver(resize)
 const api={local:true,project,getZoom:()=>zoom,getBearing:()=>bearing,getContainer:()=>container,
 cameraForBounds:([[a,b],[c,d]],{padding,maxZoom})=>({center:[(a+c)/2,(b+d)/2],zoom:Math.min(maxZoom,Math.log2(360/512*Math.min(Math.max(1,w-2*padding)/(c-a),Math.max(1,h-2*padding)*Math.cos((b+d)*rad/2)/(d-b))))}),
 easeTo(opts){
 zoom=Math.min(22,Math.max(0,opts.zoom??zoom));origin=opts.center??origin;pitch=opts.pitch??pitch;bearing=opts.bearing??bearing;draw()
 },
 resetNorth:()=>api.easeTo({bearing:0}),zoomIn:()=>api.easeTo({zoom:zoom+1}),zoomOut:()=>api.easeTo({zoom:zoom-1}),
 update(data,current){items=data;selected=current;draw()},
 setBackground(name){background=name;tiles.reset();draw();if(name==='CARTO')cb.current.tile(false,'CARTO necesită WebGL 2')},
 remove(){tiles.remove();observer.disconnect();canvas.remove()}
 }
 canvas.onwheel=e=>{e.preventDefault();api.easeTo({zoom:zoom-Math.sign(e.deltaY)*.35})}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start={x:e.offsetX,y:e.offsetY,point:unproject(e.offsetX,e.offsetY),bearing,button:e.button}}
 canvas.onpointermove=e=>{
 const x=e.offsetX,y=e.offsetY
 if(!start){cb.current.hover(hit(x,y),{x,y});return}
 if(start.button===2){api.easeTo({bearing:start.bearing+(x-start.x)/3});return}
 const [a,b]=unproject(x,y)
 api.easeTo({center:[origin[0]+start.point[0]-a,origin[1]+start.point[1]-b]})
 }
 canvas.onpointerup=e=>{
 if(start&&start.button===0&&Math.hypot(e.offsetX-start.x,e.offsetY-start.y)<4)cb.current.choose(hit(e.offsetX,e.offsetY),unproject(e.offsetX,e.offsetY))
 start=null
 }
 canvas.onpointercancel=()=>{start=null}
 canvas.onpointerleave=()=>cb.current.hover(null)
 resize();observer.observe(container);cb.current.ready(api)
 return api
}
