import {useEffect,useRef} from 'react'
import {cameraView} from './twin-geometry'

// Reproject the point under the cursor (or pinch midpoint) after a change
// of scale, pitch or bearing. The fitted GIS bounds vary with the bearing.
export function transformCamera(geometry,camera,width,height,changes,from,to=from){
  const origin=cameraView(geometry,camera,width,height)
  const point=origin.ground(from)
  const next={...camera,...changes}
  const [x,y]=cameraView(geometry,next,width,height).screen(point)
  next.dx+=to[0]-x
  next.dy+=to[1]-y
  return next
}

export function useMapGestures({wrap,geometry,camera,width,height,setCamera,hover,tap,manual,canDoubleClickZoom}){
  const pointers=useRef(new Map()),pending=useRef(null),animation=useRef(0)
  const moved=useRef(false),wheel=useRef()
  const current=()=>pending.current??camera
  const centre=[width/2,height/2]
  function update(next){
    manual()
    pending.current=next
    if(!animation.current)animation.current=requestAnimationFrame(()=>{
      animation.current=0
      setCamera(pending.current)
      pending.current=null
    })
  }
  function transform(changes,from=centre,to=from){
    update(transformCamera(geometry,current(),width,height,changes,from,to))
  }
  function scale(factor,from=centre,to=from){
    transform({zoom:Math.min(16,Math.max(.48,current().zoom*factor))},from,to)
  }
  function local(e){
    const rect=wrap.current.getBoundingClientRect()
    return [e.clientX-rect.left,e.clientY-rect.top]
  }
  wheel.current=e=>{
    if(e.target.closest('.pl-window,.twin-group'))return
    e.preventDefault()
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1)
    scale(Math.exp(-Math.max(-240,Math.min(240,delta))*(e.ctrlKey ? .009 : .0018)),local(e))
  }
  useEffect(()=>{
    const node=wrap.current
    const handle=e=>wheel.current(e)
    node.addEventListener('wheel',handle,{passive:false})
    return ()=>{
      node.removeEventListener('wheel',handle)
      cancelAnimationFrame(animation.current)
    }
  },[wrap])

  const fingers=pointers.current
  const remove=e=>fingers.delete(e.pointerId)
  const handlers={
    onPointerDown(e){
      if(e.button!==0||fingers.size===2)return
      e.currentTarget.setPointerCapture(e.pointerId)
      moved.current=fingers.size>0
      fingers.set(e.pointerId,local(e))
      hover(null)
    },
    onPointerMove(e){
      const last=fingers.get(e.pointerId)
      const point=local(e)
      if(!last){
        if(!fingers.size&&e.pointerType==='mouse')hover(point)
        return
      }
      const dx=point[0]-last[0],dy=point[1]-last[1]
      if(!moved.current&&Math.hypot(dx,dy)<4)return
      moved.current=true
      fingers.set(e.pointerId,point)
      if(fingers.size===2){
        const other=[...fingers.values()].find(p=>p!==point)
        const distance=p=>Math.max(1,Math.hypot(p[0]-other[0],p[1]-other[1]))
        const mid=p=>[(p[0]+other[0])/2,(p[1]+other[1])/2]
        scale(distance(point)/distance(last),mid(last),mid(point))
      }else{
        const c=current()
        update({...c,dx:c.dx+dx,dy:c.dy+dy})
      }
    },
    onPointerUp(e){
      if(fingers.has(e.pointerId)&&!moved.current)tap(e)
      remove(e)
    },
    onPointerLeave:()=>hover(null),
    onPointerCancel:remove,
    onLostPointerCapture:remove,
    onDoubleClick(e){
      const point=local(e)
      if(canDoubleClickZoom(point))scale(1.6,point)
    }
  }
  return {scale,transform,handlers}
}
