import {bounds,rank,kind,id,center,title} from './geo'
import {paint} from './layers'
import {coastLayers} from './coast'
import {backgrounds,cartoStyle} from './basemap'
const m=globalThis.window?.maplibregl
const collection=features=>({type:'FeatureCollection',features})
export {backgrounds} from './basemap'
export function camera(map,features,mode,all=false,instant=false){
 const focus=features.filter(f=>['stage','exit','bar','medical','obstacle','venue'].includes(kind(f)))
 if(!features.length)return
 const target=all||focus.length<3?features:focus
 const w=map.getContainer().offsetWidth,h=map.getContainer().offsetHeight
 const padding=Math.min(w*.16,h*.15,96)
 const {zoom,center}=map.cameraForBounds(bounds(target),{padding,maxZoom:18})
 const extra=mode && !all && w>h*1.25 ? .26 : 0
 map.easeTo({center,zoom:Math.min(19,zoom+extra),bearing:mode&&!all?14:0,pitch:mode&&!all?46:0,duration:instant?0:650})
}
export function regionalCamera(map,features){
 if(!features.length)return
 const [[w,s],[e,n]]=bounds(features)
 const h=map.getContainer().offsetHeight
 const mid=[(w+e)/2,(s+n)/2]
 // Fit both towns flanking the NIBIRU site. Other imports use the centre of their own data.
 const coast=Math.abs(mid[0]-28.641)<.01&&Math.abs(mid[1]-43.966)<.01
 map.easeTo({center:coast?[28.641,43.9745]:mid,zoom:Math.min(12.76,12.34+Math.log2(h/710)),
   pitch:0,bearing:0,duration:700})
}
export function toggleNames(map,visible){
 map.festivalLabels=visible
 if(!map.local)for(const l of map.getStyle().layers){
   if(l.type==='symbol'&&l.id.startsWith('street-'))map.setLayoutProperty(l.id,'visibility',visible?'visible':'none')
 }
}
const baseRequests=new WeakMap()
const credit='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attribution/">CARTO</a>'
async function showStreets(map,signal){
 const resp=await fetch(cartoStyle(),{signal,credentials:'omit',referrerPolicy:'no-referrer'})
 if(!resp.ok)throw Error('CARTO style unavailable')
 const style=await resp.json()
 if(signal.aborted)return
 const vector=Object.entries(style.sources).find(([,s])=>s.type==='vector')
 if(!vector)throw Error('Missing CARTO tiles')
 if(style.layers.some(l=>l['source-layer']==='roads')){
   const [key,source]=vector
   map.addSource('street-'+key,{...source,attribution:credit})
   coastLayers(map,style,'street-'+key)
   return
 }
 // Keep the provider style as a fallback if the tile schema changes.
 for(const [name,source] of Object.entries(style.sources)){
   if(source.type!=='vector')continue
   map.addSource('street-'+name,{...source,attribution:credit})
 }
 for(const layer of style.layers){
   if(!['background','fill','line'].includes(layer.type))continue
   const item={...layer,id:'street-'+layer.id}
   if(layer.source){
     item.source='street-'+layer.source
     if(!map.getSource(item.source))continue
   }
   map.addLayer(item,'floor')
 }
}
export function setBase(map,name){
 if(name==='Străzi')name='CARTO'
 if(map.local)return map.setBackground(name)
 baseRequests.get(map)?.abort()
 const controller=new AbortController()
 baseRequests.set(map,controller)
 const style=map.getStyle()
 for(const layer of style.layers.slice().reverse()){
   if(layer.id==='photo'||layer.id.startsWith('street-'))map.removeLayer(layer.id)
 }
 for(const key of Object.keys(style.sources)){
   if(key==='photo'||key.startsWith('street-'))map.removeSource(key)
 }
 if(!backgrounds[name])return
 if(backgrounds[name].style){
   showStreets(map,controller.signal).catch(error=>{
     if(!controller.signal.aborted)map.fire('error',{sourceId:'street-style',error})
   })
   return
 }
 map.addSource('photo',{type:'raster',tileSize:256,maxzoom:19,...backgrounds[name]})
 map.addLayer({id:'photo',type:'raster',source:'photo',paint:{'raster-saturation':-.54,'raster-opacity':.63,'raster-contrast':.08}},'floor')
}
// Simulation uses an orthographic plan. Match its centre, rotation and
// pixels per metre, then compress the map vertically with the same depth.
export function twinBasemapCamera(geometry,view){
 const center=geometry.unproject(view.ground([view.width/2,view.height/2]))
 const metres=40075016.686*Math.cos(center[1]*Math.PI/180)
 return {center,zoom:Math.max(0,Math.min(23,Math.log2(metres*view.scale/512))),bearing:-view.angle*180/Math.PI}
}
export function mountTwinBasemap(container,camera,notify,waitForIdle=false){
 const map=new m.Map({container,...camera,maxZoom:23,pitch:0,interactive:false,attributionControl:false,
   trackResize:false,fadeDuration:0,pixelRatio:Math.min(2,window.devicePixelRatio||1),
   style:{version:8,sources:{},layers:[{id:'floor',type:'background',paint:{'background-opacity':0}}]}})
 let alive=true,shown=false,hasStreets=false
 function ready(){
   shown=true
   notify(true)
 }
 map.on('load',()=>{if(alive)setBase(map,'CARTO')})
 map.on('sourcedata',e=>{
   if(alive&&!shown&&e.sourceId?.startsWith('street-')&&e.sourceId!=='street-sea'&&e.tile?.state==='loaded'){
     hasStreets=true
     if(!waitForIdle)ready()
   }
 })
 // The empty bootstrap style can go idle before the CARTO style even arrives.
 if(waitForIdle)map.on('idle',()=>{
   if(alive&&!shown&&hasStreets&&map.areTilesLoaded())ready()
 })
 map.on('error',e=>{
   if(alive&&!shown&&e.sourceId?.startsWith('street-')&&e.sourceId!=='street-sea'){
     // MapLibre also counts errored tiles as finished.
     if(waitForIdle)shown=true
     notify(false)
   }
 })
 let width=container.clientWidth,height=container.clientHeight
 return {
   sync(next){
     if(width!==container.clientWidth||height!==container.clientHeight){
       width=container.clientWidth
       height=container.clientHeight
       map.resize()
     }
     map.jumpTo(next)
   },
   remove(){alive=false;baseRequests.get(map)?.abort();map.remove()}
 }
}

export function update(map,features,selected,mode){
 if(map.local)return map.update(features,selected)
 const data=features.slice().sort((a,b)=>rank(a)-rank(b)).map(f=>{
 const k=kind(f),p=f.properties
 return {...f,properties:{id:id(f),kind:k,tint:paint(k),raised:rank(f)>=9?Math.min(300,p.height_m??3):0,
 opacity:k==='walkable' ? .94 : k==='walkable_slow' ? .82 : rank(f)<9 ? .72 : .98}}
 })
 map.getSource('elements').setData(collection(data))
 map.getSource('selection').setData(collection(selected?[selected]:[]))
 map.setLayoutProperty('volume','visibility',mode?'visible':'none')
 map.setLayoutProperty('shadows','visibility',mode?'visible':'none')
 if(map.getLayer('street-city3d'))map.setLayoutProperty('street-city3d','visibility',mode?'visible':'none')
}
export function mount(container,cb){
 const map=new m.Map({container,center:[28.6436,43.9646],zoom:16.2,pitch:46,bearing:14,maxPitch:70,maxZoom:22,attributionControl:false,style:{version:8,light:{anchor:'viewport',color:'#fff8f1',intensity:.38,position:[1.5,215,36]},sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#1b1b2b'}}]},canvasContextAttributes:{antialias:true}})
 map.addControl(new m.AttributionControl({compact:false}),'bottom-right')
 map.addControl(new m.ScaleControl({maxWidth:100}),'bottom-left')
 const resize=new ResizeObserver(()=>map.resize());resize.observe(container)
 map.on('remove',()=>{resize.disconnect();baseRequests.get(map)?.abort()})
 map.on('error',e=>{if(e.sourceId==='photo'||e.sourceId?.startsWith('street-'))cb.current.tile(false);else console.warn(e.error)})
 map.on('sourcedata',e=>{if((e.sourceId==='photo'||e.sourceId?.startsWith('street-'))&&e.tile?.state==='loaded')cb.current.tile(true)})
 map.on('load',()=>{
 for(const key of ['elements','selection'])map.addSource(key,{type:'geojson',data:collection([]),tolerance:0.1,maxzoom:20})
 const add=(id,type,paint,filter,source='elements')=>map.addLayer({id,type,source,paint,...(filter?{filter}:{})})
 const poly=['==',['geometry-type'],'Polygon'],line=['==',['geometry-type'],'LineString']
 add('floor','fill',{'fill-color':['get','tint'],'fill-opacity':['get','opacity']},poly)
 const accent=['match',['get','kind'],'parking','#80bbd4','bus_stop','#80bbd4','camping','#77ce99','venue','#bcabef','stage','#ffc2e4','zone','#53e1c0',['get','tint']]
 add('edges','line',{'line-color':accent,'line-width':['interpolate',['linear'],['zoom'],11,.5,15,1.35,19,2.1],'line-opacity':.9},poly)
 add('rails','line',{'line-color':'#2c3643','line-width':2,'line-dasharray':[2,2]},['==',['get','kind'],'railway'])
 add('shadows','fill',{'fill-color':'#0a1427','fill-opacity':.33,'fill-translate':['interpolate',['linear'],['zoom'],13,['literal',[0,0]],16,['literal',[4,4]],19,['literal',[18,18]]],'fill-translate-anchor':'viewport'},['all',poly,['>',['get','raised'],0]])
 add('volume','fill-extrusion',{'fill-extrusion-height':['get','raised'],'fill-extrusion-color':['get','tint'],'fill-extrusion-vertical-gradient':true},['all',poly,['>',['get','raised'],0]])
 add('gate','line',{'line-color':['get','tint'],'line-width':6},line)
 add('landmarks','line',{'line-color':accent,'line-width':1.6,'line-dasharray':[3,2]},['in',['get','kind'],['literal',['parking','camping','bus_stop','zone']]])
 add('highlight','line',{'line-color':'#fff','line-width':3,'line-dasharray':[2,1]},null,'selection')
 cb.current.ready(map)
 })
 const pick=p=>{
 const box=[[p.x-3,p.y-3],[p.x+3,p.y+3]]
 const item=map.queryRenderedFeatures(box,{layers:['gate','volume','floor']}).find(x=>x.properties.id)
 return item?.properties.id
 }
 map.on('click',e=>{if(map.getLayer('floor'))cb.current.choose(pick(e.point),e.lngLat.toArray())})
 map.on('mousemove',e=>{if(map.getLayer('floor'))cb.current.hover(pick(e.point),e.point)})
 map.on('mouseout',()=>cb.current.hover(null))
 map.on('move',()=>cb.current.move(map))
 map.on('pitchend',()=>cb.current.pitch(map.getPitch()>0))
 return map
}
const priority=f=>({stage:1,exit:2,medical:3,venue:4,parking:5,bus_stop:5,camping:5,toilet:7,bar:8,service:9,obstacle:10})[kind(f)]||11
export function layout(map,features,selected){
 const result=[],z=map.getZoom(),{clientWidth:w,clientHeight:h}=map.getContainer()
 if(!selected&&features.length&&z<13.7){
   const stages=features.filter(f=>kind(f)==='stage')
   const [[a,b],[c,d]]=bounds(stages.length?stages:features)
   const {x,y}=map.project([(a+c)/2,(b+d)/2])
   return x>0&&x<w&&y>0&&y<h?[{overview:true,x,y}]:[]
 }
 // Compare projected label positions with the actual controls at this breakpoint.
 const container=map.getContainer(),origin=container.getBoundingClientRect()
 const controls=Array.from(container.closest('.workspace,.map-frame')?.querySelectorAll('.source-btn,.modes,.framing,.opener,.tools,.photo-legend')||[],
   el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
 const blocked=(x,y,width)=>controls.some(r=>origin.left+x+width/2+5>r.left&&origin.left+x-width/2-5<r.right&&origin.top+y+32>r.top&&origin.top+y-20<r.bottom)
 const list=features.filter(f=>id(f)===selected||priority(f)<=5||priority(f)<=8&&z>=16.65||priority(f)<=10&&z>=17.5||['Ferris Wheel','Hype Play','Love Beach'].includes(title(f)))
 .sort((a,b)=>Number(id(b)===selected)-Number(id(a)===selected)||priority(a)-priority(b))
 for(const f of list){
 const {x,y}=map.project(center(f))
 if(x<0||y<50||x>w||y>h-5)continue
 const full=id(f)===selected||priority(f)<=5||z>18.35||['Ferris Wheel','Hype Play','Love Beach'].includes(title(f))
 const width=full?Math.min(185,49+title(f).length*6.7):30
 const cx=Math.max(width/2+3,Math.min(w-width/2-3,x)),cy=y-32
 const nearby=(x,y,w)=>blocked(x,y,w)||result.some(b=>Math.abs(x-b.x)<(w+b.width)/2+6&&Math.abs(y-b.y)<46)
 if(nearby(cx,cy,width)){
   if(priority(f)<=3&&z>=14.4&&!nearby(x,cy,30))result.push({f,x,y:cy,width:30,full:false})
   continue
 }
 result.push({f,x:cx,y:cy,width,full})
 if(result.length>=75)break
 }
 return result
}
