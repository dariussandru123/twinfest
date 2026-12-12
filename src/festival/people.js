// Silhouettes in screen space, anchored at the feet. A small sprite sheet
// avoids tracing thousands of bodies on every animation frame.
const sheets=new WeakMap()
const unit=32, height=48
function atlas(canvas){
 const sheet=canvas.ownerDocument.createElement('canvas')
 sheet.width=unit*8
 sheet.height=height*96
 const paint=sheet.getContext('2d')
 const rows=new Map()
 function draw(color){
  if(rows.has(color))return rows.get(color)
  const row=rows.size
  rows.set(color,row)
  for(let i=0;i<8;i++){
   paint.save()
   paint.translate(i*unit+16,row*height+42)
   const phase=i%4, lean=i>=4?1:-1
   const stride=[0,5,0,-5][phase]
   paint.fillStyle='#0615218c'
   paint.beginPath();paint.ellipse(2,0,12,3,0,0,Math.PI*2);paint.fill()
   paint.lineCap='round'
   function stroke(x,y,u,v,size,c){
    paint.beginPath();paint.moveTo(x,y);paint.lineTo(u,v)
    paint.lineWidth=size;paint.strokeStyle=c;paint.stroke()
   }
   for(const side of [-1,1]){
    const x=(4+stride*.72)*side
    stroke(side*3,-14,x,-2,5,'#122333')
    stroke(x,-2,x+lean*2,-2,3.8,'#d7e2e8')
    stroke(side*6,-25,side*(10-stride*.46),-15,4,'#e1b395')
   }
   stroke(0,-24,0,-15,17,'#10262fc9')
   stroke(0,-24,0,-15,14,color)
   stroke(-8,-24,8,-24,6.6,color)
   stroke(-1,-18,3,-18,3,'#101d2d22')
   const h=phase===2?1:0
   function head(x,y,r,c){
    paint.fillStyle=c
    paint.beginPath();paint.arc(x,y+h,r,0,Math.PI*2);paint.fill()
   }
   head(0,-34,7.6,'#0e202e')
   head(lean,-33,6.1,'#f1c7a6')
   head(-lean,-36,5.7,'#48382e')
   stroke(-4,-38,3,-39,3,color)
   paint.restore()
  }
  return row
 }
 return {sheet,draw}
}
export function silhouettes(ctx,list,alpha,minute,scale=1){
 if(!alpha||!list.length)return
 const canvas=ctx.canvas
 let cache=sheets.get(canvas)
 if(!cache){cache=atlas(canvas);sheets.set(canvas,cache)}
 const row=cache.draw(ctx.fillStyle)
 ctx.globalAlpha=alpha
 for(let k=0;k<list.length;k+=3){
  const x=list[k],y=list[k+1],r=list[k+2]
  const h=r*scale,w=h*unit/height
  if(list.opacity)ctx.globalAlpha=alpha*list.opacity[k/3]
  const phase=list.poses?.[k/3]??0
  const pose=(phase?Math.floor(minute*96+Math.abs(phase))%4:0)+(phase>0?4:0)
  ctx.drawImage(cache.sheet,unit*pose,height*row,unit,height,x-w*.5,y-h*.85,w,h)
 }
}
export function person(list,x,y,r,id,direction=0){
 const poses=list.poses??(list.poses=[])
 poses[list.length/3]=direction?Math.sign(direction)*(1+id%4):0
 list.push(x,y,r)
}
