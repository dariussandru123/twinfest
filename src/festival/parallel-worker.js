import {simulateProgram} from './parallel'

self.onmessage=({data:{context,programs}})=>{
 for(const {id,shows} of programs)self.postMessage({id,trials:simulateProgram(context,shows)})
}
