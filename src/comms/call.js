import {store,onSignal,signal,nameOf} from './client'

// One call at a time per tab, browser to browser (WebRTC). The local server relays the setup messages only.
// No STUN/TURN servers: both ends run on this machine, so local addresses are enough and nothing leaves it.
// Without a free camera or microphone the call still works, with a drawn picture and silence.

const RING_MS=30000
let pc=null,local=null,remote=null,pending=[],ringTimer=null,ring=null,fake=null

const call=()=>store.get().call
const setCall=patch=>store.set(s=>({call:s.call?{...s.call,...patch}:null}))
const me=()=>store.get().me
const id=()=>crypto.randomUUID()

async function media(video){
  const want={audio:{echoCancellation:true,noiseSuppression:true},video:video?{width:{ideal:640},height:{ideal:480}}:false}
  try{return {stream:await navigator.mediaDevices.getUserMedia(want),simulated:false}}
  catch{
    // Try audio alone before falling back to a fully simulated stream.
    if(video){
      try{
        const audio=await navigator.mediaDevices.getUserMedia({audio:true})
        const stream=simulated(true);stream.getAudioTracks().forEach(t=>stream.removeTrack(t))
        audio.getAudioTracks().forEach(t=>stream.addTrack(t))
        return {stream,simulated:'camera'}
      }catch{}
    }
    return {stream:simulated(video),simulated:'all'}
  }
}
// A canvas picture with the person's initials and a silent audio track.
function simulated(video){
  const stream=new MediaStream()
  const ctx=new AudioContext(),out=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),gain=ctx.createGain()
  gain.gain.value=0;osc.connect(gain).connect(out);osc.start()
  out.stream.getAudioTracks().forEach(t=>stream.addTrack(t))
  let timer=null
  if(video){
    const canvas=Object.assign(document.createElement('canvas'),{width:640,height:480}),g=canvas.getContext('2d')
    const name=me()?.name||'?',initials=name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()
    const draw=()=>{
      const t=Date.now()/1000
      g.fillStyle='#1d1a21';g.fillRect(0,0,640,480)
      g.fillStyle='#ffa0d1';g.beginPath();g.arc(320,215,92+Math.sin(t*2)*5,0,Math.PI*2);g.fill()
      g.fillStyle='#171217';g.font='700 74px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(initials,320,218)
      g.fillStyle='#f5f4f6';g.font='600 26px Arial';g.fillText(name,320,360)
      g.fillStyle='#b3afb8';g.font='18px Arial';g.fillText('Cameră simulată',320,395)
    }
    draw();timer=setInterval(draw,100)
    canvas.captureStream(10).getVideoTracks().forEach(t=>stream.addTrack(t))
  }
  fake={ctx,timer}
  return stream
}

function cleanup(){
  clearTimeout(ringTimer);stopRing()
  pc?.close();pc=null
  local?.getTracks().forEach(t=>t.stop());local=null;remote=null;pending=[]
  if(fake){clearInterval(fake.timer);fake.ctx.close().catch(()=>{});fake=null}
}
function end(reason='Apel încheiat'){
  cleanup()
  if(!call())return
  setCall({phase:'ended',reason,local:null,remote:null})
  const ended=call().id
  setTimeout(()=>{if(call()?.id===ended)store.set({call:null})},2200)
}
const send=(type,data)=>{const c=call();if(c)return signal(c.peer,type,c.id,data,c.peerConn).catch(()=>{})}

function connection(){
  pc=new RTCPeerConnection({iceServers:[]})
  local.getTracks().forEach(t=>pc.addTrack(t,local))
  remote=new MediaStream()
  pc.ontrack=e=>{remote.addTrack(e.track);setCall({remote})}
  pc.onicecandidate=e=>{if(e.candidate)send('ice',e.candidate.toJSON())}
  let lost=null
  pc.onconnectionstatechange=()=>{
    const state=pc?.connectionState
    clearTimeout(lost)
    if(state==='connected'&&call()?.phase!=='active')setCall({phase:'active',startedAt:Date.now()})
    if(state==='connected')setCall({unstable:false})
    // A closed tab on the other side shows up as "disconnected"; give a short network blip time to recover.
    if(state==='disconnected'){
      const current=call()?.id
      setCall({unstable:true})
      lost=setTimeout(()=>{if(call()?.id===current&&call().phase!=='ended')end('Legătura s-a întrerupt')},6000)
    }
    if(state==='failed')end('Legătura s-a întrerupt')
  }
}
async function flush(){for(const c of pending.splice(0))await pc.addIceCandidate(c).catch(()=>{})}

export async function startCall(peer,{video=false,transferredBy=null}={}){
  if(call()&&call().phase!=='ended')return
  const callId=id()
  store.set({call:{id:callId,peer,peerConn:null,direction:'out',video,phase:'ringing',transferredBy,muted:false,cameraOff:false}})
  const got=await media(video)
  if(call()?.id!==callId){got.stream.getTracks().forEach(t=>t.stop());return}
  local=got.stream
  setCall({local,simulated:got.simulated})
  try{await signal(peer,'invite',callId,{video,transferredBy})}
  catch(error){return end(error.message)}
  ringTimer=setTimeout(()=>{if(call()?.id===callId&&call().phase==='ringing'){send('hangup');end('Nu a răspuns')}},RING_MS)
}
export async function accept(){
  const c=call()
  if(!c||c.phase!=='incoming')return
  stopRing()
  setCall({phase:'connecting'})
  const got=await media(c.video)
  if(call()?.id!==c.id){got.stream.getTracks().forEach(t=>t.stop());return}
  local=got.stream
  setCall({local,simulated:got.simulated})
  connection()
  await send('accept')
}
export function decline(){
  const c=call()
  if(!c)return
  if(c.phase==='incoming')send('reject')
  else if(c.phase!=='ended')send('hangup')
  end(c.phase==='incoming'?'Apel respins':'Apel încheiat')
}
export const hangup=decline
// Blind transfer: the other person calls the target straight away, then this tab leaves the call.
export async function transfer(target){
  const c=call()
  if(!c||c.phase!=='active')return
  await send('transfer',{target,targetName:nameOf(store.get().users,target)})
  end('Apel transferat către '+nameOf(store.get().users,target))
}
export function toggleMute(){
  const c=call();if(!c||!local)return
  local.getAudioTracks().forEach(t=>t.enabled=c.muted)
  setCall({muted:!c.muted})
}
export function toggleCamera(){
  const c=call();if(!c||!local)return
  local.getVideoTracks().forEach(t=>t.enabled=c.cameraOff)
  setCall({cameraOff:!c.cameraOff})
  send('media',{cameraOff:!c.cameraOff})
}
export const dismiss=()=>{if(call()?.phase==='ended')store.set({call:null})}

onSignal(async ({kind,call:callId,from,fromConn,data})=>{
  const c=call()
  if(kind==='invite'){
    if(c&&c.phase!=='ended')return signal(from,'busy',callId,null,fromConn).catch(()=>{})
    store.set({call:{id:callId,peer:from,peerConn:fromConn,direction:'in',video:!!data?.video,phase:'incoming',
      transferredBy:data?.transferredBy??null,muted:false,cameraOff:false}})
    startRing()
    return
  }
  if(!c||c.id!==callId)return
  if(kind==='claimed'){cleanup();store.set({call:null});return}
  if(kind==='accept'&&c.direction==='out'&&c.phase==='ringing'){
    clearTimeout(ringTimer)
    setCall({peerConn:fromConn,phase:'connecting'})
    connection()
    const offer=await pc.createOffer()
    await pc.setLocalDescription(offer)
    send('offer',offer)
  }else if(kind==='offer'&&pc){
    await pc.setRemoteDescription(data)
    await flush()
    const answer=await pc.createAnswer()
    await pc.setLocalDescription(answer)
    send('answer',answer)
  }else if(kind==='answer'&&pc){
    await pc.setRemoteDescription(data)
    await flush()
  }else if(kind==='ice'){
    if(pc?.remoteDescription)await pc.addIceCandidate(data).catch(()=>{})
    else pending.push(data)
  }else if(kind==='reject')end('Apel respins')
  else if(kind==='busy')end('Persoana este într-un alt apel')
  else if(kind==='hangup')end(c.phase==='incoming'?'Apel pierdut':'Apel încheiat')
  else if(kind==='media')setCall({remoteCameraOff:!!data?.cameraOff})
  else if(kind==='transfer'&&data?.target){
    // The control room hands this call over: call the colleague with the same kind of call.
    const video=c.video
    cleanup();store.set({call:null})
    startCall(data.target,{video,transferredBy:from})
  }
})

// A soft two-tone ring, generated so the app needs no sound files.
function startRing(){
  stopRing()
  try{
    const ctx=new AudioContext()
    const beep=()=>{
      for(const [f,at] of [[880,0],[660,.25]]){
        const o=ctx.createOscillator(),g=ctx.createGain()
        o.frequency.value=f;g.gain.setValueAtTime(.0001,ctx.currentTime+at)
        g.gain.exponentialRampToValueAtTime(.18,ctx.currentTime+at+.02);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+at+.22)
        o.connect(g).connect(ctx.destination);o.start(ctx.currentTime+at);o.stop(ctx.currentTime+at+.25)
      }
    }
    beep()
    ring={ctx,timer:setInterval(beep,1800)}
  }catch{}
  navigator.vibrate?.([300,200,300])
}
function stopRing(){if(ring){clearInterval(ring.timer);ring.ctx.close().catch(()=>{});ring=null}}
