import {renderAlert} from './alert-render'
import {cameraStill} from './camera-still'
import {generateFrame} from './frame-stream'
import {isPersonAlert} from './alert-capture'

// Per festival, independent of the selected page, dialog and camera.
// Only the new-alert effect enqueues work. Viewers only read the result.
export function createIncidentImages({request=generateFrame,cache,render=renderAlert}={}){
 const pictures=new Map(),seen=new Set(),listeners=new Set(),queue=[]
 let running=0
 function publish(id,value){
  pictures.set(id,value)
  if(pictures.size>24){
   for(const [old,picture] of pictures){
    if(old!==id&&!picture.loading){pictures.delete(old);break}
   }
  }
  for(const notify of listeners)notify()
 }
 function pump(){
  while(running<2&&queue.length){
   const {id,frame}=queue.shift()
   running++
   cameraStill(frame,true,{request,cache}).then(
    image=>publish(id,{frame,image,loading:false}),
    error=>publish(id,{frame,error:error.message,loading:false})
   ).finally(()=>{
    running--
    pump()
   })
  }
 }
 function prepare(item,plan,geometry){
  const {id,capture}=item
  if(item.restored||!capture||isPersonAlert(item)||seen.has(id))return
  seen.add(id)
  let frame
  try{frame=render(plan,geometry,capture)}catch{return}
  publish(id,{frame,loading:true})
  queue.push({id,frame})
  pump()
 }
 return {prepare,get:id=>pictures.get(id),subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}}
}
