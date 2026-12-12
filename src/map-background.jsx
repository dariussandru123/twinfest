import React,{useSyncExternalStore} from 'react'
import {Layers,ChevronDown} from 'lucide-react'
import {backgrounds} from './basemap'

const key='festival-twin:background'
let selected='CARTO'
try{
 const choice=localStorage.getItem(key)
 if(Object.hasOwn(backgrounds,choice))selected=choice
}catch{}
const subscribers=new Set()
function subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn)}
function choose(name){
 if(!Object.hasOwn(backgrounds,name)||selected===name)return
 selected=name
 try{localStorage.setItem(key,name)}catch{}
 for(const notify of subscribers)notify()
}
export function useBackground(){
 const name=useSyncExternalStore(subscribe,()=>selected,()=>'CARTO')
 return [name,choose]
}
export function BackgroundPicker(){
 const [name,set]=useBackground()
 return <label className="map-background" title="Fundal hartă">
  <Layers size={15}/><span>{name==='Plan'?'Plan local':name}</span><ChevronDown size={14}/>
  <select value={name} onChange={e=>set(e.target.value)} aria-label="Fundal hartă">
   <option>CARTO</option><option>Satelit</option><option value="Plan">Plan local</option>
  </select>
 </label>
}
export function Credit({base}){
 if(base==='Plan')return null
 return <div className="map-credit">{base==='CARTO'?<>
  <a href="https://carto.com/attribution/" target="_blank" rel="noreferrer">© CARTO</a>
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
 </>:backgrounds[base].attribution}</div>
}
