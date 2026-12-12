import {useEffect,useRef,useState} from 'react'
import {clash,clockText,placed} from './lineup'

// Drag and drop on the schedule grid: move a set in time or to another stage, drop an unscheduled artist
// onto a stage, or drop a set on the "Neprogramați" list to take it out of the schedule.
// Mouse and pen start dragging after a few pixels. Touch starts after a short press, so swiping still scrolls.
const SNAP=5,SLOP=5,HOLD=350,EDGE=48
export function useScheduleDrag(options){
  const settings=useRef(options);settings.current=options
  const lanes=useRef([]),waiting=useRef(null),scroller=useRef(null),gesture=useRef(null),swallow=useRef(false)
  const [drag,setDrag]=useState(null)
  const api=useRef(null)
  if(!api.current){
    // Where the pointer would drop the set: a lane (with the snapped time and any overlap), the waiting list, or nowhere.
    const locate=g=>{
      const {sets,day,from,span,open,close}=settings.current
      for(let s=0;s<lanes.current.length;s++){
        const r=lanes.current[s]?.getBoundingClientRect()
        if(!r||g.y<r.top||g.y>r.bottom)continue
        const at=Math.round((from+(g.x-r.left)/r.width*span-g.grab)/SNAP)*SNAP
        const start=Math.max(open,Math.min(close-g.dur,at)),set={...g.set,day,s,start,end:start+g.dur}
        const other=clash(sets,set)
        return {kind:'lane',set,problem:other?'Se suprapune cu '+other.name+' ('+clockText(other.start)+' – '+clockText(other.end)+').':''}
      }
      const w=waiting.current?.getBoundingClientRect()
      return w&&g.x>=w.left&&g.x<=w.right&&g.y>=w.top&&g.y<=w.bottom?{kind:'waiting'}:null
    }
    const show=g=>{g.target=locate(g);setDrag({set:g.set,dur:g.dur,x:g.x,y:g.y,target:g.target})}
    // Near an edge, scroll the grid sideways or the page up and down, then follow the pointer again.
    const tick=()=>{
      const g=gesture.current
      if(!g?.active)return
      let moved=false
      const box=scroller.current,r=box?.getBoundingClientRect()
      if(r&&g.y>=r.top&&g.y<=r.bottom){
        const before=box.scrollLeft
        if(g.x<r.left+EDGE)box.scrollLeft-=12;else if(g.x>r.right-EDGE)box.scrollLeft+=12
        moved=box.scrollLeft!==before
      }
      if(g.y<EDGE||g.y>innerHeight-EDGE){const y=scrollY;scrollBy(0,g.y<EDGE?-14:14);moved||=scrollY!==y}
      if(moved)show(g)
      g.frame=requestAnimationFrame(tick)
    }
    const activate=g=>{
      g.active=true
      document.body.classList.add('dragging-set')
      if(g.touch)navigator.vibrate?.(12)
      show(g);g.frame=requestAnimationFrame(tick)
    }
    const end=()=>{
      const g=gesture.current
      if(!g)return
      clearTimeout(g.timer);cancelAnimationFrame(g.frame)
      removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',end)
      removeEventListener('keydown',key,true);removeEventListener('touchmove',block);removeEventListener('contextmenu',menu)
      document.body.classList.remove('dragging-set')
      gesture.current=null;setDrag(null)
    }
    const drop=g=>{
      const {setSets,stages,notify}=settings.current,t=g.target,before=g.set
      if(t?.kind==='lane'){
        if(t.problem)return notify(t.problem)
        if(placed(before)&&['day','s','start'].every(k=>before[k]===t.set[k]))return
        setSets(list=>list.map(r=>r.id===before.id?t.set:r))
        notify(t.set.name+' · '+stages[t.set.s]+' · '+clockText(t.set.start)+' – '+clockText(t.set.end))
      }else if(t?.kind==='waiting'&&placed(before)){
        setSets(list=>list.map(r=>r.id===before.id?{...r,s:null,start:null,end:null}:r))
        notify(before.name+' a trecut la Neprogramați')
      }
    }
    function move(e){
      const g=gesture.current
      if(!g||e.pointerId!==g.id)return
      g.x=e.clientX;g.y=e.clientY
      if(!g.active){
        if(Math.hypot(g.x-g.x0,g.y-g.y0)<=(g.touch?8:SLOP))return
        // A touch that moves before the press is long enough is a scroll, not a drag.
        if(g.touch)return end()
        activate(g)
      }else show(g)
    }
    function up(e){
      const g=gesture.current
      if(!g||e.pointerId!==g.id)return
      end()
      if(!g.active)return
      // The click that follows the release must not open the artist.
      swallow.current=true;setTimeout(()=>{swallow.current=false})
      drop(g)
    }
    function key(e){if(e.key==='Escape'&&gesture.current?.active){e.stopPropagation();end()}}
    function block(e){if(gesture.current?.active&&e.cancelable)e.preventDefault()}
    function menu(e){if(gesture.current)e.preventDefault()}
    api.current={
      end,
      start(e,set){
        if(!settings.current.enabled||e.button>0||gesture.current)return
        const dur=placed(set)?set.end-set.start:60,r=e.currentTarget.getBoundingClientRect()
        const own=placed(set)&&set.day===settings.current.day&&r.width>0
        const g={set,dur,id:e.pointerId,touch:e.pointerType==='touch',x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,
          active:false,target:null,grab:own?Math.max(0,Math.min(dur,(e.clientX-r.left)/r.width*dur)):dur/2}
        gesture.current=g;swallow.current=false
        addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',end)
        addEventListener('keydown',key,true);addEventListener('touchmove',block,{passive:false});addEventListener('contextmenu',menu)
        if(g.touch)g.timer=setTimeout(()=>activate(g),HOLD)
      },
      // True once for the click that ends a drag.
      clicked(){const was=swallow.current;swallow.current=false;return was}
    }
  }
  useEffect(()=>api.current.end,[])
  return {drag,lanes,waiting,scroller,start:api.current.start,clicked:api.current.clicked}
}


// position:fixed inside an element with layout containment (the page area uses container queries) is placed
// against that element, not the window. Turns pointer coordinates into a position for such a floating piece.
export function pinned(node,x,y){
  for(let el=node?.parentElement;el&&el!==document.body;el=el.parentElement){
    const css=getComputedStyle(el)
    if((css.containerType&&css.containerType!=='normal')||/layout|paint|strict|content/.test(css.contain)||css.transform!=='none'||css.filter!=='none'){
      const r=el.getBoundingClientRect()
      return {left:x-r.left,top:y-r.top}
    }
  }
  return {left:x,top:y}
}
