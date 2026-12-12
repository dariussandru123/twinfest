// One synthetic forecast per festival day, with the same extended clock as the lineup.
// Generate complete weather fronts so that scrubbing back always reproduces a frame.
export const weatherNames={clear:'Senin',cloudy:'Înnorat',heat:'Caniculă',rain:'Ploaie',storm:'Furtună'}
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
