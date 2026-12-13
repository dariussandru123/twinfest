import {useEffect,useRef,useState} from 'react'
import {TEAMS} from './actions'

// Each tab has its own demo clock and session. Exchange only a snapshot of
// the requested position between signed-in tabs for the same event.
export function useTeamLocations(scope,userId,status,setPin){
 const channel=useRef(null),sent=useRef(new Map())
 const [received,show]=useState([])
 const emptyView={scope,userId,filter:0,team:'',selection:null}
 const [view,setView]=useState(emptyView)
 // Reset before rendering a new account. Resetting in an effect would undo
 // the child's first selection when a saved journal is restored on login.
 if(view.scope!==scope||view.userId!==userId)setView(emptyView)
 function dismiss(id){show(list=>list.filter(p=>p.id!==id))}
 useEffect(()=>{
  show([])
  setPin(null)
  if(!userId||!globalThis.BroadcastChannel)return
  let bus
  try{bus=new BroadcastChannel('festival-twin:team-location:'+scope)}catch{return}
  channel.current=bus
  bus.onmessage=({data})=>{
   if(!TEAMS.includes(data?.team)||typeof data.id!=='string')return
   if(data.clear){
    dismiss(data.id)
    setPin(pin=>pin?.remote&&pin.id===data.id&&pin.team===data.team?null:pin)
    return
   }
   if(data.pos!=null&&(!Array.isArray(data.pos)||data.pos.length!==2||!data.pos.every(Number.isFinite)))return
   if(typeof data.label!=='string'||typeof data.place!=='string'||typeof data.when!=='string')return
   const incoming={...data,remote:true,expires:Date.now()+120000}
   show(list=>[incoming,...list.filter(p=>p.id!==data.id)].slice(0,12))
  }
  return ()=>{bus.close();channel.current=null;sent.current.clear()}
 },[scope,userId,setPin])
 useEffect(()=>{
  if(!received.length)return
  const next=Math.min(...received.map(p=>p.expires))
  const timer=setTimeout(()=>show(list=>list.filter(p=>p.expires>Date.now())),Math.max(0,next-Date.now()+1))
  return ()=>clearTimeout(timer)
 },[received])
 function share(pin){
  const bus=channel.current
  if(!bus)return
  const previous=sent.current.get(pin.id)
  if(previous&&previous!==pin.team)bus.postMessage({id:pin.id,team:previous,clear:true})
  sent.current.set(pin.id,pin.team)
  bus.postMessage(pin)
 }
 // Also retire locations when the festival clock auto-resolves an outage
 // or train crossing, or an operator updates the alert through the assistant.
 useEffect(()=>{
  for(const [id,team] of sent.current){
   if(status[id]?.state==='În lucru'&&status[id].team===team)continue
   channel.current?.postMessage({id,team,clear:true})
   sent.current.delete(id)
  }
 },[status])
 return {share,received,dismiss,view,setView}
}
