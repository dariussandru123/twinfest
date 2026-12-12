import {bounds,rank,kind,id,center,title} from './geo'
import {paint} from './layers'
const m=window.maplibregl
const collection=features=>({type:'FeatureCollection',features})
export const backgrounds={
 'Satelit':{tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],attribution:'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community'},
 'Străzi':{tiles:['https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png'],attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>'},
 'Plan':null
}
export function camera(map,features,mode,all=false,instant=false){
 const focus=features.filter(f=>['stage','exit','bar','medical','obstacle','venue'].includes(kind(f)))
 if(!features.length)return
 const target=all||focus.length<3?features:focus
 const w=map.getContainer().offsetWidth,h=map.getContainer().offsetHeight
 const padding=Math.min(w*.16,h*.15,96)
 const {zoom,center}=map.cameraForBounds(bounds(target),{padding,maxZoom:18})
 map.easeTo({center,zoom:Math.min(19,zoom+(mode && !all ? .07 : 0)),bearing:mode&&!all?14:0,pitch:mode&&!all?46:0,duration:instant?0:600})
}
export function setBase(map,name){
 if(map.local)return
 if(map.getLayer('photo')){map.removeLayer('photo');map.removeSource('photo')}
 if(!backgrounds[name])return
 map.addSource('photo',{type:'raster',tileSize:256,maxzoom:19,...backgrounds[name]})
 map.addLayer({id:'photo',type:'raster',source:'photo',paint:{'raster-saturation':-.54,'raster-opacity':name==='Străzi' ? .88 : .63,'raster-contrast':.08}},'floor')
}
export function update(map,features,selected,mode){
 if(map.local)return map.update(features,selected)
 const data=features.slice().sort((a,b)=>rank(a)-rank(b)).map(f=>{
 const k=kind(f),p=f.properties
 return {...f,properties:{id:id(f),kind:k,tint:paint(k),raised:rank(f)>=9?Math.min(300,p.height_m??3):0,
 opacity:k==='walkable' ? .82 : k==='walkable_slow' ? .68 : rank(f)<9 ? .65 : .95}}
 })
 map.getSource('elements').setData(collection(data))
 map.getSource('selection').setData(collection(selected?[selected]:[]))
 map.setLayoutProperty('volume','visibility',mode?'visible':'none')
}
export function mount(container,cb){
 const map=new m.Map({container,center:[28.6436,43.9646],zoom:16.2,pitch:46,bearing:14,maxPitch:70,maxZoom:22,attributionControl:false,style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#121b27'}}]},canvasContextAttributes:{antialias:true}})
 map.addControl(new m.AttributionControl({compact:true}),'bottom-right')
 map.addControl(new m.ScaleControl({maxWidth:100}),'bottom-left')
 const resize=new ResizeObserver(()=>map.resize());resize.observe(container)
 map.on('remove',()=>resize.disconnect())
 map.on('error',e=>{if(e.sourceId==='photo')cb.current.tile(false);else console.warn(e.error)})
 map.on('sourcedata',e=>{if(e.sourceId==='photo'&&e.tile?.state==='loaded')cb.current.tile(true)})
 map.on('load',()=>{
 for(const key of ['elements','selection'])map.addSource(key,{type:'geojson',data:collection([]),tolerance:0.1,maxzoom:20})
 const add=(id,type,paint,filter,source='elements')=>map.addLayer({id,type,source,paint,...(filter?{filter}:{})})
 const poly=['==',['geometry-type'],'Polygon'],line=['==',['geometry-type'],'LineString']
 add('floor','fill',{'fill-color':['get','tint'],'fill-opacity':['get','opacity']},poly)
 add('edges','line',{'line-color':['get','tint'],'line-width':1.45,'line-opacity':.95},poly)
 add('rails','line',{'line-color':'#2c3643','line-width':2,'line-dasharray':[2,2]},['==',['get','kind'],'railway'])
 add('volume','fill-extrusion',{'fill-extrusion-height':['get','raised'],'fill-extrusion-color':['get','tint'],'fill-extrusion-vertical-gradient':true},['all',poly,['>',['get','raised'],0]])
 add('gate','line',{'line-color':['get','tint'],'line-width':6},line)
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
 const list=features.filter(f=>id(f)===selected||priority(f)<=5||priority(f)<=8&&z>=16.65||priority(f)<=10&&z>=17.5||['Ferris Wheel','Hype Play','Love Beach'].includes(title(f)))
 .sort((a,b)=>Number(id(b)===selected)-Number(id(a)===selected)||priority(a)-priority(b))
 for(const f of list){
 const {x,y}=map.project(center(f))
 if(x<0||y<0||x>w||y>h)continue
 const full=id(f)===selected||priority(f)<=5||z>18.35||['Ferris Wheel','Hype Play','Love Beach'].includes(title(f))
 const width=full?Math.min(185,49+title(f).length*6.7):30
 const cx=Math.max(width/2+3,Math.min(w-width/2-3,x)),cy=y-32
 if(result.some(b=>Math.abs(cx-b.x)<(width+b.width)/2+7&&Math.abs(cy-b.y)<43))continue
 result.push({f,x:cx,y:cy,width,full})
 if(result.length>=75)break
 }
 return result
}
