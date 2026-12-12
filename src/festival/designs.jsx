import React,{useMemo} from 'react'
import {Wordmark,useUI} from './ui'
import {projectPlan} from './plan'

const designs={a:'Backstage',b:'Atlas',c:'Amplify'}
export function DesignHeader({choose}){
 const {design,go}=useUI()
 return <>
  <div className="compare-bar">
    <span>Previzualizare</span>
    <div>{Object.entries(designs).map(([v,name])=>
      <button key={v} aria-pressed={v===design} onClick={()=>choose(v)}>{v.toUpperCase()}<span> · {name}</span></button>)}</div>
    <button onClick={()=>choose(null)}>Ieși <b>×</b></button>
  </div>
  <nav className="concept-nav">
   <button onClick={()=>go('acasa')} className="ft-logo"><i aria-hidden="true"/>Festival Twin</button>
   <div><button onClick={()=>go('acasa')}>Panou general</button><button aria-current="page" onClick={()=>window.scrollTo(0,0)}>Configurare</button>
    <button onClick={()=>go('teren')}>Teren GIS</button><button onClick={()=>go('program')}>Program</button><button onClick={()=>go('live')}>Monitorizare</button></div>
   <button onClick={()=>go('echipa')} aria-label="Echipă" className="profile-link">MI</button>
  </nav>
 </>
}

function SitePrint({plan}){
 const {polygons,markers}=useMemo(()=>projectPlan(plan),[plan])
 return <svg viewBox="0 0 740 530" role="img" aria-label="Planul terenului">
   {polygons.map(({d,k,polygon},i)=><path key={i} d={d} fillRule="evenodd" stroke="#516790" strokeWidth={polygon?1:3}
    fill={!polygon?'none':({walkable:'#c2d5ee',walkable_slow:'#e5effb',stage:'#ff542e',venue:'#829fd6',obstacle:'#607dac'}[k]||'#b7c9e6')}/>)}
   {markers.slice(0,3).map((m,i)=>m&&<g key={i} transform={'translate('+m.x+' '+m.y+')'}>
     <path d="M0 0V-40" stroke="#132e59" strokeWidth="2"/>
     <circle cy="-44" r="22" fill="#143164"/><text y="-37" textAnchor="middle" fill="white" fontSize="20">0{i+1}</text>
   </g>)}
 </svg>
}

export function DesignCover(){
 const {event,plan,design,go}=useUI()
 const name=event.name==='NIBIRU'?<Wordmark/>:event.name
 if(design==='b')return <div className="site-print">
  <div><span>Planul terenului</span><button onClick={()=>go('teren')}>Deschide GIS ↗</button></div>
  <SitePrint plan={plan}/>
  <div><strong>{event.name}</strong><span>{plan.features.length} elemente</span></div>
 </div>
 return <section className="show-poster">
   <div className="show-details"><span>{event.dates}</span><span>{event.place}</span></div>
   <h2>{name}</h2>
   <button onClick={()=>go('teren')}>Vezi terenul ↗</button>
 </section>
}
