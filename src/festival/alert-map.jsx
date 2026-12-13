import React from 'react'
import {LocateFixed,MapPin,MoveUp} from 'lucide-react'
import {Button} from './ui'

const fills={walkable:'#404955',walkable_slow:'#293d42',railway:'#798391',stage:'#ff9ccc',obstacle:'#5b6574',bar:'#8894a5',exit:'#5cdbc0',medical:'#f39b98',venue:'#343f50',toilet:'#758497',camping:'#2c4144',parking:'#222d3a'}
export const Site=React.memo(function Site({polygons}){
 return <g strokeLinejoin="round" fillRule="evenodd">{polygons.map(({d,k,polygon},i)=>
  <path key={i} d={d} fill={polygon?fills[k]??'#687583':'none'}
    stroke={polygon?k==='stage'?'#ffc6df':'#1c2633':fills[k]??'#8392a5'} strokeWidth={polygon ? .72 : k==='exit'?4:2}/>
 )}</g>
})

// The map and its marker share one coordinate system. The reticle stays
// the same size in screen pixels while the venue moves underneath it.
export function MapTarget({x,y,label,tone}){
 return <span className="map-target" aria-hidden="true" style={{left:x,top:y,'--beacon':tone}}>
  <span className="target-wave"/><span className="target-wave delay"/>
  <svg width="66" height="66" viewBox="0 0 66 66" fill="none" stroke="currentColor">
   <path d="M7 22V12Q7 7 12 7H22M44 7H54Q59 7 59 12V22M59 44V54Q59 59 54 59H44M22 59H12Q7 59 7 54V44" strokeWidth="2.5" strokeLinecap="round"/>
   <circle cx="33" cy="33" r="20" strokeDasharray="2 4.28"/>
  </svg>
  <span className="target-core"><MapPin size={17} strokeWidth={2.6}/></span>
  {label&&<strong>{label}</strong>}
 </span>
}

export function markerTone(level,clear){
 return clear?'#76eed2':level==='Critică'?'#ff746b':level==='Ridicată'?'#ffbf63':'#8fc5ff'
}

export function IncidentMap({projection,pos,site,level,clear=false,onLocate}){
 const [x,y]=pos??[370,249]
 const h=pos?245:515,w=h*2.15
 return <div className="incident-map">
  <svg className="incident-plot" role="img" aria-label={'Hartă GIS · '+site}
   viewBox={[x-w/2,y-h/2,w,h].join(' ')}>
   <Site polygons={projection.polygons}/>
   {!pos&&projection.markers.map((m,i)=>m&&<circle key={i} cx={m.x} cy={m.y} r="7" stroke="#092727" strokeWidth="3" fill="#84f7d8"/>)}
  </svg>
  <span className="incident-north"><MoveUp size={13}/> N &nbsp; · &nbsp; GIS 2D</span>
  {pos&&<MapTarget x="50%" y="50%" label={site} tone={markerTone(level,clear)}/>}
  {onLocate&&<Button variant="primary" icon={LocateFixed} className="incident-locate" onClick={onLocate}>{pos?'Localizează':'Vezi tot terenul'}</Button>}
 </div>
}
