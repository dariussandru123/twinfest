import {localEnv} from './env.mjs'
import {popularity} from './src/festival/popularity.js'

// Artist lookups for the lineup, done on the server so keys never reach the browser.
//   GET /api/artists/search?q=name             → Deezer candidates (no key needed)
//   GET /api/artists/profile?name=…&deezer=id  → Deezer + Last.fm data and a 0–100 popularity
// Successful answers are cached in memory for a day; failures are not cached.
const DEEZER='https://api.deezer.com/',LASTFM='https://ws.audioscrobbler.com/2.0/',DAY=864e5
const cache=new Map()
export const fold=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
async function remember(key,load,keep=()=>true){
  const hit=cache.get(key)
  if(hit&&Date.now()-hit.at<DAY)return hit.value
  const value=await load()
  if(!keep(value))return value
  cache.set(key,{at:Date.now(),value})
  if(cache.size>3000)cache.delete(cache.keys().next().value)
  return value
}
async function getJSON(url,signal){
  const response=await fetch(url,{signal,redirect:'error',headers:{Accept:'application/json'}})
  const body=await response.json().catch(()=>null)
  return {status:response.status,body}
}
const card=a=>({deezer:a.id,name:a.name,picture:a.picture_medium||a.picture||'',fans:a.nb_fan??0,albums:a.nb_album??0,link:a.link||''})
async function deezerSearch(q,signal){
  const {status,body}=await getJSON(DEEZER+'search/artist?limit=6&q='+encodeURIComponent(q),signal)
  if(status!==200||!body||body.error)throw Error('deezer')
  return (body.data||[]).map(card)
}
async function deezerArtist(id,signal){
  const {status,body}=await getJSON(DEEZER+'artist/'+id,signal)
  if(status!==200||!body||body.error)return null
  return card(body)
}
// Last.fm error 6 means "artist not found"; anything else (bad key, rate limit) is reported, not hidden.
async function lastfm(name,key,signal){
  if(!key)return null
  const {body}=await getJSON(LASTFM+'?method=artist.getinfo&autocorrect=1&format=json&api_key='+encodeURIComponent(key)+'&artist='+encodeURIComponent(name),signal)
  if(body?.error===6)return {found:false}
  if(body?.error===10||body?.error===26)return {found:false,error:'Cheia Last.fm nu este validă.'}
  if(!body?.artist)return {found:false,error:'Last.fm nu a răspuns.'}
  const a=body.artist
  return {found:true,name:a.name,listeners:+a.stats?.listeners||0,plays:+a.stats?.playcount||0,
    tags:(a.tags?.tag||[]).map(t=>t.name).filter(Boolean).slice(0,5),url:a.url||''}
}
export async function profile({name,deezer:id},key,signal){
  let match=id?await deezerArtist(id,signal):null,approx=false
  if(!match){
    const list=await deezerSearch(name,signal)
    match=list.find(a=>fold(a.name)===fold(name))||list[0]||null
    approx=!!match&&fold(match.name)!==fold(name)
  }
  // With an uncertain Deezer match, ask Last.fm for the name as typed.
  const lf=await lastfm(approx||!match?name:match.name,key,signal).catch(()=>({found:false,error:'Last.fm nu a răspuns.'}))
  const found=!!match||!!lf?.found
  return {query:name,name:match?.name||lf?.name||name,found,approx,deezer:match,lastfm:lf,
    popularity:popularity({fans:match?.fans,listeners:lf?.found?lf.listeners:undefined}),checked:Date.now()}
}
export async function artistRoute(req,res,loadEnv=localEnv){
  const reply=(status,data)=>{
    if(!res.destroyed)res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'}).end(JSON.stringify(data))
  }
  if(req.method!=='GET')return reply(405,{error:'Metodă nepermisă.'})
  const url=new URL(req.url,'http://localhost')
  const env=await loadEnv(),key=env.LASTFM_API_KEY
  if(url.pathname==='/api/artists/status')return reply(200,{lastfm:!!key,openrouter:!!env.OPENROUTER_API_KEY})
  const q=String(url.searchParams.get('q')??url.searchParams.get('name')??'').trim().slice(0,100)
  if(fold(q).length<2)return reply(400,{error:'Scrie cel puțin două litere.'})
  const controller=new AbortController()
  res.on('close',()=>controller.abort())
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])
  try{
    if(url.pathname==='/api/artists/search')
      return reply(200,{results:await remember('s:'+fold(q),()=>deezerSearch(q,signal)),lastfm:!!key})
    if(url.pathname==='/api/artists/profile'){
      const id=Number.parseInt(url.searchParams.get('deezer'),10)
      const deezer=Number.isSafeInteger(id)&&id>0?id:0
      return reply(200,await remember('p:'+deezer+':'+fold(q)+':'+(key?'lf':''),()=>profile({name:q,deezer},key,signal),value=>!value.lastfm?.error))
    }
    reply(404,{error:'Rută necunoscută.'})
  }catch(e){
    if(!controller.signal.aborted)reply(502,{error:e.name==='TimeoutError'?'Deezer și Last.fm nu au răspuns în 15 secunde.':'Nu am putut contacta Deezer. Verifică conexiunea la internet.'})
  }
}
