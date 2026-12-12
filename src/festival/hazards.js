// Demo hazards for live monitoring. A hazard never raises an alert itself: it only changes what the
// sensors report (camera headcounts, the weather station, the drone's thermal camera). The alert
// rules read those readings like they would read real ones, so every alert is "caught" by monitoring.
// Zones follow the NIBIRU slots: 0–2 stages, 3 bar, 4 exit, 5 central alley.

export const hazardNames={
  surge:'Public peste capacitate',queue:'Coadă la bar',signal:'Cameră fără semnal',emptying:'Golire bruscă',
  fight:'Conflict în public',rain:'Ploaie puternică',hotspot:'Punct fierbinte',storm:'Avertizare de furtună'
}
// Ramp in, hold, ramp out (seconds) of each effect.
const shape={surge:[60,120,90],queue:[45,120,60],emptying:[40,120,90],fight:[15,75,60],
  rainfall:[90,300,150],rainCrowd:[150,270,180],heat:[150,60,90],gust:[60,380,120],evacuation:[200,200,180]}
const RAIN_LAG=30,EVACUATION_LAG=45,WARNING=445,SIGNAL=150
const span=([a,h,b],lag=0)=>lag+a+h+b
const durations={surge:span(shape.surge),queue:span(shape.queue),signal:SIGNAL,emptying:span(shape.emptying),
  fight:span(shape.fight),rain:span(shape.rainCrowd,RAIN_LAG),hotspot:span(shape.heat),storm:span(shape.evacuation,EVACUATION_LAG)}
const spots=[{zone:3,place:'grătarele din zona de servire'},{zone:0,place:'generatorul din spatele scenei principale'},
  {zone:4,place:'containerele de gunoi de lângă ieșire'}]
const SECTORS=[16,6,4,1,2,1]

export function random(seed){
  let a=seed>>>0
  return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
}
const smooth=x=>x*x*(3-2*x)
// 0 → 1 → 0 over the ramp-in, hold and ramp-out phases, starting dt seconds after the hazard.
export function envelope(dt,[a,h,b]){
  if(dt<0||dt>=a+h+b)return 0
  if(dt<a)return smooth(dt/a)
  if(dt<a+h)return 1
  return 1-smooth((dt-a-h)/b)
}
const pick=(list,r)=>list[Math.floor(r()*list.length)]
let serial=0
export function makeHazard(kind,start,r=Math.random){
  const base={id:kind+'-'+start+'-'+(serial++),kind,start,end:start+durations[kind]}
  switch(kind){
    case 'surge':return {...base,zone:1,peak:1.13+.07*r()}
    case 'queue':return {...base,zone:3,peak:1.2+.1*r()}
    case 'signal':return {...base,camera:Math.floor(r()*SECTORS.reduce((a,b)=>a+b))}
    case 'emptying':return {...base,zone:pick([0,2],r),peak:.42+.08*r()}
    case 'fight':{const zone=pick([0,1,2],r);return {...base,zone,sector:1+Math.floor(r()*(SECTORS[zone]-2))}}
    case 'rain':return {...base,peak:8+6*r()}
    case 'hotspot':return {...base,...pick(spots,r),peak:95+15*r()}
    case 'storm':return {...base,gust:75+5*Math.round(4*r())}
  }
  throw new Error('Hazard necunoscut: '+kind)
}
// One run: every hazard once, at random gaps, with rain and then the storm as the finale.
export function hazardRun(seed,at){
  const r=random(seed),order=['surge','queue','signal','emptying','fight','hotspot']
  for(let i=order.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  let t=at+8+Math.round(r()*10)
  const run=[]
  for(const kind of [...order,'rain','storm']){
    // Two hazards in the same zone at once would hide each other (an offline camera hides a fight).
    let hazard
    for(let tries=1;tries<=40;tries++){
      hazard=makeHazard(kind,t,r)
      if(!run.some(h=>zoneOf(h)!=null&&zoneOf(h)===zoneOf(hazard)&&h.end>hazard.start))break
      if(tries%5===0)t+=30
    }
    run.push(hazard)
    t+=kind==='rain'?150+Math.round(r()*60):40+Math.round(r()*50)
  }
  return run
}
// The zone whose cameras a hazard changes (the thermal hotspot changes none).
export function zoneOf(hazard){
  if(hazard.kind==='hotspot')return null
  if(hazard.zone!=null)return hazard.zone
  if(hazard.camera==null)return null
  let n=hazard.camera
  for(let zone=0;zone<SECTORS.length;zone++){if(n<SECTORS[zone])return zone;n-=SECTORS[zone]}
  return null
}
const live=(hazards,t)=>hazards.filter(h=>t>=h.start&&t<h.end)

// Multiplier on the headcount one camera sees in its sector at time t.
export function crowdFactor(hazards,zone,sector,t){
  let f=1
  for(const h of live(hazards,t)){
    const dt=t-h.start
    switch(h.kind){
      case 'surge':case 'queue':if(zone===h.zone)f*=1+(h.peak-1)*envelope(dt,shape[h.kind]);break
      case 'emptying':if(zone===h.zone)f*=1-h.peak*envelope(dt,shape.emptying);break
      case 'fight':if(zone===h.zone){
        const e=envelope(dt,shape.fight)
        if(sector===h.sector)f*=1-.5*e
        else if(Math.abs(sector-h.sector)===1)f*=1+.14*e
      }break
      case 'rain':{
        // People leave the open stages for the covered bar and the exits.
        const e=envelope(dt-RAIN_LAG,shape.rainCrowd)
        f*=zone<3?1-.2*e:zone===3?1+.65*e:1+.3*e
      }break
      case 'storm':{
        const e=envelope(dt-EVACUATION_LAG,shape.evacuation)
        // Everyone passes the exit on the way out and back in.
        f*=zone===4?1+7.2*e*(1-e):1-(zone<3?.85:zone===3?.6:.7)*e
      }break
    }
  }
  return f
}
// When a camera is offline, the time of its last frame; otherwise null.
export function lostSince(hazards,camera,t){
  const h=live(hazards,t).find(h=>h.kind==='signal'&&h.camera===camera)
  return h?h.start:null
}
// Weather station, warning feed and the drone's thermal camera at time t.
export function conditions(hazards,t){
  const now=live(hazards,t)
  let rain=0,wind=12+3*Math.sin(t/97)+2*Math.sin(t/23),warning=null
  const hotspots=[]
  for(const h of now){
    const dt=t-h.start
    if(h.kind==='rain')rain+=h.peak*envelope(dt,shape.rainfall)
    if(h.kind==='storm'){
      wind+=(h.gust-12)*envelope(dt,shape.gust)
      if(dt<WARNING)warning={id:h.id,start:h.start,until:h.start+WARNING,gust:h.gust}
    }
    if(h.kind==='hotspot'){
      const e=envelope(dt,shape.heat)
      hotspots.push({id:h.id,zone:h.zone,place:h.place,temp:Math.round(32+(h.peak-32)*e),area:Math.round(1+8*e)})
    }
  }
  return {rain:Math.round(rain*10)/10,wind:Math.round(wind),warning,hotspots}
}
