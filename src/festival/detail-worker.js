// The only input to this worker is a decoded image. It has no URLs,
// credentials, model downloads, camera APIs or network requests.
import {trainFilters,reconstruct} from './detail-model.js'
import {droneSize,detailBounds,detailScale} from './drone-zones.js'

self.onmessage=async ({data:{image,thermal}})=>{
 try{
  const {width:w,height:h}=droneSize
  if(Math.abs(image.width/image.height-w/h)>.08)throw Error('Aspect ratio')
  const src=new OffscreenCanvas(w,h)
  const input=src.getContext('2d',{willReadFrequently:true})
  input.drawImage(image,0,0,w,h)
  const pixels=input.getImageData(0,0,w,h).data
  // Self-supervision on this exposure keeps custom and thermal albums
  // independent of the bundled RGB exposures.
  const {filters}=trainFilters(pixels,w,h)
  const {x,y,width,height}=detailBounds
  const out=new OffscreenCanvas(width*detailScale,height*detailScale)
  const ctx=out.getContext('2d',{alpha:false,willReadFrequently:true})
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(src,x,y,width,height,0,0,out.width,out.height)
  reconstruct(input.getImageData(x,y,width,height).data,width,height,filters,thermal,ctx)
  // A 27 MP WebP encode can outlast the exposure at 120× playback.
  const blob=await out.convertToBlob({type:'image/jpeg',quality:.95})
  self.postMessage(blob)
 }catch{self.postMessage(null)}
 finally{image.close()}
}
