import original from '../public/data/site.geojson'
export const id=f=>f.properties.id
export const kind=f=>f.properties.kind
export const names={stage:'Scenă',venue:'Arenă',bar:'Bar',exit:'Poartă',medical:'Punct medical',toilet:'Toaletă',obstacle:'Construcție',camping:'Camping',service:'Servicii',parking:'Parcare',bus_stop:'Stație de autobuz',walkable:'Zonă pietonală',walkable_slow:'Spațiu verde',railway:'Cale ferată',zone:'Zonă',food:'Restaurant'}
// IDs belong to the geometry. Old saved copies may still have the former
// generated suffix in their name, even after the copy received a new ID.
const generatedId=/(?:^|\s*·\s*)(?:(?:nib|surf)-\d+|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(?=\s*·|\s*$)/gi
function displayPart(value,uid){
 if(typeof value!=='string')return ''
 const text=value.trim().replace(generatedId,'').replace(/^·\s*/,'').trim()
 return text===uid?'':text
}
export function title(f){
 const name=displayPart(f.properties.name,id(f))
 return name||[names[kind(f)]||'Element',displayPart(f.properties.surface,id(f))].filter(Boolean).join(' · ')
}
names.path='Traseu'
export const ground=['walkable_slow','walkable','railway','camping','parking','bus_stop','zone','path']
export const rank=f=>{const i=ground.indexOf(kind(f));return i===-1?kind(f)==='venue'?9:10:i}
export const points=f=>f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates
export function bounds(data){
 let x=180,y=90,X=-180,Y=-90
 for(const f of data)for(const [a,b] of points(f)){
 x=Math.min(x,a);X=Math.max(X,a);y=Math.min(y,b);Y=Math.max(Y,b)}
 return [[x,y],[X,Y]]
}
export function center(f){const [[x,y],[X,Y]]=bounds([f]);return [(x+X)/2,(y+Y)/2]}
const mx=y=>111320*Math.cos(y*Math.PI/180)
export function transform(f,fn){
 const g=f.geometry, shape=g.type==='Polygon'?g.coordinates.map(r=>r.map(fn)):g.coordinates.map(fn)
 return {...f,geometry:{...g,coordinates:shape}}
}
export function reshape(f,scale,degrees){
 const [x,y]=center(f),t=degrees*Math.PI/180,c=Math.cos(t)*scale,s=Math.sin(t)*scale
 const out=transform(f,([a,b,...rest])=>[x+(a-x)*c+(b-y)*111320/mx(y)*s,y+(b-y)*c-(a-x)*mx(y)/111320*s,...rest])
 const p={...f.properties}
 if(p.area_m2)p.area_m2=+(p.area_m2*scale*scale).toFixed(2)
 if(p.width_m)p.width_m=+(p.width_m*scale).toFixed(2)
 return {...out,properties:p}
}
export function create(k,[x,y],n){
 const [w,d,h]=({stage:[32,20,10],bar:[15,7,4],exit:[20,0,0],zone:[55,40,0],parking:[80,80,0],camping:[70,60,0],venue:[70,50,3],walkable:[30,10,0],walkable_slow:[30,25,0]})[k]||[12,10,3.5]
 const ring=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>[x+a*w/2/mx(y),y+b*d/222640])
 return {type:'Feature',properties:{kind:k,id:crypto.randomUUID(),name:names[k]+' '+n,height_m:h,...(d?{area_m2:w*d}:{width_m:w})},geometry:d?{type:'Polygon',coordinates:[ring]}:{type:'LineString',coordinates:ring.slice(0,2)}}
}
export const isArea=f=>f?.geometry.type==='Polygon'&&!f.properties.estimated_footprint&&
 ['zone','walkable','walkable_slow','camping','parking','bus_stop'].includes(kind(f))
// Keep the imported footprint independent of later edits, including after a browser reload.
export function sitePolygons(features){
 const areas=features.filter(isArea)
 const boundary=areas.filter(f=>f.properties.site_boundary===true)
 return (boundary.length?boundary:areas).map(f=>f.geometry.coordinates)
}
export const initial={...original,name:'NIBIRU',sitePolygons:sitePolygons(original.features)}
export function validate(data){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length||data.features.length>10000)throw Error('Alege un GeoJSON FeatureCollection cu 1–10.000 de elemente.')
 const used=new Set()
 const features=data.features.map((f,i)=>{
 const g=f?.geometry,polygon=g?.type==='Polygon'
 const good=a=>Array.isArray(a)&&a.length>=2&&a.slice(0,2).every(Number.isFinite)&&Math.abs(a[0])<=180&&Math.abs(a[1])<=85
 const line=r=>Array.isArray(r)&&r.length>=2&&r.every(good)
 if(f?.type!=='Feature'||!(polygon?Array.isArray(g.coordinates)&&g.coordinates.length&&g.coordinates.every(r=>line(r)&&r.length>=4&&r[0][0]===r.at(-1)[0]&&r[0][1]===r.at(-1)[1]):g?.type==='LineString'&&line(g.coordinates)))throw Error('Elementul '+(i+1)+' este invalid. Acceptăm Polygon și LineString în WGS84.')
 const p={...f.properties};p.id=String(p.id??f.id??crypto.randomUUID())
 if(!p.id||used.has(p.id))p.id=crypto.randomUUID()
 used.add(p.id)
 if(!Object.hasOwn(names,p.kind)||typeof p.kind!=='string')p.kind=polygon?'zone':'exit'
 for(const k of ['name','surface'])if(typeof p[k]!=='string')delete p[k]
 for(const k of ['height_m','width_m','area_m2'])if(!Number.isFinite(p[k])||p[k]<0)delete p[k]
 return {...f,properties:p}
 })
 return {...data,name:typeof data.name==='string'&&data.name.trim()?data.name:'Plan importat',features,
   sitePolygons:data.sitePolygons??sitePolygons(features)}
}
export const key='festival-twin:plan:v1'
export function restore(){try{return validate(JSON.parse(localStorage.getItem(key)))}catch{return initial}}
