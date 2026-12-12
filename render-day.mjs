// Offline asset compiler. Only needed to refresh the bundled demo when the
// default scenario changes. Does not use any service, credentials or archive.
import {createDayRenderer} from './src/festival/day-render.js'
import {createRequire} from 'node:module'
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {defaultDayPlan as day} from './day-defaults.mjs'
const {createCanvas,loadImage}=createRequire(import.meta.url)('@napi-rs/canvas')
const media=fileURLToPath(new URL('./public/media/',import.meta.url))
const canvas=createCanvas(1672,941)
const draw=createDayRenderer(canvas,await loadImage(media+'day-opening.png'),
 await loadImage(media+'nibirudroneimg.png'),day,await loadImage(media+'day-thermal.png'))
for(const mode of process.argv.includes('--thermal')?['thermal']:['rgb','thermal']){
 const folder=mode==='thermal'?'day-1-thermal/':'day-1/'
 const out=media+folder
 await mkdir(out,{recursive:true})
 const frames=[]
 for(const frame of day.frames){
  draw(frame,mode)
  const file=frame.time.replace(':','-')+'.webp'
  await writeFile(out+file,await canvas.encode('webp',91))
  frames.push({...frame,url:'media/'+folder+file})
 }
 await writeFile(out+'manifest.json',JSON.stringify({...day,frames},null,1)+'\n')
 console.log('Ziua 1 · '+mode+' · '+frames.length+' cadre locale · '+canvas.width+' × '+canvas.height)
}
