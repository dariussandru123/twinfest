// Let the browser paint the indicator before the route builds its canvases
// and pedestrian tracks. A background tab may suspend animation frames.
export function afterPagePaint(open,host=window){
 let frame,timeout,active=true
 function cancel(){
  active=false
  host.cancelAnimationFrame(frame)
  host.clearTimeout(timeout)
 }
 function finish(){
  if(!active)return
  cancel()
  open()
 }
 frame=host.requestAnimationFrame(()=>{frame=host.requestAnimationFrame(finish)})
 timeout=host.setTimeout(finish,120)
 return cancel
}
