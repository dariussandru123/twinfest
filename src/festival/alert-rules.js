import {Crew as Users,Wave as Activity,Camera as Video} from '../signs'
import {CloudRain,CloudLightning,Flame,ShieldAlert,TrendingDown,PersonStanding} from 'lucide-react'
import {colors,fmt} from './ui'
import {snapshot,clock} from './monitoring'

// Alert rules for live monitoring. They read only what the sensors report (camera headcounts,
// the weather station, the drone's thermal camera), never the demo hazards behind them.
const tone={'Critică':colors[4],'Ridicată':colors[2],'Tehnică':colors[3]}
const pct=n=>(n>0?'+':'')+n+'%'
const number=n=>String(n).replace('.',',')
const DROP_WINDOW=180,FIGHT_WINDOW=90,STILL=10

export function demoIssues(monitor){
  const {at,slots,hazards=[],conditions:c={},zones}=monitor
  const cache=new Map(),back=s=>{if(!cache.has(s))cache.set(s,snapshot(at-s,slots,hazards));return cache.get(s)}
  const result=[],add=(key,fields)=>result.push({key,id:key,when:clock(at),color:tone[fields.level],...fields})
  const name=i=>zones.find(z=>z.index===i)?.name
  const storm=c.warning

  if(storm){
    // Compare the same zones before and after, so a lost camera does not count as people leaving.
    const before=back(at-storm.start),both=zones.filter(z=>z.n!=null&&before.zones.find(b=>b.index===z.index)?.n!=null)
    const sum=list=>list.reduce((n,z)=>n+z.n,0),then=sum(both.map(z=>before.zones.find(b=>b.index===z.index)))
    const gone=then?Math.round(100*(1-sum(both)/then)):0
    add('storm',{title:'Avertizare meteo · cod portocaliu',level:'Critică',icon:CloudLightning,team:'Dispecerat',site:'Tot festivalul',zone:null,
      desc:'Furtună cu rafale de până la '+storm.gust+' km/h și descărcări electrice, valabilă până la '+clock(storm.until,true)+'. Vântul măsurat acum: '+c.wind+' km/h. '+
        (gone>=3?'Evacuare în curs: '+gone+'% din publicul zonelor acoperite a plecat.':'Opriți concertele, pregătiți evacuarea și anunțați toată echipa.')})
  }
  if(c.rain>=4){
    const then=back(DROP_WINDOW),change=i=>{const a=then.zones.find(z=>z.index===i)?.n,b=zones.find(z=>z.index===i)?.n;return a&&b!=null?Math.round(100*(b/a-1)):null}
    const bar=change(3),stage=change(0)
    add('rain',{title:'Ploaie puternică',level:'Ridicată',icon:CloudRain,team:'Coordonare teren',site:'Tot festivalul',zone:name(3)?3:null,
      desc:'Stația meteo măsoară '+number(c.rain)+' mm/h. '+(bar!=null&&stage!=null?'Publicul se adăpostește: '+name(3)+' '+pct(bar)+', '+name(0)+' '+pct(stage)+' față de acum 3 minute.':'Urmăriți zonele acoperite și ieșirile.')})
  }
  for(const h of c.hotspots||[]){
    if(h.temp<60)continue
    const earlier=back(60).conditions.hotspots.find(p=>p.id===h.id)?.temp??32,rise=h.temp-earlier
    add('hot-'+h.zone,{title:'Punct fierbinte · termoviziune',level:h.temp>=85?'Critică':'Ridicată',icon:Flame,team:'Echipă tehnică',site:name(h.zone)||'Teren',zone:h.zone,
      desc:'Drona 01 vede în termoviziune ≈'+h.temp+' °C pe ≈'+h.area+' m², la '+h.place+'. '+
        (rise>0?'Temperatura a crescut cu '+rise+' °C în ultimul minut.':'Temperatura scade: focul pare sub control.')})
  }
  // A human-sized warm signature in vegetation that has not moved: someone may be lying there hurt.
  for(const b of c.bodies||[]){
    const still=at-b.since,s=b.spot
    if(still<STILL)continue
    add('person-'+s.id,{title:'Posibilă persoană rănită · termoviziune',level:'Critică',icon:PersonStanding,team:'Coordonare teren',
      site:'Vegetație lângă '+s.near,zone:s.zone,thermal:{spot:s,angle:b.angle,temp:b.temp,since:b.since},
      desc:'Drona 01 vede în termoviziune o semnătură umană (≈'+number(b.temp)+' °C, ≈'+number(b.area)+' m²) în vegetația de lângă '+s.near+
        (s.path!=null?', la ≈'+s.path+' m de cea mai apropiată alee':'')+'. Nu s-a mișcat de '+still+' s și este departe de public. '+
        'Poate fi o persoană căzută sau rănită. Trimiteți o echipă să investigheze.'})
  }
  for(const z of zones){
    const site=z.name,zone=z.index
    if(z.n===null){
      const lost=z.sources.filter(s=>!s.online),cam=lost[0]??z.sources[0]
      add('signal-'+zone,{title:'Semnal video întrerupt',level:'Tehnică',icon:Video,team:'Echipă tehnică',site,zone,
        desc:'Ultimul cadru de la '+lost.map(s=>s.id).concat(lost.length?[]:[cam.id]).join(', ')+' a sosit la '+clock(cam.t)+'. Zona a fost exclusă din estimare.'})
      continue
    }
    if(z.n>z.cap)add('cap-'+zone,{title:'Public peste capacitate',level:'Critică',icon:Users,team:'Coordonare teren',site,zone,
      desc:'Aproximativ '+fmt(z.n)+' de persoane în zona publicului, la o capacitate configurată de '+fmt(z.cap)+'. Ocupare estimată de '+z.v+'%.'})
    else if(zone===3&&z.v>=80)add('queue-'+zone,{title:'Aglomerație la servire',level:'Ridicată',icon:Activity,team:'Coordonare teren',site,zone,
      desc:'Camerele indică aproximativ '+fmt(z.n)+' de persoane în zona de așteptare. Ocuparea estimată de '+z.v+'% a depășit pragul de 80%.'})
    // Only stages can empty suddenly; bars and exits drain after every rush. An evacuation empties
    // every zone on purpose, and the warning alert covers it.
    if(zone>2||storm||!z.sources.every(s=>s.online))continue
    let peak=null
    for(let s=15;s<=DROP_WINDOW;s+=15){const p=back(s).zones.find(p=>p.index===zone);if(p?.n!=null&&(!peak||p.n>peak.n))peak={n:p.n,t:at-s}}
    if(peak&&peak.n>=200&&z.n<=.7*peak.n){
      add('drop-'+zone,{title:'Golire bruscă a zonei',level:'Critică',icon:TrendingDown,team:'Coordonare teren',site,zone,
        desc:'Publicul a scăzut de la ≈'+fmt(peak.n)+' ('+clock(peak.t)+') la ≈'+fmt(z.n)+', adică '+pct(Math.round(100*(z.n/peak.n-1)))+', cu toate cele '+z.sources.length+
          ' camere online. Nu este o pierdere de semnal. Verificați cauza: incident pe scenă, oprirea concertului sau o evacuare spontană.'})
      continue
    }
    if(z.sources.length<4)continue
    // A sector that empties while the zone total holds: a ring opening in the crowd.
    let worst=null
    for(const src of z.sources){
      for(let s=15;s<=FIGHT_WINDOW;s+=15){
        const then=back(s),before=then.sources.find(p=>p.id===src.id)?.estimate,whole=then.zones.find(p=>p.index===zone)?.n
        if(!before||!whole||Math.abs(z.n/whole-1)>.12)continue
        const drop=1-src.estimate/before
        if(drop>=.4&&(!worst||drop>worst.drop))worst={drop,src,seconds:s}
      }
    }
    if(worst)add('fight-'+zone,{sector:worst.src.sector,title:'Posibil conflict în public',level:'Critică',icon:ShieldAlert,team:'Coordonare teren',site,zone,
      desc:'Sectorul '+(worst.src.sector+1)+' ('+worst.src.id+') s-a golit cu '+Math.round(100*worst.drop)+'% în cel mult '+worst.seconds+' s, iar totalul zonei a rămas stabil (≈'+fmt(z.n)+
        '). Tiparul indică un cerc gol în mulțime, ca la o altercație sau o persoană căzută. Trimiteți cea mai apropiată echipă.'})
  }
  return result
}

// Only confirmed, reversible conditions use the festival clock. A missing
// reading alone is not confirmation. Other issues stay open for review.
export const REVIEW_MS=30000
export const RECOVERY_MINUTES=3

function recoveryFor(item,monitor){
  const {minute,barrier,ended}=monitor.live
  const previous=item.recovery?.since
  const since=previous<=minute?previous:minute
  if(item.key==='live:rail'){
    // The schedule merges overlapping train passages. Use the actual end
    // of the interval even if the tab skipped a few virtual minutes.
    const end=item.barrierEnd??monitor.model?.result.barriers.find(b=>'rail-'+b.start===item.sourceId)?.end
    if(barrier&&(end==null||end+RECOVERY_MINUTES>barrier.start))return null
    if(ended&&end>minute)return null
    return {since:end<=minute?end:since,title:'Barieră ridicată'}
  }
  if(item.key==='live:loss-'+item.zone){
    const zone=monitor.zones.find(z=>z.index===item.zone)
    if(zone?.n==null||!zone.sources.length||!zone.sources.every(s=>s.online))return null
    return {since,title:'Semnal video restabilit'}
  }
  return null
}

export function advanceAlertLog(previous,detected,status,at,monitor){
  let next=status
  const {demo,minute}=monitor.live
  // The exercise has a different clock. Never compare its time to a live incident.
  const prior=demo?previous:previous.map(item=>{
    if(status[item.id]?.state==='Rezolvată'||!item.discrete)return item
    const recovery=recoveryFor(item,monitor)
    if(!recovery)return item.recovery?{...item,recovery:null}:item
    recovery.due=recovery.since+RECOVERY_MINUTES
    if(minute>=recovery.due){
      if(next===status)next={...status}
      next[item.id]={state:'Rezolvată',team:status[item.id]?.team||item.team,automaticAt:recovery.due}
    }
    if(item.recovery?.since===recovery.since)return item
    return {...item,recovery,review:false,quietSince:item.quietSince??at}
  })
  // Preserve the array when nothing changed so a quiet timelapse doesn't rewrite the journal.
  const rows=prior.every((item,i)=>item===previous[i])?previous:prior
  return {issues:trackIssues(rows,detected,next,at),status:next}
}

export function trackIssues(previous,detected,status,at){
  const pending=new Map(detected.map(d=>[d.key,d]))
  const latest=new Set()
  let changed=false
  const rows=previous.map(item=>{
    // Earlier occurrences stay in the journal unchanged.
    if(latest.has(item.key))return item
    latest.add(item.key)
    const reading=pending.get(item.key)
    const quiet=item.quietSince!=null&&at-item.quietSince>=REVIEW_MS
    const resolved=status[item.id]?.state==='Rezolvată'
    if(!reading){
      if(item.recovery)return item
      if(item.quietSince!=null&&(!quiet||item.review))return item
      changed=true
      return {...item,quietSince:item.quietSince??at,review:quiet}
    }
    const escalated=reading.level==='Critică'&&item.level!=='Critică'
    // A distinct scheduled train or a fresh outage has its own occurrence.
    if(resolved&&(status[item.id].automaticAt!=null||quiet||escalated||(reading.discrete&&reading.id!==item.sourceId)))return item
    pending.delete(item.key)
    if(resolved&&item.quietSince==null)return item
    changed=true
    if(resolved)return {...item,quietSince:null,review:false}
    // Keep position, owner, first timestamp and highest severity through brief
    // oscillations. Only the latest reading and its timestamp are refreshed.
    const peak=item.level==='Critică'?{level:item.level,color:item.color,icon:item.icon,title:item.title}:null
    return {...reading,...peak,capture:item.capture??reading.capture,id:item.id,when:item.when,minute:item.minute,sourceId:reading.id,onset:item.onset,restored:item.restored}
  })
  const fresh=[...pending.values()].map(d=>({...d,sourceId:d.id,id:d.key+'@'+at,onset:at}))
  return fresh.length?[...fresh,...rows]:changed?rows:previous
}
