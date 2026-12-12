// Shared by the server (artists.mjs) and the browser. No imports, so Node can load it directly.
// Popularity 0–100 on a log scale of public audience sizes: 1,000 → 0, 10,000,000 → 100.
// It averages Deezer fans and Last.fm listeners, whichever are known.
const scale=n=>n==null||!Number.isFinite(+n)?null:+n<=0?0:Math.max(0,Math.min(100,(Math.log10(+n)-3)/4*100))
export function popularity({fans,listeners}={}){
  const parts=[scale(fans),scale(listeners)].filter(v=>v!=null)
  return parts.length?Math.round(parts.reduce((a,b)=>a+b,0)/parts.length):null
}
// Attraction 1–5, the scale the planner already uses.
export const attraction=p=>p==null?null:Math.max(1,Math.min(5,Math.ceil(p/20)||1))
// Back from a manual 1–5 attraction to a popularity, for artists with no data found.
export const fromAttraction=a=>Math.max(0,Math.min(100,a*20-10))
// Share of the day's participants who want to see the day's headliner.
export const HEADLINER=.9
// Pull of an act relative to the day's headliner: the square root of their audience ratio.
// 25 popularity points are a tenfold audience, so 10× fewer fans draw about a third of the crowd.
export const pull=(p,top)=>10**((p-top)/50)
