import {simulateProgram,summarize} from './parallel'

// Bundled as a blob so the standalone HTML and the local server share
// the same worker implementation. Each batch owns and disposes its pool.
export function runExperiment({context,programs},progress,complete,fail){
 const pool=[],results=[]
 let url,timer,done=0,stopped=false,local=false
 function release(){
  for(const worker of pool)worker.terminate()
  pool.length=0
  if(url)URL.revokeObjectURL(url)
  url=null
 }
 function cancel(){
  stopped=true
  clearTimeout(timer)
  release()
 }
 function receive({id,trials}){
  if(stopped||results[id])return
  results[id]=trials
  progress(++done)
  if(done===programs.length){
   cancel()
   complete(summarize(programs,results))
  }
 }
 // Some browsers forbid workers on local files. Yield between programs.
 function fallback(){
  if(stopped||local)return
  local=true
  release()
  function next(){
   if(stopped)return
   const program=programs.find(p=>!results[p.id])
   try{
    receive({id:program.id,trials:simulateProgram(context,program.shows)})
    if(!stopped)timer=setTimeout(next,0)
   }catch(error){cancel();fail(error)}
  }
  timer=setTimeout(next,0)
 }
 try{
  if(typeof __PARALLEL_WORKER__==='undefined'||typeof Worker==='undefined')fallback()
  else{
   const size=Math.min(4,programs.length,Math.max(1,(navigator.hardwareConcurrency||4)-1))
   url=URL.createObjectURL(new Blob([__PARALLEL_WORKER__],{type:'text/javascript'}))
   for(let i=0;i<size;i++){
    const worker=new Worker(url)
    pool.push(worker)
    worker.onmessage=e=>receive(e.data)
    worker.onerror=e=>{e.preventDefault();fallback()}
    worker.postMessage({context,programs:programs.filter(p=>p.id%size===i).map(({id,shows})=>({id,shows}))})
   }
  }
 }catch{fallback()}
 return cancel
}
