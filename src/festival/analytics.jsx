import React from 'react'
import {Printer} from 'lucide-react'
import {useUI,Head,Panel,Button,Bar,colors,fmt,Alerts} from './ui'
import {CrowdMetrics,CrowdChart} from './monitor'
import {clock} from './monitoring'

export function Reports(){
 const {go,open,event,monitor,issues}=useUI()
 const {at,zones,covered,total}=monitor
 return <>
  <Head title="Raport de monitorizare" sub={event.name+' · Ziua 2 · '+clock(at)+' · Date video simulate'}>
   <Button icon={Printer} variant="primary" onClick={()=>window.print()}>Tipărește / PDF</Button>
  </Head>
  <CrowdMetrics/>
  <div className="two">
   <CrowdChart initial={2}/>
   <Panel title="Distribuția publicului" sub="Pondere în zonele cu acoperire video">
    <div className="stack pad-y">{covered.map(({name,index,n})=>{
     const v=total?100*n/total:0
     return <div key={index}><div className="between"><strong>{name}</strong><span>≈ {fmt(n)} · {v.toLocaleString('ro-RO',{maximumFractionDigits:1})}%</span></div><Bar c={colors[index%4]} val={v}/></div>})}
     {!covered.length&&<p>Fără date video recente.</p>}
    </div>
   </Panel>
  </div>
  <div className="two">
   <Panel title="Acoperire video" action={<button className="link" onClick={()=>go('camere')}>Surse video</button>}>
    <button className="alert" onClick={()=>open('camera',{id:monitor.drone.id,mode:'thermal'})}>
     <div className="grow"><strong>Dronă · Întregul festival</strong><p>Vedere aeriană color și termică</p></div>
     <span style={{color:colors[3]}}>Online</span>
    </button>
    {zones.map(z=><button className="alert" key={z.index} onClick={()=>open('camera',{zone:z.index})}>
     <div className="grow"><strong>{z.name}</strong><p>{z.sources.filter(s=>s.online).length} din {z.sources.length} surse online</p></div>
     <span style={{color:z.n==null?colors[4]:colors[1]}}>{z.n==null?'Zonă exclusă':'Inclusă'}</span>
    </button>)}
    {!zones.length&&<p>Nu sunt zone monitorizate pe acest plan.</p>}
   </Panel>
   <Panel title="Alertele echipei" action={<button className="link" onClick={()=>go('alerte')}>Vezi jurnalul</button>}><Alerts compact data={issues}/></Panel>
  </div>
 </>
}
