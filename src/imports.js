import {create,validate,names} from './geo'

export const formats='.geojson,.json,.csv,.kml,.gpx'
const norm=s=>String(s??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const aliases={scena:'stage',poarta:'exit',intrare:'exit',iesire:'exit',parcare:'parking',toaleta:'toilet',wc:'toilet',arena:'venue',restaurant:'food',zona:'zone',cladire:'obstacle',traseu:'path',alee:'walkable'}
const number=s=>typeof s==='number'?s:typeof s==='string'&&s.trim()?Number(s.replace(',','.')):NaN
const feat=(type,coordinates,properties)=>({type:'Feature',geometry:{type,coordinates},properties})

function csv(text){
 const top=text.split(/\r?\n/,1)[0],sep=top.includes(';')?';':','
 const rows=[]
 let cell='',quoted=false,row=[]
 for(let i=0;i<=text.length;i++){
   const ch=text[i]??'\n'
   if(ch==='"'){
     if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted
   }else if(!quoted&&(ch===sep||ch==='\n')){
     row.push(cell.trim());cell=''
     if(ch==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
   }else cell+=ch
 }
 if(quoted||rows.length<2)throw Error('CSV incomplet. Verifică ghilimelele și rândurile.')
 const keys=rows.shift().map(norm)
 return rows.map((r,i)=>{
   if(r.length!==keys.length)throw Error('Număr de coloane incorect la rândul '+(i+2)+'.')
   const p=Object.fromEntries(keys.map((k,j)=>[k,r[j]]))
   const x=number(p.lon??p.lng??p.longitude??p.longitudine),y=number(p.lat??p.latitude??p.latitudine)
   if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('CSV necesită coloanele lat și lon. Verifică rândul '+(i+2)+'.')
   return feat('Point',[x,y],p)
 })
}

function xml(text,ext){
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML cu declarații externe neacceptate.')
 const doc=new DOMParser().parseFromString(text,'application/xml')
 const all=(root,tag)=>Array.from(root.getElementsByTagNameNS('*',tag))
 if(all(doc,'parsererror').length)throw Error('Fișier XML invalid.')
 const read=(root,tag)=>all(root,tag)[0]?.textContent?.trim()
 const points=e=>e.textContent.trim().split(/\s+/).map(s=>s.split(',').slice(0,2).map(number))
 const xy=e=>[number(e.getAttribute('lon')),number(e.getAttribute('lat'))]
 const features=[]
 if(ext==='kml'){
   for(const place of all(doc,'Placemark')){
     const props={name:read(place,'name')}
     for(const e of [...all(place,'Data'),...all(place,'SimpleData')]){
       const k=e.getAttribute('name')
       if(['kind','id','height_m','area_m2','width_m','name'].includes(k))props[k]=read(e,'value')??e.textContent.trim()
     }
     for(const type of ['Point','Polygon','LineString'])for(const shape of all(place,type)){
       const lists=all(shape,'coordinates').map(points)
       features.push(feat(type,type==='Polygon'?lists:type==='Point'?lists[0]?.[0]:lists[0],props))
     }
   }
 }else{
   for(const e of all(doc,'wpt')) features.push(feat('Point',xy(e),{name:read(e,'name'),kind:read(e,'type')}))
   for(const e of [...all(doc,'rte'),...all(doc,'trkseg')]){
     const route=e.localName==='rte'
     features.push(feat('LineString',all(e,route?'rtept':'trkpt').map(xy),{name:read(route?e:e.parentNode,'name'),kind:'path'}))
   }
 }
 return features
}

export async function readPlan(file){
 if(!file||file.size>5_000_000)throw Error('Alege un fișier de maximum 5 MB.')
 const ext=file.name.split('.').pop().toLowerCase()
 const text=(await file.text()).replace(/^\uFEFF/,'').trim()
 let list, name=file.name.replace(/\.[^.]+$/,'')
 if(ext==='geojson'||ext==='json'){
   let data
   try{data=JSON.parse(text)}catch{throw Error('JSON invalid. Verifică fișierul GeoJSON.')}
   if(data?.crs&&!/4326|CRS84/i.test(data.crs.properties?.name||''))throw Error('Reproiectează fișierul în WGS84 (EPSG:4326).')
   if(typeof data?.name==='string'&&data.name!=='site')name=data.name
   list=data?.type==='FeatureCollection'?data.features:data?.type==='Feature'?[data]:[{type:'Feature',geometry:data}]
 }else if(ext==='csv')list=csv(text)
 else if(ext==='kml'||ext==='gpx')list=xml(text,ext)
 else throw Error('Format neacceptat. Alege GeoJSON, KML, CSV sau GPX.')
 if(!Array.isArray(list)||!list.length)throw Error('Fișierul nu conține elemente GIS.')
 const features=[]
 let estimated=0
 function add(g,props){
   if(features.length>=10000)throw Error('Limita este de 10.000 de elemente.')
   if(g?.type==='GeometryCollection'&&Array.isArray(g.geometries))return g.geometries.forEach(part=>add(part,props))
   if(!['Polygon','Point','LineString','MultiPoint','MultiLineString','MultiPolygon'].includes(g?.type)||!Array.isArray(g.coordinates))throw Error('Geometrie lipsă sau neacceptată la elementul '+(features.length+1)+'.')
   if(g.type.startsWith('Multi'))return g.coordinates.forEach(coordinates=>add({type:g.type.slice(5),coordinates},props))
   const p={...props},type=norm(p.kind||p.tip||p.type)
   if(g.type==='Polygon'&&['boundary','site_boundary','perimeter','perimetru','limita'].includes(type))p.site_boundary=true
   p.kind=Object.hasOwn(names,type)?type:Object.hasOwn(aliases,type)?aliases[type]:g.type==='LineString'?'path':'zone'
   p.name=p.name||p.nume||p.title
   for(const k of ['width_m','height_m','area_m2'])if(k in p)p[k]=number(p[k])
   if(g.type==='Point'){
     if(g.coordinates.length<2||!g.coordinates.slice(0,2).every(Number.isFinite))throw Error('Punct cu coordonate invalide.')
     const item=create(p.kind,g.coordinates,features.length+1)
     const label=p.name||item.properties.name
     if(!p.id)delete p.id
     item.properties={...item.properties,...p,name:label,estimated_footprint:true}
     estimated++
     features.push(item)
   }else features.push(feat(g.type,g.coordinates,p))
 }
 for(const f of list)add(f?.geometry,{id:f?.id,...f?.properties})
 const plan=validate({type:'FeatureCollection',name,features})
 return {plan,estimated}
}
