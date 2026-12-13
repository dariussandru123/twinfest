import {defaultEvent} from './event-defaults'
import {droneId} from './camera-profile'
import {queueSize} from './trains.js'
import {minutes} from './lineup'
import {CLOCK_ORIGIN} from './monitoring'

const months='ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie'.split(' ')

// The event period is free text. Use its first calendar date, never the
// computer's clock. Keep the configured period if the format is ambiguous.
export function incidentDate(period,offset){
 const text=period.trim().toLowerCase()
 const iso=/^(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(text)
 const numeric=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/.exec(text)
 const ro=/^(\d{1,2})(?:\s*[-–—]\s*\d{1,2})?\s+([a-z]+)\.?\b/.exec(text)
 const year=+(iso?.[1]??numeric?.[3]??text.match(/\b\d{4}\b/)?.[0])
 const month=+(iso?.[2]??numeric?.[2]??(ro&&months.findIndex(m=>m.slice(0,3)===ro[2].slice(0,3))+1))
 const day=+(iso?.[3]??numeric?.[1]??ro?.[1])
 const date=new Date(Date.UTC(year,month-1,day))
 if(date.getUTCMonth()!==month-1||date.getUTCDate()!==day||year<1000||year>9999)
  return period.slice(0,68)+(offset?' (+'+offset+' zi)':'')
 date.setUTCDate(day+offset)
 return date.toISOString().slice(0,10)
}

// Person detections have their own local IR view, including older journal
// entries which only stored the tracker reading on the alert itself.
export const isPersonAlert=item=>item?.capture?.incident?.kind==='person'||!!item?.thermal?.spot

export function captureSeconds({minute,incident}){
 return ((minute-CLOCK_ORIGIN+1440)%1440)*60+Number(incident.time.slice(6))
}

export function captureAlert(a,monitor,geometry,event=defaultEvent){
 const {zone,when,exercise}=a
 const minute=a.minute??minutes(when.slice(0,5))??monitor.live.minute
 const date=incidentDate(event.dates,Math.floor(minute/1440))
 const frame=exercise?monitor.live.frame:monitor.model?.read(minute)??monitor.live.frame
 const reading=frame?.zones?.find(z=>z.index===zone)
 const zoneData=monitor.zones.find(z=>z.index===zone)
 const type=a.key.split(':').pop().split('-')[0]
 const kind=type==='signal'?'loss':zone===3&&['crowd','queue','cap'].includes(type)?'queue':type
 const global=kind==='storm'||kind==='rain'
 const thermal=kind==='hot'||kind==='person'
 const peak=!exercise&&type==='crowd'&&reading?.peakPoint
 const target=peak||(kind==='rail'?geometry?.rail?.point:geometry?.landmarks?.[zone])
 const point=global?null:a.thermal?.spot?.point??(target&&geometry?geometry.unproject(target):a.point)
 const pole=zoneData?.sources?.find(s=>s.online&&(a.sector==null||s.sector===a.sector))
 const drone=global||thermal||['loss','rail','drop'].includes(kind)||!!peak||!pole
 const source=drone?{id:droneId,drone:true,zone:null,sector:null}:{id:pole.id,drone:false,zone,sector:pole.sector}
 const weather=frame?.weather
 const conditions=monitor.conditions
 const hotspot=conditions?.hotspots?.find(h=>h.zone===zone)
 const stats=exercise?zoneData:reading
 const forecast=exercise&&conditions?.warning?'storm':exercise&&conditions?.rain>=4?'rain':weather?.kind??'clear'
 const queue=kind==='rail'&&monitor.model?.result?queueSize(monitor.model.result,minute):null
 const incident={kind,site:a.site.slice(0,100),date,time:when,weather:global?kind:forecast,
  temperature:weather?.temp,
  people:global?frame?.total:kind==='rail'?queue:kind==='loss'?null:stats?.n,
  occupancy:global||kind==='loss'?null:stats?.v,heat:kind==='hot'?hotspot?.temp:a.thermal?.temp,
  detail:kind==='hot'?hotspot?.place:undefined}
 const trains=kind==='rail'?monitor.live.barrier?.trains?.map(t=>({minute:t.minute})):undefined
 return {source,incident,point,trains,minute,mode:thermal?'thermal':'rgb',
  thermal:kind==='person'?a.thermal:undefined,
  counts:global||kind==='person'?(exercise?monitor.zones:frame?.zones??[]).map(z=>[z.index,z.n]):undefined}
}
