import {detailScale as scale} from './drone-zones.js'

// RAISR-style supervised super-resolution. Predict all 64 subpixels of
// each sampled pixel from its 5x5 neighbourhood. No inference runtime.
const angles=12,bins=angles*3*3,features=24,outputs=scale*scale
const row=features+outputs
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
function luminance(rgba){
 const gray=new Float32Array(rgba.length/4)
 for(let i=0,k=0;i<gray.length;i++,k+=4)gray[i]=.299*rgba[k]+.587*rgba[k+1]+.114*rgba[k+2]
 return gray
}

// The local structure tensor distinguishes edges, texture and smooth areas.
// Subtracting the centre makes each filter invariant to a brightness shift.
function patch(luma,width,k,f){
 const center=luma[k]
 let xx=0,xy=0,yy=0,n=0
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
  const p=k+y*width+x
  if(x||y)f[n++]=luma[p]-center
  if(Math.abs(x)<2&&Math.abs(y)<2){
   const dx=luma[p+1]-luma[p-1],dy=luma[p+width]-luma[p-width]
   xx+=dx*dx;xy+=dx*dy;yy+=dy*dy
  }
 }
 const trace=xx+yy
 const strength=trace<700?0:trace<14000?1:2
 const anisotropy=((xx-yy)**2+4*xy*xy)/(trace*trace+1)
 const coherence=anisotropy<.17?0:anisotropy<.65?1:2
 const direction=(Math.round(Math.atan2(2*xy,xx-yy)*angles/(2*Math.PI))+angles)%angles
 return (strength*3+coherence)*angles+direction
}
export function trainFilters(pixels,width,height){
 const groups=Array.from({length:bins},()=>new Float64Array(features*row))
 const f=new Float64Array(row)
 let samples=0
 function learn(high,width,height,ox,oy){
  const w=Math.floor((width-ox)/scale),h=Math.floor((height-oy)/scale)
  const low=new Float32Array(w*h)
  // Form matched low and high resolution examples at different sampling phases.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*scale+oy)*width+x*scale+ox
   let sum=0
   for(let j=k;j<k+width*scale;j+=width)for(let i=0;i<scale;i++)sum+=high[j+i]
   low[y*w+x]=sum/outputs
  }
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   const k=y*w+x,a=groups[patch(low,w,k,f)]
   const base=(y*scale+oy)*width+x*scale+ox
   for(let j=0;j<outputs;j++)f[features+j]=high[base+Math.floor(j/scale)*width+j%scale]-low[k]
   for(let i=0;i<features;i++){
    const v=f[i]
    for(let j=i;j<row;j++)a[i*row+j]+=v*f[j]
   }
   samples++
  }
 }
 function finish(){
  const filters=new Float32Array(bins*features*outputs)
  for(const [b,a] of groups.entries()){
   // Ridge regression with a single solve for every output position.
   let trace=0
   for(let i=0;i<features;i++)trace+=a[i*row+i]
   for(let i=0;i<features;i++){
    for(let j=0;j<i;j++)a[i*row+j]=a[j*row+i]
    a[i*row+i]+=Math.max(1,trace*.0001)
   }
   for(let i=0;i<features;i++){
    const diagonal=a[i*row+i]
    for(let j=i;j<row;j++)a[i*row+j]/=diagonal
    for(let k=0;k<features;k++)if(k!==i){
     const v=a[k*row+i]
     for(let j=i;j<row;j++)a[k*row+j]-=v*a[i*row+j]
    }
   }
   for(let i=0;i<features;i++)for(let j=0;j<outputs;j++)
    filters[(b*outputs+j)*features+i]=a[i*row+features+j]
  }
  return {filters,samples}
 }
 const high=luminance(pixels)
 for(const [ox,oy] of [[0,0],[6,2],[2,5],[5,7]])learn(high,width,height,ox,oy)
 return finish()
}

// Keep chroma and the exposure of the source. Apply only learned luminance
// detail, bounded by the local intensity range. Thermal frames stay gray.
export function reconstruct(rgba,width,height,filters,thermal,ctx){
 const gray=luminance(rgba),f=new Float32Array(features)
 // Process 24 input rows at a time instead of copying another full 108 MB frame.
 const stride=width*scale
 for(let top=0;top<height;top+=24){
  const bottom=Math.min(height,top+24)
  const strip=ctx.getImageData(0,top*scale,stride,(bottom-top)*scale)
  const out=strip.data
  for(let y=Math.max(top,2);y<Math.min(bottom,height-2);y++)for(let x=2;x<width-2;x++){
   const k=y*width+x,center=gray[k],base=patch(gray,width,k,f)*outputs*features
   let lo=0,hi=0
   for(let i=0;i<features;i++){lo=Math.min(lo,f[i]);hi=Math.max(hi,f[i])}
   const bound=Math.min(8,(hi-lo)*.08)
   for(let s=0;s<outputs;s++){
    const m=base+s*features
    let residual=0
    for(let i=0;i<features;i+=4)
     residual+=filters[m+i]*f[i]+filters[m+i+1]*f[i+1]+filters[m+i+2]*f[i+2]+filters[m+i+3]*f[i+3]
    const value=center+clamp(residual,lo-bound,hi+bound)
    const p=(((y-top)*scale+Math.floor(s/scale))*stride+x*scale+s%scale)*4
    const light=.299*out[p]+.587*out[p+1]+.114*out[p+2]
    const detail=clamp(value-light,-40,40)
    if(thermal)out[p]=out[p+1]=out[p+2]=light+detail
    else{out[p]+=detail;out[p+1]+=detail;out[p+2]+=detail}
   }
  }
  ctx.putImageData(strip,0,top*scale)
 }
}
