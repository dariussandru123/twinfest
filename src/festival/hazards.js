// Demo hazards for live monitoring. A hazard never raises an alert itself: it only changes what the
// sensors report (camera headcounts, the weather station, the drone's thermal camera). The alert
// rules read those readings like they would read real ones, so every alert is "caught" by monitoring.
// Zones follow the NIBIRU slots: 0–2 stages, 3 bar, 4 exit, 5 central alley.

export const hazardNames={
  surge:'Public peste capacitate',queue:'Coadă la bar',signal:'Cameră fără semnal',emptying:'Golire bruscă',
  fight:'Conflict în public',rain:'Ploaie puternică',hotspot:'Punct fierbinte',storm:'Avertizare de furtună',
  person:'Persoană în vegetație'
}
// Ramp in, hold, ramp out (seconds) of each effect.
// Ramps are short so each alert follows within seconds of its hazard during a demo.
const shape={surge:[25,75,60],queue:[20,75,60],emptying:[8,60,60],fight:[6,45,45],
  rainfall:[30,300,150],rainCrowd:[90,270,180],heat:[60,90,90],gust:[60,380,120],evacuation:[200,200,180]}
const RAIN_LAG=15,EVACUATION_LAG=45,WARNING=445,SIGNAL=90,PERSON=180
const span=([a,h,b],lag=0)=>lag+a+h+b
const durations={surge:span(shape.surge),queue:span(shape.queue),signal:SIGNAL,emptying:span(shape.emptying),
  fight:span(shape.fight),rain:span(shape.rainCrowd,RAIN_LAG),hotspot:span(shape.heat),storm:span(shape.evacuation,EVACUATION_LAG),person:PERSON}
const fires=[{zone:3,place:'grătarele din zona de servire'},{zone:0,place:'generatorul din spatele scenei principale'},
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
// `spots` are vegetation places from ./thermal-spots, needed only by the person hazard.
export function makeHazard(kind,start,r=Math.random,{spots=[]}={}){
  const base={id:kind+'-'+start+'-'+(serial++),kind,start,end:start+durations[kind]}
  switch(kind){
    case 'surge':return {...base,zone:1,peak:1.13+.07*r()}
    case 'queue':return {...base,zone:3,peak:1.2+.1*r()}
    case 'signal':return {...base,camera:Math.floor(r()*SECTORS.reduce((a,b)=>a+b))}
    case 'emptying':return {...base,zone:pick([0,2],r),peak:.42+.08*r()}
    case 'fight':{const zone=pick([0,1,2],r);return {...base,zone,sector:1+Math.floor(r()*(SECTORS[zone]-2))}}
    case 'rain':return {...base,peak:8+6*r()}
    case 'hotspot':return {...base,...pick(fires,r),peak:95+15*r()}
    case 'storm':return {...base,gust:75+5*Math.round(4*r())}
    // Someone lying still in the bushes: a warm body where nobody should be.
    case 'person':return spots.length?{...base,spot:pick(spots,r),angle:Math.round(r()*360),temp:34.6+.8*r()}:null
  }
  throw new Error('Hazard necunoscut: '+kind)
}
// One run: every hazard once, at random gaps, with rain and then the storm as the finale.
// It opens with the person in the bushes when the plan has vegetation, otherwise with a hazard caught
// within seconds, so the first alert follows the button press.
export function hazardRun(seed,at,{spots=[]}={}){
  const r=random(seed),order=['surge','queue','signal','emptying','fight','hotspot',...(spots.length?['person']:[])]
  for(let i=order.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  const first=order.includes('person')?order.indexOf('person'):order.findIndex(kind=>kind==='emptying'||kind==='fight')
  order.unshift(...order.splice(first,1))
  let t=at+2+Math.round(r()*3)
  const run=[],busy=h=>run.some(other=>zoneOf(other)!=null&&zoneOf(other)===zoneOf(h)&&other.end>h.start)
  // Two hazards in the same zone at once would hide each other (an offline camera hides a fight),
  // so take the next hazard that fits a free zone, and wait only when none does.
  while(order.length){
    let hazard=null
    for(const [i,kind] of order.entries()){
      for(let tries=0;tries<8&&!hazard;tries++){const h=makeHazard(kind,t,r,{spots});if(!busy(h))hazard=h}
      if(hazard){order.splice(i,1);break}
    }
    if(!hazard){t+=10;continue}
    run.push(hazard)
    t+=25+Math.round(r()*20)
  }
  for(const kind of ['rain','storm']){
    run.push(makeHazard(kind,t,r))
    t+=55+Math.round(r()*15)
  }
  return run
}
// The zone whose cameras a hazard changes (thermal-only hazards change none).
export function zoneOf(hazard){
  if(hazard.kind==='hotspot'||hazard.kind==='person')return null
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
  const hotspots=[],bodies=[]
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
    // The thermal tracker reports a human-sized warm signature and when it first saw it.
    if(h.kind==='person')bodies.push({id:h.id,spot:h.spot,angle:h.angle,since:h.start,area:.7,temp:Math.round((h.temp+.3*Math.sin(dt/17))*10)/10})
  }
  return {rain:Math.round(rain*10)/10,wind:Math.round(wind),warning,hotspots,bodies}
}
