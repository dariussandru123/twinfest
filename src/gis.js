import {bounds,center,create,id,kind,names,reshape,title,transform,validate} from './geo'
import {perimeter,fitGroup} from './perimeter'

const eastUnit=y=>111320*Math.cos(y*Math.PI/180)
const round=n=>Math.round(n*10)/10
const brief=s=>String(s).replace(/[\r\n\t]/g,' ').slice(0,90)
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function references(fs,selected,prompt){
  const phrase=' '+normalize(prompt)+' '
  const matches=[]
  fs.forEach((f,i)=>{
    const name=normalize(f.properties.name||'')
    if(name.length<3)return
    const start=phrase.indexOf(' '+name+' ')
    if(start>=0)matches.push({i,name,start,end:start+name.length})
  })
  const explicit=matches.filter(m=>!matches.some(n=>n.name.length>m.name.length&&n.start<=m.start&&n.end>=m.end))
  const hits=explicit.map(m=>m.i)
  const direct=explicit.filter(m=>/\b(muta|deplaseaza|redenumeste|roteste|sterge|elimina|duplica|mareste|micsoreaza|modifica|copiaza) *$/.test(phrase.slice(0,m.start)))
  const selectedOnly=selected>=0&&/\b(muta|deplaseaza|redenumeste|roteste|sterge|elimina|duplica|mareste|micsoreaza|modifica|copiaza) (?:elementul |obiectul |scena )?(selectat|selectata|acesta|aceasta)\b/.test(phrase)
  const target=direct.length===1?direct[0].i:selectedOnly&&!hits.length?selected:-1
  // A single, unambiguous offset only needs the named feature in the model context.
  const movement=normalize(prompt).match(/^(?:muta|deplaseaza) (.+?) (?:cu )?(\d+) (?:m|metri) (?:spre |catre |la )?(nord|sud|est|vest)$/)
  let offset=null
  if(movement&&target>=0&&[normalize(fs[target].properties.name||''),'elementul selectat','obiectul selectat','scena selectata'].includes(movement[1])){
    const distance=Number(movement[2])
    offset={nord:[0,distance],sud:[0,-distance],est:[distance,0],vest:[-distance,0]}[movement[3]]
  }
  return {hits,target,offset}
}
const invalid=()=>{throw Error('Propunerea conține date GIS nevalide. Încearcă o instrucțiune mai precisă.')}
export function context(plan,selected,prompt){
  const fs=plan.features,selectedIndex=fs.findIndex(f=>id(f)===selected)
  const {hits,target,offset}=references(fs,selectedIndex,prompt)
  const scope=perimeter(plan,fs[selectedIndex])
  const area=scope.zone?selectedIndex:-1
  const focus=area>=0?area:target>=0?target:selectedIndex
  if(area>=0&&target>=0&&target!==area&&!scope.contains(fs[target]))
    throw Error('Elementul cerut nu este complet în zona selectată. Schimbă selecția.')
  const [x,y]=center(fs[Math.max(focus,0)])
  const catalog=fs.flatMap((f,i)=>{
    if(area>=0&&i!==area&&!scope.contains(f))return []
    const [lon,lat]=center(f),[[w,s],[e,n]]=bounds([f])
    return [[i,kind(f),brief(f.properties.name||f.properties.surface||id(f)),
      round((lon-x)*eastUnit(y)),round((lat-y)*111320),f.properties.height_m??0,
      round((e-w)*eastUnit(lat)),round((n-s)*111320)]]
  })
  const preferred=new Set([...hits,focus])
  if(offset&&area<0)return {prompt,selected:target,catalog:[catalog[target]],area}
  if(catalog.length>1500){
    if(selectedIndex<0)throw Error('Pentru hărți cu peste 1.500 de elemente, selectează întâi un reper pe hartă.')
    catalog.sort((a,b)=>Number(preferred.has(b[0]))-Number(preferred.has(a[0]))||Math.hypot(a[3],a[4])-Math.hypot(b[3],b[4]))
    catalog.length=1000
  }else{
    catalog.sort((a,b)=>Number(preferred.has(b[0]))-Number(preferred.has(a[0])))
  }
  return {prompt,selected:focus,catalog,area}
}

export function propose(plan,response,allowed,request){
  const {message,operations}=response
  if(!Array.isArray(operations)||operations.length>30)invalid()
  if(!operations.length)throw Error(message||'Nu am identificat o modificare.')
  const before=plan.features,items=new Map(before.map(f=>[id(f),f]))
  const scope=perimeter(plan,before[request?.area??request?.selected])
  const outside=()=>{throw Error('Modificarea depășește '+scope.label+'. Nu am aplicat nimic. Alege o poziție mai spre interior sau redu numărul de elemente.')}
  if(request){
    const {target,hits,offset}=references(before,request.selected,request.prompt)
    if(target>=0&&!operations.some(op=>op?.action!=='add'&&op?.target===target)||
      hits.length===1&&!operations.some(op=>op?.target===hits[0]||op?.anchor===hits[0]))
      throw Error('AI-ul a indicat alt element decât cel cerut. Selectează reperul pe hartă și reformulează comanda.')
    if(offset){
      const op=operations[0]
      if(operations.length!==1||op.action!=='edit'||op.east!==offset[0]||op.north!==offset[1]||
        ![-1,target].includes(op.anchor)||op.scale!==1||op.degrees!==0||
        (op.name&&op.name!==title(before[target]))||(op.kind&&op.kind!==kind(before[target]))||
        (op.height!==-1&&op.height!==before[target].properties.height_m))
        throw Error('Propunerea nu corespunde deplasării cerute. Încearcă din nou.')
    }
  }
  const touched=new Set(),changes=[],after=[],old=[],placements=[]
  const valid=i=>Number.isInteger(i)&&i>=0&&i<before.length&&allowed.has(i)
  for(const op of operations){
    if(!op)invalid()
    const {action,target,anchor,east,north,scale,degrees,height,name}=op
    const adding=action==='add',copy=action==='copy'
    if(!['add','copy','edit','delete'].includes(action)||(!adding&&!valid(target)))invalid()
    const source=before[target]
    if(!adding&&!scope.permits(source)){
      if(source===scope.zone)throw Error('Zona selectată delimitează modificările. Deselecteaz-o pentru a edita zona însăși.')
      outside()
    }
    if(!copy&&!adding){
      if(touched.has(target))invalid()
      touched.add(target)
      old.push(source)
      if(action==='delete'){
        if(request&&!/\b(sterge\w*|elimina\w*|scoate\w*|indeparteaza\w*|desfiinteaza\w*|delete|remove)\b/.test(normalize(request.prompt)))
          throw Error('AI-ul a propus o ștergere nesolicitată. Nu am aplicat nimic.')
        items.delete(id(source))
        changes.push('Șterge „'+title(source)+'”')
        continue
      }
    }
    if((adding||anchor!==-1)&&!valid(anchor))invalid()
    if(scope.zone&&anchor!==-1&&before[anchor]!==scope.zone&&!scope.contains(before[anchor]))outside()
    if(![east,north,scale,degrees,height].every(Number.isFinite)||Math.hypot(east,north)>5000||
      scale<.05||scale>20||Math.abs(degrees)>360||height>300||(height<0&&height!==-1)||
      typeof name!=='string'||name.length>120||typeof op.kind!=='string')invalid()
    const k=op.kind||(!adding&&kind(source))
    if(!Object.hasOwn(names,k)||adding&&k==='path')invalid()
    const ref=anchor===-1?source:before[anchor]
    const [x,y]=center(ref)
    const destination=[x+east/eastUnit(y),y+north/111320]
    const notes=[]
    let f
    if(adding){
      f=create(k,destination,Array.from(items.values()).filter(o=>kind(o)===k).length+1)
    }else{
      if((kind(source)!==k)&&(source.geometry.type==='LineString'||k==='path'||k==='exit'))invalid()
      const [a,b]=center(source)
      f=transform(source,([u,v,...rest])=>[u+(destination[0]-a),v+(destination[1]-b),...rest])
      f.properties={...source.properties,kind:k}
      if(copy){f.properties.id=crypto.randomUUID();f.properties.name=title(source)+' · copie'}
      if(k!==kind(source))notes.push(names[k])
    }
    if(name.trim()&&name.trim()!==title(f)){f.properties.name=name.trim();if(!adding)notes.push('nume „'+name.trim()+'”')}
    if(scale!==1||degrees!==0)f=reshape(f,scale,degrees)
    if(height!==-1&&height!==f.properties.height_m){f.properties.height_m=height;notes.push('înălțime '+height+' m')}
    if(scale!==1)notes.push('scară ×'+scale)
    if(degrees)notes.push('rotire '+degrees+'°')
    if(east)notes.push(Math.abs(east)+' m '+(east>0?'est':'vest'))
    if(north)notes.push(Math.abs(north)+' m '+(north>0?'nord':'sud'))
    if(anchor!==-1&&anchor!==target)notes.push('față de „'+title(ref)+'”')
    if(!adding&&!copy&&!notes.length)throw Error('Elementul are deja această configurație.')
    const label=adding?'Adaugă „'+title(f)+'”':(copy?'Duplică „':'Modifică „')+title(source)+'”'
    placements.push({label,index:changes.length})
    changes.push([label,...notes].join(' · '))
    items.set(id(f),f)
    after.push(f)
  }
  if(!items.size)throw Error('Planul trebuie să păstreze cel puțin un element.')
  let adjusted=false
  if(!after.every(scope.contains)){
    const flexible=scope.zone&&operations.every(op=>op.action==='add'&&before[op.anchor]===scope.zone)&&
      !/\d\s*(m\b|metri\b|metru\b)|\b(exact|fix)\b/i.test(request.prompt)
    if(!flexible)outside()
    const fit=fitGroup(after,scope)
    if(!fit)outside()
    adjusted=true
    for(const [i,f] of fit.result.entries()){
      after[i]=f
      items.set(id(f),f)
      const {label,index}=placements[i]
      const east=operations[i].east+fit.x,north=operations[i].north+fit.y
      changes[index]=[label,round(Math.abs(east))+' m '+(east<0?'vest':'est'),round(Math.abs(north))+' m '+(north<0?'sud':'nord'),
        'față de centrul zonei'].join(' · ')
    }
  }
  const next=validate({...plan,features:[...items.values()]})
  return {next,changes,old,after,adjusted,
    message:adjusted?'Am deplasat grupul în interiorul zonei selectate, păstrând distanțele dintre elemente. Verifică pozițiile înainte de aplicare.':message}
}
