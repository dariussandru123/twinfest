import {cameraProjection} from './camera-lens.js'

export const dronePhotoPath='media/nibirudroneimg.png'
export const usesDronePhoto=(source,scene)=>source.drone&&scene?.site?.nibiru===true

// Ground landmarks in the supplied 1672 × 941 photograph, in 16:9 screen
// coordinates. Compare extents, not names: the organiser can rename a lot,
// move a stage or import an unrelated site under the event's original name.
const controls=[
 ['parking',[.651,.217,.783,.408]],
 ['parking',[.591,.061,.685,.214]],
 ['camping',[.550,.457,.650,.951]]
]

export function matchesDronePhoto(scene){
 if(!scene?.site?.overview||!scene.site.nibiru)return false
 const project=cameraProjection(scene.camera,16,9)
 const extents=[]
 for(const {kind,footprint} of scene.nearby){
  if(!footprint||(kind!=='parking'&&kind!=='camping'))continue
  const xs=[],ys=[]
  for(const p of footprint){
   const [x,y]=project(p)
   xs.push(x/16);ys.push(y/9)
  }
  extents.push({kind,box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]})
 }
 return controls.filter(([type,target])=>extents.some(({kind,box})=>
  kind===type&&box.every((v,i)=>Math.abs(v-target[i])<=.025))).length>=2
}
