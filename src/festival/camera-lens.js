// The browser's GIS render and the server's image instructions must use
// the same perspective, including the displacement of roofs above ground.
export function lens(camera,w,h){
  const [x,y,z]=camera.position,[a,b,c]=camera.lookAt
  const length=Math.hypot(a-x,b-y),ux=length?(a-x)/length:0,uy=length?(b-y)/length:1
  const pitch=Math.atan2(z-c,length),co=Math.cos(pitch),si=Math.sin(pitch)
  const focal=w/2/Math.tan(camera.horizontalFov*Math.PI/360)
  function view([e,n],height=0){
    const forward=(e-x)*ux+(n-y)*uy
    return [(e-x)*uy-(n-y)*ux,(z-height)*co-forward*si,forward*co+(z-height)*si]
  }
  const project=([right,down,depth])=>[w/2+right*focal/depth,h/2+down*focal/depth]
  return {view,project,horizon:Math.max(0,h/2-focal*Math.tan(pitch))}
}

export function cameraProjection(camera,w,h){
  const {view,project}=lens(camera,w,h)
  return (point,height=0)=>project(view(point,height))
}
