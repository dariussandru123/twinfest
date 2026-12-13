// Coordinates are measured on the registered 1672 × 941 aerial photograph.
// The shared cutout includes a margin around all six views for model context.
export const droneSize={x:0,y:0,width:1672,height:941}
export const detailBounds={x:392,y:240,width:752,height:560}
export const detailScale=8
export const aerialViews=[[725,655,3.8],[842,415,4.4],[614,499,4.1],[652,601,3.6],[889,391,3.6],[735,511,3.9]]

// The image is positioned within a 16:9 aperture, independent of the card's aspect ratio.
export function zoneStyle(index,bounds,view=aerialViews[index]){
 const [x,y,zoom]=view
 const w=droneSize.width/zoom,h=w*9/16
 return {left:50+(bounds.x-x)*100/w+'%',top:50+(bounds.y-y)*100/h+'%',
  width:bounds.width*100/w+'%',height:bounds.height*100/h+'%'}
}
