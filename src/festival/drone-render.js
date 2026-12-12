import {cameraProjection,overviewShapes} from './camera-scene'

// Draw a transparent, georeferenced site layer. Its alpha is the coverage
// mask: an empty field or a hole in the plan cannot acquire image content.
const W=1024,H=576
const publicAreas=new Set(['walkable','walkable_slow','venue','zone'])
function randomSource(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function surface(width,height){
 const canvas=document.createElement('canvas')
 canvas.width=width
 canvas.height=height
 if(!canvas.getContext('2d'))throw Error('Nu am putut desena perspectiva GIS.')
 return canvas
}
function polygon(rings,closed=true){
 const d=new Path2D()
 for(const line of rings){
  line.forEach(([x,y],i)=>i?d.lineTo(x,y):d.moveTo(x,y))
  if(closed)d.closePath()
 }
 return d
}
function longest(line){
 let length=0,angle=0
 for(let i=1;i<line.length;i++){
  const dx=line[i][0]-line[i-1][0],dy=line[i][1]-line[i-1][1],l=Math.hypot(dx,dy)
  if(l>length){length=l;angle=Math.atan2(dy,dx)}
 }
 return {length,angle}
}
function bounds(line){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
 for(const [x,y] of line){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 return {x:(l+r)/2,y:(t+b)/2,r:Math.hypot(r-l,b-t)/2}
}

function paintSite(canvas,{scene,mode,areas=[],at,heat=[]}){
 const ctx=canvas.getContext('2d'),project=cameraProjection(scene.camera,W,H)
 const ir=mode==='thermal',hour=((81000+at)%86400)/3600,day=hour>=6&&hour<20
 const color=(night,heat,sun)=>ir?heat:day?sun:night
 const random=randomSource(381),people=randomSource(1523+Math.floor(at))
 const [ox,oy]=project([0,0]),[ex,ey]=project([1,0])
 const scale=Math.hypot(ex-ox,ey-oy)
 const shapes=overviewShapes(scene).filter(item=>!item.siteBoundary).map(item=>{
  const rings=[item.footprint||item.path,...(item.holes||[])]
  const base=rings.map(line=>line.map(v=>project(v)))
  const roof=item.height_m?rings.map(line=>line.map(v=>project(v,item.height_m))):base
  return {...item,base,roof,d:polygon(base,!item.path),...bounds(base[0])}
 })
 ctx.save()
 ctx.scale(canvas.width/W,canvas.height/H)
 const fill=(d,c)=>{ctx.fillStyle=c;ctx.fill(d,'evenodd')}
 const edge=(d,c,w)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke(d)}
 function glow(x,y,r,c){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,c)
  g.addColorStop(.4,c.slice(0,7)+'44')
  g.addColorStop(1,c.slice(0,7)+'00')
  ctx.fillStyle=g
  ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 function lights(line,spacing){
  if(ir||day)return
  for(let i=1;i<line.length;i++){
   const [x,y]=line[i-1],[u,v]=line[i]
   const n=Math.floor(Math.hypot(u-x,v-y)/spacing)
   for(let j=0;j<n;j++){
    const a=x+(j+.5)*(u-x)/n,b=y+(j+.5)*(v-y)/n
    glow(a,b,4+random()*5,random()>.25?'#ffad4fcc':'#daeaffcc')
    ctx.fillStyle='#fffae5'
    ctx.fillRect(a-.58,b-.58,1.16,1.16)
   }
  }
 }
 const solids=[],other=[]
 for(const s of shapes){
  if(s.footprint&&(s.height_m||s.kind==='stage')){solids.push(s);continue}
  if(!s.footprint||!publicAreas.has(s.kind)){other.push(s);continue}
  const grass=s.surface==='iarbă'||(s.kind==='walkable_slow'&&!s.surface)
  const c=grass?color('#1d291e','#373737','#778152'):
   s.surface==='nisip'?color('#3b3028','#434343','#cdb98e'):
   s.kind==='venue'?color('#362c3a','#595959','#8d877b'):color('#55453a','#4c4c4c','#aea69b')
  fill(s.d,c)
 }
 // Source-atop keeps crowds and stage spill on the union of walkable
 // surfaces, even when GIS rings overlap or use opposite winding orders.
 ctx.globalCompositeOperation='source-atop'
 const stages=solids.filter(s=>s.kind==='stage')
 stages.forEach((s,i)=>{
  const index=areas.findIndex(a=>{
   const [x,y]=project(a.position)
   return Math.hypot(s.x-x,s.y-y)<1
  })
  s.hue=['#ff2089','#ffc032','#256aff'][(index<0?i:index)%3]
 })
 for(const {position,people:n} of areas){
  if(!position||!n)continue
  const [x,y]=project(position),r=Math.max(6,Math.min(135,Math.sqrt(n)*scale*.86))
  const c=color(['#d0b497','#744431','#241a1e','#493333'],['#e1e1e1','#ffffff','#aaaaaa','#dddddd'],
   ['#454348','#393136','#cdc7ba','#727486'])
  for(let i=0;i<Math.min(n,r*r*4,26000);i++){
   const a=people()*Math.PI*2,d=r*Math.sqrt(-Math.log(1-people()))*.69
   ctx.fillStyle=c[i%4]+(ir?'d8':'99')
   ctx.fillRect(x+d*Math.cos(a),y+d*Math.sin(a),.45+people()*.4,.65+people()*.4)
  }
 }
 for(const s of shapes){
  if(s.kind==='walkable'&&s.r>12)lights(s.base[0],13)
 }
 if(!ir&&!day)for(const s of stages){
  glow(s.x,s.y,Math.max(13,s.r*2.8),s.hue+'ec')
  glow(s.x,s.y,Math.max(8,s.r*1.6),s.hue+'de')
 }
 ctx.globalCompositeOperation='source-over'
 // Warm signatures the thermal tracker reports (a person in the bushes) show as bright points.
 if(ir)for(const {position,size=1} of heat){const [x,y]=project(position);glow(x,y,Math.max(3,size*scale*2.2),'#ffffffee')}
 for(const s of other){
  if(s.path){
   edge(s.d,s.kind==='exit'?color('#ffdf97','#bcbcbc','#ad7844'):color('#695846','#585858','#a9a392'),
    s.kind==='exit'?2.4:Math.max(.7,(s.width_m||2)*scale))
   continue
  }
  if(s.kind==='railway'){fill(s.d,color('#443935','#343434','#777267'));continue}
  const camp=s.kind==='camping',lot=s.kind==='parking'||s.kind==='bus_stop'
  fill(s.d,camp?color('#162624','#333333','#6e804c'):color('#272629','#424242','#8e8d86'))
  if(!camp&&!lot)continue
  ctx.save()
  ctx.clip(s.d,'evenodd')
  const {angle}=longest(s.base[0])
  ctx.save()
  ctx.translate(s.x,s.y)
  ctx.rotate(angle)
  const size=Math.max(.65,Math.min(7,scale*2)),bus=s.kind==='bus_stop'
  const spacing=(bus?11:camp?4:3)*size
  const paints=color(['#716053','#545c69','#847675','#374051'],['#747474','#606060','#838383','#535353'],
   ['#e7e1d8','#475976','#827572','#394352'])
  for(let x=-s.r;x<s.r;x+=spacing){
   for(let y=-s.r;y<s.r;y+=(bus?8:camp?4:5)*size){
    if(random()<(bus ? .82 : .13))continue
    ctx.fillStyle=paints[Math.floor(random()*4)]
    ctx.fillRect(x+random()*.5,y,spacing*.66,size*(camp?2:1.55))
    ctx.fillStyle=color('#ffc88f73','#bbbbbb66','#ffffff8a')
    ctx.fillRect(x,y,size*.6,size*1.5)
   }
   if(camp&&random()<.7&&!day&&!ir)glow(x,0,9,'#ffd89996')
  }
  ctx.restore()
  lights(s.base[0],14)
  ctx.restore()
 }
 // Project both the base and the roof from the original, unsimplified
 // rings. Paint hardware over the crowd, including in the infrared view.
 for(const s of solids.sort((a,b)=>a.y-b.y)){
  const stage=s.kind==='stage',top=polygon(s.roof)
  for(let k=0;k<s.roof.length;k++){
   const line=s.roof[k],base=s.base[k]
   for(let i=1;i<line.length;i++)
    fill(polygon([[line[i-1],line[i],base[i],base[i-1]]]),color('#231b1a','#393939','#49484a'))
  }
  const v=45+Math.floor(random()*85)
  const paint=color('rgb('+v+','+Math.round(.92*v)+','+Math.round(.85*v)+')','rgb('+v+','+v+','+v+')',
   'rgb('+(v+85)+','+(v+80)+','+(v+74)+')')
  fill(top,stage?color('#37233b','#777777','#444554'):paint)
  ctx.save()
  ctx.clip(top,'evenodd')
  if(stage){
   const {angle}=longest(s.roof[0])
   edge(top,color(s.hue,'#d7d7d7','#878796'),3)
   edge(top,color('#fff5fe','#ffffff','#ceced4'),1)
   ctx.translate(s.x,s.y)
   ctx.rotate(angle)
   for(let i=-s.r;i<s.r;i+=3.4){
    ctx.fillStyle=color(s.hue,'#a1a1a1','#646470')
    ctx.fillRect(i,-s.r,.8,2*s.r)
   }
   ctx.fillStyle=color('#fff2ed','#ededed','#242636')
   ctx.fillRect(-s.r,0,2*s.r,1.4)
  }else if(!ir&&!day){
   edge(top,'#ffdea592',.95)
   lights(s.roof[0],5)
  }
  ctx.restore()
 }
 // Only lights tied to the mapped site contribute to lens bloom, never
 // bright spots in the generated image outside the site.
 if(!day&&!ir){
  ctx.globalCompositeOperation='source-atop'
  for(const s of stages)glow(s.x,s.y,Math.max(6,s.r*1.25),s.hue+'73')
 }
 ctx.restore()
}

// Retain photographic detail where it agrees with the guide. Bound local
// contrast and colour changes so stray floodlights cannot replace a roof,
// an audience or a dark path with a second, fabricated concert stage.
export function blendSite(base,photo,thermal){
 for(let i=0;i<base.length;i+=4){
  if(!base[i+3])continue
  const luma=(photo[i]*3+photo[i+1]*6+photo[i+2])*.1
  const r=(thermal?luma:photo[i])-base[i]
  const g=(thermal?luma:photo[i+1])-base[i+1]
  const b=(thermal?luma:photo[i+2])-base[i+2]
  const mix=.85/(1+(Math.max(Math.abs(r),Math.abs(g),Math.abs(b))/92)**2)
  base[i]+=r*mix
  base[i+1]+=g*mix
  base[i+2]+=b*mix
 }
}

function compose(site,{mode,at},image,canvas=surface(site.width,site.height)){
 const {width:w,height:h}=site
 const ctx=canvas.getContext('2d'),ir=mode==='thermal'
 const hour=((81000+at)%86400)/3600,day=hour>=6&&hour<20
 const layer=site.getContext('2d'),pixels=layer.getImageData(0,0,w,h),data=pixels.data
 if(image){
  ctx.drawImage(image,0,0,w,h)
  blendSite(data,ctx.getImageData(0,0,w,h).data,ir)
 }
 const field=ir?[29,29,29]:day?[119,116,76]:[12,14,13],random=randomSource(8231)
 for(let y=0,i=0;y<h;y++){
  const drift=5*Math.sin(y*.023)
  for(let x=0;x<w;x++,i+=4){
   const alpha=data[i+3]/255
   // Low contrast furrows and grain on empty fields, without image data.
   const u=(x+.32*y)*W/w,v=(y-.36*x)*H/h
   const plot=Math.floor(u/142)+2*Math.floor(v/134)
   const row=(plot%3?u+drift:v+drift)*1.25
   const rough=(Math.sin(row)+Math.sin(plot*2.4)+Math.sin(v*.07)*.4)*(day&&!ir?6:1.55)
    +(random()-.5)*(ir?10:day?19:5)
   const grain=(random()-.5)*(ir?20:14)
   for(let j=0;j<3;j++)data[i+j]=(field[j]+rough)*(1-alpha)+(data[i+j]+grain)*alpha
   data[i+3]=255
  }
 }
 ctx.putImageData(pixels,0,0)
 if(!ir&&!day){
  ctx.save()
  ctx.globalCompositeOperation='screen'
  for(const [blur,strength] of [[2,.34],[11,.27]]){
   ctx.filter='blur('+blur+'px)'
   ctx.globalAlpha=strength
   ctx.drawImage(site,0,0)
  }
  ctx.restore()
 }
 return canvas
}

export function drawDronePreview(canvas,payload){
 const site=surface(canvas.width,canvas.height)
 paintSite(site,payload)
 compose(site,payload,null,canvas)
}

export function droneGuide(payload){
 const site=surface(1536,864)
 paintSite(site,payload)
 const guide=compose(site,payload)
 const reference=guide.toDataURL('image/jpeg',.92)
 return {
  reference:reference.length<=1024*1024?reference:guide.toDataURL('image/jpeg',.74),
  finish:image=>compose(site,payload,image).toDataURL('image/webp',.94)
 }
}
