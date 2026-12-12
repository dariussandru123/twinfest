import {clockText,isEvent,planningScore} from './lineup'

// Derive the notice from festival time so a seek, replay or pause shows the
// same events. Use the actual change in audience before describing movement.
function audienceChange(zone,frame,previous){
  const before=previous?.zones.find(z=>z.index===zone.index)
  if(before)return zone.n-before.n
  return (frame.flows??[]).reduce((net,f)=>net+(f.to===zone.index?f.n:0)-(f.from===zone.index?f.n:0),0)
}

export function showNotices(result,frame){
  const {open,close,acts=[],frames=[]}=result
  const minute=Math.floor(frame.minute)
  if(minute<open)return []
  const notices=[]
  const add=(rank,z,kind,id,title,text)=>{
    notices.push({rank,item:{key:[kind,z.index,id].join('-'),zone:z.index,kind,title,text}})
  }
  const gate=frame.zones.find(z=>z.index===4)
  if(minute>=close){
    if(gate)add(1,gate,'exit','closed','Porțile s-au închis',gate.name+' · Sfârșitul zilei de festival.')
    return notices.map(n=>n.item)
  }
  const previous=frames.findLast(f=>f.minute<=minute-5)
  const score=a=>planningScore(a)??50
  const artists=acts.filter(a=>!isEvent(a))
  const top=Math.max(0,...artists.map(score))
  const largest=a=>!isEvent(a)&&score(a)>=60&&score(a)===top
  const first=acts.reduce((first,a)=>!first||a.start<first.start?a:first,null)
  const opening=minute===open
  const firstShow=first&&minute<first.start
  for(const z of frame.zones){
    if(z.index>2)continue
    const sets=acts.filter(a=>a.s===z.index).sort((a,b)=>a.start-b.start)
    const current=sets.find(a=>a.start<=minute&&minute<a.end)
    const next=sets.find(a=>a.start>minute)
    const last=sets.findLast(a=>a.end<=minute)
    const change=audienceChange(z,frame,previous)
    const occupancy=z.name+' · '+z.v+'% ocupare.'
    const lead=next?next.start-minute:Infinity
    const major=next&&(largest(next)||!isEvent(next)&&score(next)>=80)
    const announce=major&&lead<=30||lead<=15&&(!current||isEvent(next))&&change>=0
    // At a direct changeover anchor the message to what is happening now.
    // A ceremony taking over the same stage supersedes the previous ending.
    if(current&&isEvent(current)){
      const text=change<0?z.name+' · O parte din public se retrage.':z.name+' · Până la '+clockText(current.end)+'.'
      add(115,z,'moment',current.id,'Moment artistic · '+current.name,text)
    }else if(announce){
      const title=(largest(next)?'Headliner · ':'')+next.name+' în '+lead+' min'
      const text=change>0?'Publicul se îndreaptă spre '+z.name+'.':z.name+' · Începe la '+clockText(next.start)+'.'
      add(major?110:isEvent(next)?100:73,z,'soon',next.id,title,text)
    }else if(current){
      const rank=minute-current.start<5?101:largest(current)?90:65
      add(rank+score(current)/100,z,'live',current.id,current.name+' · Live',occupancy)
    }else if(last&&minute===last.end&&change<0){
      add(96+score(last)/100,z,'end',last.id,last.name+' · Final',z.name+' · Publicul se dispersează.')
    }else if(next&&(lead<=15||!gate&&firstShow&&first===next)){
      add(72,z,'soon',next.id,next.name+' la '+clockText(next.start),z.name+' · Urmează în program.')
    }else if(z.v>=80){
      add(74,z,'busy','stage','Aglomerație la scenă',occupancy)
    }
  }

  const path=frame.zones.find(z=>z.index===5)
  if(path?.v>=80){
    const change=audienceChange(path,frame,previous)
    const title=change<0?'Aleea se eliberează treptat':'Aglomerație pe alee'
    add(path.v>=100?93:64,path,'busy','path',title,path.name+' · '+path.v+'% ocupare.')
  }
  if(gate){
    if(opening){
      const detail=firstShow?first.name+' la '+clockText(first.start):'Acces de la '+clockText(open)
      add(120,gate,'entry','open','Se deschid porțile',gate.name+' · '+detail+'.')
    }else if(gate.v>=80||frame.entering!==frame.leaving){
      const exit=frame.leaving>frame.entering
      const title=gate.v>=80?'Aglomerație la poartă':exit?'Publicul iese din festival':'Publicul intră în festival'
      const text=firstShow&&gate.v<80?'Primul spectacol începe la '+clockText(first.start)+'.':gate.v+'% ocupare.'
      add(gate.v>=100?93:gate.v>=80?68:20,gate,gate.v>=80?'busy':exit?'exit':'entry','gate',title,gate.name+' · '+text)
    }
  }
  return notices.sort((a,b)=>b.rank-a.rank).map(n=>n.item)
}
