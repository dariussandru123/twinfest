// One synthetic forecast per festival day, with the same extended clock as the lineup.
// Generate complete weather fronts so that scrubbing back always reproduces a frame.
export const weatherNames={clear:'Senin',cloudy:'Înnorat',rain:'Ploaie',storm:'Furtună',heat:'Caniculă'}
// Editor presets and response curves are assumptions for this simulation.
export const extremeHeat=38
export const weatherPresets={...weatherNames,extreme:'Caniculă extremă'}
export function weatherPreset(key,minute){
  if(key==='heat'||key==='extreme')return {kind:'heat',temp:key==='heat'?33:39}
  const hour=minute/60
  const cooling=Math.round(Math.min(8,Math.abs(hour-15)*.8))
  const temp={clear:30-cooling,cloudy:26-cooling,rain:23-Math.round(.75*cooling),storm:20-Math.round(.5*cooling)}
  return {kind:key,temp:temp[key]}
}
export function weatherLevel({kind,temp}){
  if(kind==='storm')return 'storm'
  if(temp>=extremeHeat)return 'extreme'
  return kind
}
export const weatherLabel=weather=>weather.kind==='heat'?weatherPresets[weatherLevel(weather)]:weatherNames[weather.kind]

function ramp(value){
  const t=Math.max(0,Math.min(1,value))
  return t*t*(3-2*t)
}
// Ordinary rain and warm summer temperatures cause small changes.
// Strong heat builds continuously, even for a manually edited clear sky.
export function weatherImpact({kind,temp}){
  const storm=kind==='storm'
  const wet=storm?1:kind==='rain' ? .045:0
  const extreme=storm?0:ramp((temp-35)/5)
  const heat=storm?0:.1*ramp((temp-29)/5)+.9*ramp((temp-34)/6)
  return {wet,heat,extreme,storm}
}

function pattern(high,start=32,duration=0,storm=false){
  return Array.from({length:25},(_,i)=>{
    const h=i+6
    const base=high-Math.round(Math.min(12,Math.abs(h-15)*.88))
    const wet=h>=start&&h<start+duration
    const cloudy=h===start-1||h===start+duration
    const kind=wet?(storm&&h===start?'storm':'rain'):cloudy?'cloudy':base>=32?'heat':'clear'
    return {minute:h*60,kind,temp:base-(wet?4:cloudy?2:0)}
  })
}
export const initialWeather=()=>[pattern(31,20,2),pattern(30,24,2),pattern(35,21,3,true)]
// The last hours of a festival day use 24:00, 25:00, ... internally.
export function weatherRange(forecast,from,until,close,kind,temp){
  if(!Object.hasOwn(weatherNames,kind)||!Number.isInteger(temp)||temp< -50||temp>55||from>=until)return forecast
  const first=Math.floor(from/60)*60
  return forecast.map(slot=>slot.minute>=first&&(slot.minute<until||until===close&&slot.minute===close)
    ?{minute:slot.minute,kind,temp}:slot)
}

const weatherKey='festival-twin:weather:v1'
export function loadWeather(){
  const defaults=initialWeather()
  try{
    const saved=JSON.parse(globalThis.localStorage?.getItem(weatherKey)??'null')
    return defaults.map((day,i)=>{
      const rows=saved?.[i]
      return Array.isArray(rows)&&rows.length===day.length&&rows.every((r,j)=>
        r?.minute===day[j].minute&&Object.hasOwn(weatherNames,r.kind)&&Number.isInteger(r.temp)&&r.temp>=-50&&r.temp<=55
      )?rows:day
    })
  }catch{return defaults}
}
export function saveWeather(days){
  try{globalThis.localStorage?.setItem(weatherKey,JSON.stringify(days))}catch{/* Session only when storage is disabled. */}
}

export function randomWeather(previous,minute,random=Math.random){
  const at=Math.max(0,Math.min(24,Math.floor(minute/60)-6))
  const h=at+6,was=previous[at].kind
  const wet=was==='clear'||was==='heat'||was==='cloudy'&&random()<.5
  const high=26+Math.floor(random()*8)
  const start=wet?h-Math.floor(random()*2):h>=21?16:24
  const next=pattern(high,start,2+Math.floor(random()*3),random()<.35)
  // Even when the random front ends at the cursor, give the operator a different condition.
  return next[at].kind!==was?next:pattern(high,h,2,true)
}
