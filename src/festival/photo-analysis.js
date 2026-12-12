import {photoCells} from './photo-geo'
import {frameInterval,frameTimeout} from './camera-profile'

// The photograph is always passed and displayed byte-for-byte. The numbered
// copy is only an index for matching observations to the virtual ground plane.
async function numberedCopy(image,cells){
 const photo=new Image()
 photo.src=image
 await photo.decode()
 const ratio=photo.naturalWidth/photo.naturalHeight
 if(!Number.isFinite(ratio)||Math.abs(ratio/(16/9)-1)>.035)return {status:'misaligned'}
 // Upscaling an undersized response does not restore lost pedestrian detail.
 if(photo.naturalWidth<1280||photo.naturalHeight<720)return {status:'resolution'}
 const canvas=document.createElement('canvas')
 const w=canvas.width=2048,h=canvas.height=Math.round(w/ratio)
 const ctx=canvas.getContext('2d')
 if(!ctx)throw Error('Nu am putut marca zonele din cadru.')
 ctx.drawImage(photo,0,0,w,h)
 ctx.textAlign='center'
 ctx.textBaseline='middle'
 ctx.font='bold 14px Arial, sans-serif'
 ctx.lineWidth=1.5
 ctx.strokeStyle='#ff4034'
 for(const {id,box:[l,t,r,b]} of cells){
  const x=w*(l+r)/2,y=h*(t+b)/2
  ctx.strokeRect(w*l,h*t,w*(r-l),h*(b-t))
  ctx.fillStyle='#bd0d0a'
  ctx.fillRect(x-14,y-9,28,18)
  ctx.fillStyle='#fff'
  ctx.fillText(String(id),x,y+.5)
 }
 return {annotated:canvas.toDataURL('image/jpeg',.92)}
}

export function locatedAnalysis(result,cells){
 if(result?.photographic===false)return {status:'quality'}
 if(result?.aligned===false)return {status:'misaligned'}
 if(result?.aligned!==true||result.photographic!==true||!Array.isArray(result.cells))return {status:'error'}
 const ground=new Map(cells.map(cell=>[cell.id,cell])),points=[]
 for(const {id,level,confidence} of result.cells){
  const cell=ground.get(id)
  if(!cell||![0,1,2,3].includes(level)||!Number.isFinite(confidence)||confidence<.7||confidence>1)continue
  ground.delete(id)
  points.push({...cell,level,confidence})
 }
 return points.length?{status:'ready',points,total:cells.length}:{status:'uncertain'}
}

export async function analyzeFrame({image,source,scene,plan,mode,reference},signal){
 const cells=photoCells(scene,source,plan)
 if(!cells.length)return {status:'noGround'}
 const {drone}=source
 const copy=drone?await numberedCopy(image,cells):null
 if(copy?.status)return copy
 const annotated=copy?.annotated??null
 signal.throwIfAborted()
 const response=await fetch('/api/vision',{method:'POST',headers:{'Content-Type':'application/json'},
  signal:AbortSignal.any([signal,AbortSignal.timeout(frameTimeout+10000)]),
  body:JSON.stringify({image,drone,mode,guide:drone?reference:null,annotated,cellIds:cells.map(c=>c.id)})})
 if(!response.ok)return {status:response.status===402?'credit':'error'}
 return locatedAnalysis(await response.json(),cells)
}

// Use acquisition time, never the replay cursor. One set of observations
// per physical source. The two drone modes cannot duplicate a layer.
export function photoSnapshot(captures,asOf){
 const latest=new Map()
 for(const {id,mode,history} of Object.values(captures)){
  for(const frame of history){
   if(frame.analysis?.status!=='ready'||frame.analyzedAt>asOf||frame.receivedAt>asOf||
    asOf-frame.receivedAt>=frameInterval*1000||!frame.analysis.points?.length)continue
   if((latest.get(id)?.receivedAt??-1)<frame.receivedAt)latest.set(id,{...frame,id,mode})
  }
 }
 if(!latest.size)return null
 const frames=[...latest.values()].sort((a,b)=>a.receivedAt-b.receivedAt)
 const points=frames.flatMap(({analysis,id,receivedAt,at,mode})=>
  analysis.points.map(p=>({...p,source:id,receivedAt,at,mode})))
 return {points,at:frames.at(-1).at,receivedAt:frames.at(-1).receivedAt,
  expiresAt:frames[0].receivedAt+frameInterval*1000}
}
