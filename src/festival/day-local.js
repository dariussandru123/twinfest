import {cameraCache} from './camera-cache'
import {createDayRenderer} from './day-render'
import {dronePhotoPath} from './drone-reference'

// Keep this single album separate from the per-profile camera series.
const key='local-day-camera'
const signature='day-1-webp-v1'
const hasImage=image=>image instanceof Blob&&image.size>0

async function loadImage(path){
 const image=new Image()
 image.src=path
 await image.decode()
 return image
}

function album(history){
 const urls=[]
 function objectURL(image){
  const url=URL.createObjectURL(image)
  urls.push(url)
  return url
 }
 function release(){
  for(const url of urls)URL.revokeObjectURL(url)
  urls.length=0
 }
 try{
  const frames=history.map(({slot,image,thermal})=>{
   const frame={...slot,url:objectURL(image)}
   // Older albums contain just the RGB blob. Keep them playable in place.
   if(hasImage(thermal))frame.thermalUrl=objectURL(thermal)
   return frame
  })
  return {frames,release}
 }catch{
  release()
  throw Error('Nu am putut deschide imaginile locale.')
 }
}

export async function readLocalDay(cache=cameraCache){
 let saved
 try{saved=await cache.read(key)}
 catch{throw Error('Nu am putut citi albumul local din acest browser.')}
 if(saved?.signature!==signature)return null
 const {history,limit}=saved
 if(!Array.isArray(history)||!limit||limit!==history.length||
  !history.every(item=>Number.isInteger(item?.slot?.minute)&&hasImage(item.image)))return null
 return album(history)
}

export async function saveLocalDay({plan,shouldStop=()=>false,onProgress=()=>{},cache=cameraCache,
 load=loadImage,makeCanvas=()=>document.createElement('canvas'),renderer=createDayRenderer}){
 if(shouldStop())return null
 if(!plan?.frames?.length)throw Error('Nu există cadre de pregătit pentru ziua 1.')
 const history=[]
 try{
  const [opening,original,thermalImage]=await Promise.all([
   load('media/day-opening.png'),load(dronePhotoPath),load('media/day-thermal.png')
  ])
  if(shouldStop())return null
  const canvas=makeCanvas()
  canvas.width=1672
  canvas.height=941
  const draw=renderer(canvas,opening,original,plan,thermalImage)
  async function encode(slot,mode){
   draw(slot,mode)
   const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.91))
   if(!hasImage(image)||image.type!=='image/webp')throw Error()
   return image
  }
  for(const slot of plan.frames){
   const image=await encode(slot,'rgb')
   if(shouldStop())return null
   const thermal=await encode(slot,'thermal')
   history.push({slot,image,thermal})
   onProgress(history.length)
   if(shouldStop())return null
  }
 }catch{
  throw Error('Nu am putut pregăti imaginile locale. Verifică imaginile de referință și suportul WebP al browserului.')
 }
 // A single IndexedDB transaction replaces the previous album only when
 // every frame has been rendered and encoded successfully.
 try{await cache.write(key,{signature,history,limit:history.length})}
 catch{throw Error('Nu am putut salva albumul local. Verifică spațiul disponibil în browser.')}
 return album(history)
}
