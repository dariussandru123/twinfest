import {useMemo} from 'react'
import {useUI} from './ui'
import {forecast} from './forecast'

export function useForecast(variant=-1,program){
  const {event,shows:liveProgram,simDay:day,trains,forecasts,slots}=useUI()
  const shows=program??liveProgram
  const weather=forecasts[day]
  return useMemo(()=>forecast({event,shows,day,trains,weather,slots,variant}),[event,shows,day,trains,weather,slots,variant])
}

// Keep contiguous pressure windows apart, so a busy evening and the closing
// rush at a gate are separate events. Include the last partial step.
export function pressureWindows(frames){
  const windows=[],running=new Map()
  for(let i=0;i<frames.length;i++){
    const {minute,zones}=frames[i]
    for(const z of zones){
      if(z.v<80){running.delete(z.index);continue}
      let window=running.get(z.index)
      if(!window){
        window={start:minute,peak:minute,zone:z}
        windows.push(window)
        running.set(z.index,window)
      }
      window.end=frames[i+1]?.minute??minute
      if(z.v>window.zone.v){window.peak=minute;window.zone=z}
    }
  }
  return windows
}
export function frameIndex(frames,minute){
  const i=frames.findIndex(f=>f.minute>=minute)
  if(i<0)return frames.length-1
  return i>0&&minute-frames[i-1].minute<frames[i].minute-minute?i-1:i
}
