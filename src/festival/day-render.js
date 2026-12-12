// The two sensors share the same camera pose, lots, audience and random
// samples. Only the response to light or heat changes between views.
export function createDayRenderer(canvas,openingImage,originalImage,day,thermalImage){
 const w=canvas.width=1672,h=canvas.height=941
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 function plate(image){
  ctx.drawImage(image,0,0,w,h)
  return ctx.getImageData(0,0,w,h).data
 }
 const opening=plate(openingImage),dusk=plate(originalImage)
 const thermal=thermalImage&&plate(thermalImage)
 const mix=(a,b,t)=>a+(b-a)*t
 const clamp=x=>Math.min(1,Math.max(0,x))
 function ramp(x){
  const t=clamp(x)
  return t*t*(3-2*t)
 }
 function randomSeed(seed){
  let state=seed
  return ()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 }

 // Coordinates in the fixed NIBIRU camera. The two photographs are registered
 // to this view. The open ground of each stage is bounded by the actual roofs.
 const grounds=[
  [[642,637],[668,621],[699,626],[720,595],[759,581],[791,613],[779,682],[760,690],[718,718],[682,703],[671,675]],
  [[805,404],[829,398],[856,396],[880,406],[863,437],[842,443],[812,423]],
  [[584,466],[608,455],[651,470],[664,492],[640,549],[610,548],[561,530],[578,504]]
 ]
 const stages=[[735,695],[851,395],[576,497]]
 const lots=[
  [[1018,56],[1149,96],[1111,202],[983,167]],
  [[1119,201],[1314,249],[1315,317],[1227,295],[1213,384],[1181,376],[1178,330],[1089,310]],
  [[1031,425],[1091,445],[998,912],[908,889]]
 ]
 function trace(poly){
  ctx.beginPath()
  poly.forEach(([x,y])=>ctx.lineTo(x,y))
  ctx.closePath()
 }
 function mask(poly,blur){
  ctx.clearRect(0,0,w,h)
  ctx.fillStyle='white'
  ctx.filter='blur('+blur+'px)'
  trace(poly);ctx.fill()
  ctx.filter='none'
  const rgba=ctx.getImageData(0,0,w,h).data
  return Uint8Array.from({length:w*h},(_,i)=>rgba[i*4+3])
 }
 const lotMasks=lots.map(p=>mask(p,2)),stageMasks=grounds.map(p=>mask(p,7))
 const site=mask([[443,641],[587,380],[709,306],[930,375],[755,794]],12)
 const access=mask([[868,373],[1015,42],[1156,90],[1098,317],[921,372],[902,406]],3)
 const seeded=randomSeed(1023)
 // Fill small groups of bays progressively. Same ordering on the way out.
 const bays=Float32Array.from({length:220*128},()=>seeded())
 const peak=Math.max(1,...day.frames.map(f=>f.total))
 function lotFill({total,minute}){
  const full=clamp(total/peak),cars=full**.77
  const tents=day.attendance?(minute<=1380?clamp(full*1.65):1):0
  return (x,y,car,camp)=>{
   const patch=bays[Math.floor((y-.28*x+490)/12)*150+Math.floor((x+.26*y)/13)]
   return car*ramp((cars-patch)*14+.5)+camp*ramp((tents-patch)*14+.5)
  }
 }
 function terrain(frame,light,wet,cloud,lit){
  const {total,minute,zones}=frame
  const image=ctx.createImageData(w,h),data=image.data
  const members=zones.slice(0,3).map((z,i)=>clamp(z.n/[36000,7000,10500][i]))
  const full=clamp(total/peak),filled=lotFill(frame)
  const warm=Math.exp(-((minute-1140)**2)/8500)*(1-cloud)
  const traffic=clamp((zones[4].n)/2300)
  const night=1-light
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   const i=k*4
   const main=stageMasks[0][k]/255,small=stageMasks[1][k]/255,west=stageMasks[2][k]/255
   const inSite=site[k]/255,roads=access[k]/255
   const car=(lotMasks[0][k]+lotMasks[1][k])/255,camp=lotMasks[2][k]/255
   const ground=main+small+west
   const people=main*members[0]+small*members[1]+west*members[2]
   const taken=filled(x,y,car,camp)
   // Use the photograph's true light spill and real crowd texture, but
   // never carry a festival-sized audience into the empty closing shot.
   const spill=clamp((Math.max(dusk[i],dusk[i+1],dusk[i+2])-108)/118)
   const field=night*.86+cloud*.12
   const plaza=(.76*lit+.24*full)*(.48+.52*full)
   const blend=clamp(field*(1-clamp(inSite+car+camp+roads))+
    (1-clamp(ground))*inSite*plaza+people*(.42+.58*lit)+taken+
    roads*(.28*traffic+.72*lit))
   const bulbs=clamp(inSite+roads+camp+car)*spill*lit
   const base=(1-.12*wet-.075*cloud)
   const ambient=light*(1-.09*cloud)+night*.23
   const lamp=night*(.09*inSite+.035*roads+.68*bulbs)
   const sun=base*(ambient+lamp)
   const exposed=base*(light*1.25+night*.39+lamp)
   const fog=wet*(5+6*Math.sin(x/370+y/200+minute/20)**2)
   data[i]=mix(opening[i]*sun,dusk[i]*exposed,blend)*(1+.12*warm-.095*cloud)+fog+night*2
   data[i+1]=mix(opening[i+1]*sun,dusk[i+1]*exposed,blend)*(1-.05*warm)+fog+night*4
   data[i+2]=mix(opening[i+2]*sun,dusk[i+2]*exposed,blend)*(1-.15*warm+.14*cloud)+fog*1.22+night*10+cloud*4
   data[i+3]=255
  }
  ctx.putImageData(image,0,0)
 }

 function glow(x,y,r,color,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(.24,color+'80')
  g.addColorStop(1,color+'00')
  ctx.globalAlpha=clamp(alpha)
  ctx.fillStyle=g
  ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 // One visible speck represents a small group at this ground sampling distance.
 function audience(frame,light,wet,rng,ir=false){
  const {zones,total}=frame
  const tones=['#131321','#1d1b27','#211824','#252331','#3b2937','#432d37','#796058','#d6d3c7','#abb4c1','#914d64','#43375c']
  function speck(x,y){
   const size=.6+rng()*.95
   const tone=rng()**1.45
   if(ir)ctx.globalAlpha=.41+.55*tone
   else ctx.fillStyle=tones[Math.floor(tone*tones.length)]
   ctx.fillRect(x,y,size,size*(1.08+wet*.18))
  }
  if(ir)ctx.fillStyle='white'
  else ctx.globalAlpha=.5+.24*light
  function stream(count,x0,y0,x1,y1,width){
   for(let i=0;i<count;i++){
    const t=rng()
    speck(mix(x0,x1,t)+(rng()+rng()-1)*width,mix(y0,y1,t)+(rng()+rng()-1)*width)
   }
  }
  const gate=zones[4].n
  stream(gate/2,881,430,913,376,13)
  stream(gate/3,913,376,903,344,6)
  stream(gate/8,903,344,926,326,5)
  stream(gate/5,926,326,1082,294,4)
  stream(zones[3].n,674,621,739,598,9)
  const moving=zones[5].n*.33+total*.013
  stream(moving,754,618,806,532,11)
  stream(moving*.8,806,532,858,444,10)
  stream(moving*.3,715,552,753,504,6)
  stream(moving*.34,753,504,781,473,6)
  stream(moving*.21,782,470,820,414,6)
  stream(moving*.45,652,636,509,607,7)
  stream(moving*.55,656,456,725,397,7)
  stream(moving*.5,725,397,805,399,7)
  stream(moving*.35,725,397,752,495,6)
  stream(moving*.46,753,504,664,478,7)
  stream(moving*.4,689,522,635,585,8)
  for(let j=0;j<total/130;j++){
   const x=627+rng()*168,y=349+rng()*109
   if(x+y*.41<810||x+y*.41>968||y>431&&x>723)continue
   for(let n=0;n<5;n++)speck(x+rng()*6,y+rng()*7)
  }
  grounds.forEach((poly,s)=>{
   const [x,y]=stages[s],size=zones[s].n
   const radius=[127,56,95][s]*Math.sqrt(clamp(size/[36000,7300,12500][s]))
   ctx.save()
   trace(poly);ctx.clip()
   for(let j=0;j<size*.45;j++){
    const a=rng()*Math.PI*2,r=radius*(.18+rng()*.98)
    speck(x+Math.cos(a)*r,y+Math.sin(a)*r)
   }
   ctx.restore()
  })
  ctx.globalAlpha=1
 }

 function lighting(frame,lit,wet,rng){
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  const bulb=(x,y,n=1)=>{
   glow(x,y,19+wet*8,'#ff9941',lit*.22*n)
   glow(x,y,5,'#ffb964',lit*.73*n)
   glow(x,y,1.8,'#fff0c7',lit*n)
  }
  for(const [x,y,dx,dy,count] of [[908,383,5,-14,23],[928,325,15,-9.6,13],[926,337,14,-4,12],[1058,447,-3.6,16,29],[789,614,6,-14,15],[495,581,17,7,10],[883,399,-12,-4,9],[646,458,13,5,9],[633,656,-16,-7,9],[588,450,9,-11,4],[773,670,3,-13,7]]){
   for(let j=0;j<count;j++)bulb(x+j*dx,y+j*dy,.53+rng()*.53)
  }
  for(const [x,y] of [[781,472],[729,529],[654,589],[534,594],[807,532],[715,582],[821,447],[634,488],[766,488],[851,492],[561,560],[750,635],[907,372],[892,417],[759,509],[580,601],[809,452]])bulb(x,y,1.5)
  const palette=['#ed1766','#6728ec','#164fff','#da3b0d','#d2289e','#0078e9']
  stages.forEach(([x,y],s)=>{
   const active=frame.acts.find(a=>a.stage===s&&a.phase==='live')
   if(!active)return
   const color=palette[(s*2+Math.floor(frame.minute/20))%palette.length]
   const power=(.28+.72*lit)*(.67+active.score/240)
   glow(x,y,[85,42,58][s],color,power*.85)
   glow(x,y,24,color,power)
   const angle=[-.64,.27,-1.15][s]
   for(let j=-15;j<=15;j+=3){
    const u=x+j*Math.cos(angle),v=y+j*Math.sin(angle)
    glow(u,v,6,color,power*.9)
    glow(u,v,2.4,'#eedfff',power*(.35+.65*rng()))
   }
   if(active.kind==='event'&&/artificii/i.test(active.name)){
    for(const [u,v] of [[681,769],[779,755],[729,782]]){
     glow(u,v,57,'#ffaf70',.42)
     for(let i=0;i<320;i++){
      const a=rng()*Math.PI*2,r=9+30*rng()
      glow(u+Math.cos(a)*r,v+Math.sin(a)*r,1.5,'#ffc68b',rng())
     }
    }
   }
  })
  ctx.restore()
 }
 // Build an independent, white-hot intensity image. Alpha is projected hot
 // coverage, never brightness sampled from the RGB stage or its light spill.
 // These are relative, artistic intensities, not radiometric temperatures.
 function thermalFrame(frame,light,wet,rng){
  if(!thermal)throw Error('Lipsește referința termică a dronei.')
  const {minute,weather,acts,entering,leaving}=frame
  ctx.clearRect(0,0,w,h)
  audience(frame,light,wet,rng,true)
  // Warm equipment is compact. Large stage roofs and closed tents stay opaque.
  stages.forEach(([x,y],s)=>{
   const live=acts.find(a=>a.stage===s&&a.phase==='live')
   const power=live ? .92 : acts.some(a=>a.stage===s) ? .56 : .24
   const angle=[-.64,.27,-1.15][s]
   for(const offset of [-16,-12,14,17]){
    glow(x+offset*Math.cos(angle),y+offset*Math.sin(angle),4,'#ffffff',power)
   }
   if(live?.kind==='event'&&/artificii/i.test(live.name)){
    for(const [u,v] of [[681,769],[779,755],[729,782]]){
     for(let i=0;i<190;i++){
      const a=rng()*Math.PI*2,r=9+30*rng()
      glow(u+Math.cos(a)*r,v+Math.sin(a)*r,1.8,'#ffffff',.4+.6*rng())
     }
    }
   }
  })
  ctx.globalAlpha=1
  const heat=ctx.getImageData(0,0,w,h).data
  const result=ctx.createImageData(w,h),pixels=result.data
  const filled=lotFill(frame)
  // The ground cools more slowly than daylight fades. Wet surfaces lose
  // contrast. Fine mottling persists in fields and buildings after dark.
  const retained=1-ramp((minute-1060)/360)
  const warmth=clamp((weather.temp-17)/15)
  const contrast=.44+.44*retained+.12*warmth-.135*wet
  const offset=30+10*warmth+4*wet
  const engines=clamp((entering+leaving)/5300)
  const stageHeat=frame.zones.slice(0,3).map((z,s)=>clamp(z.n/[38000,7500,14300][s]))
  const noise=randomSeed(84273+minute)
  const grain=randomSeed(17143+minute)
  const stride=w*4
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   const i=k*4,a=i+3
   const sample=thermal[i]
   const machine=clamp((sample-181)/60)*site[k]/255
   let background=mix(offset+(sample-40)*contrast,218,machine*.87)
   const car=(lotMasks[0][k]+lotMasks[1][k])/255,camp=lotMasks[2][k]/255
   if(car||camp){
    // Recover the fine silhouettes of the parked vehicles and tent rows
    // only within their GIS footprints. Suppress the central lane lamps.
    const coverage=filled(x,y,car,camp)
    const detail=Math.min(dusk[i],dusk[i+1],dusk[i+2])
    const material=camp>car ? 42+.40*detail : 40+detail*(.44+.27*engines)
    background=mix(background,material+14*retained-8*wet,coverage)
   }
   let value=background
   if(x>420&&x<1110&&y>250&&y<855){
    // Approximate sub-pixel mixing in the detector instead of outlining
    // groups or turning the occupied ground into a uniform white polygon.
    const coverage=(.48*heat[a]+.13*(heat[a-4]+heat[a+4]+heat[a-stride]+heat[a+stride]))/255
    // At the stage fronts the sensor also picks up the unresolved
    // audience between samples. Taper along the barriers, not in a disc.
    const density=(stageMasks[0][k]*stageHeat[0]+stageMasks[1][k]*stageHeat[1]+stageMasks[2][k]*stageHeat[2])/255
    const exposed=clamp((sample-17)/35)*(1-clamp((Math.max(opening[i],opening[i+1],opening[i+2])-164)/60))
    const diffuse=density*(.28+grain()*.52)
    const signal=mix(diffuse,1,clamp(coverage*1.09))
    const body=232-9*warmth-10*wet+16*grain()
    value=mix(background,body,signal*exposed)
   }
   const signal=value+(noise()+noise()-1)*8
   pixels[i]=pixels[i+1]=pixels[i+2]=signal
   pixels[a]=255
  }
  ctx.putImageData(result,0,0)
 }
 return function drawFrame(frame,mode='rgb'){
  const {minute:t,weather}=frame
  const wet=weather.kind==='storm'?1.35:Number(weather.kind==='rain')
  const cloud=wet||Number(weather.kind==='cloudy')*.7
  const light=1-ramp((t-1100)/215)+.42*ramp((t-1660)/100)
  const lit=ramp((t-1100)/150)*(1-.38*ramp((t-1620)/120))
  const rng=randomSeed(5723+t)
  if(mode==='thermal')return thermalFrame(frame,light,wet,rng)
  terrain(frame,light,wet,cloud,lit)
  audience(frame,light,wet,rng)
  lighting(frame,lit,wet,rng)
 }
}
