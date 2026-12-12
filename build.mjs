import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { serve } from './server.mjs';
import { dronePhoto,dronePhotoData } from './camera-api.mjs';
import { dronePhotoPath } from './src/festival/drone-reference.js';
const dev = process.argv.includes('--dev');
fs.mkdirSync('dist',{recursive:true});
for (const name of ['maplibre-gl.js','maplibre-gl.css','LICENSE.txt'])
  fs.copyFileSync('node_modules/maplibre-gl/dist/'+name,'dist/'+name);
fs.copyFileSync('index.html','dist/index.html');
fs.mkdirSync('dist/media',{recursive:true})
fs.writeFileSync('dist/'+dronePhotoPath,dronePhoto)
for(const name of ['media/day-opening.png','media/day-thermal.png']){
 fs.copyFileSync('public/'+name,'dist/'+name)
}
for(const folder of ['media/day-1','media/day-1-thermal']){
 const album=JSON.parse(fs.readFileSync('public/'+folder+'/manifest.json','utf8'))
 fs.mkdirSync('dist/'+folder,{recursive:true})
 for(const {url} of album.frames){
  if(!/^media\/day-1(?:-thermal)?\/\d\d-\d\d\.webp$/.test(url))throw Error('Fișier de arhivă nevalid.')
  fs.copyFileSync('public/'+url,'dist/'+url)
 }
}
const options={entryPoints:['src/main.jsx'],bundle:true,loader:{'.geojson':'json','.webp':'dataurl'},outfile:'dist/app.js',minify:true,legalComments:'eof',define:{'process.env.NODE_ENV':'"production"'}};
if (dev){
 const ctx=await esbuild.context(options);
 try {
   await ctx.rebuild();
   await ctx.watch();
   await serve({open:process.argv.includes('--open')});
 } catch (error) {
   await ctx.dispose();
   throw error;
 }
} else {
 await esbuild.build(options);
 const read=name=>fs.readFileSync('dist/'+name,'utf8')
 const html=read('index.html').replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,
 (_,f)=>'<style>'+read(f)+'</style>').replace(/<script src="\.\/([^"]+)"><\/script>/g,
 (_,f)=>'<script>'+read(f).replace(/<\/script/gi,'<\\/script')+'\n</script>')
 .replaceAll(dronePhotoPath,dronePhotoData)
 .replace(/media\/day-(?:opening|thermal)\.png/g,url=>'data:image/png;base64,'+fs.readFileSync('dist/'+url).toString('base64'))
 .replace(/media\/day-1(?:-thermal)?\/\d\d-\d\d\.webp/g,url=>'data:image/webp;base64,'+fs.readFileSync('dist/'+url).toString('base64'))
 const licenses=['react','react-dom','scheduler','lucide-react'].map(n=>n+'\n'+fs.readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n')
 fs.writeFileSync('Festival-Twin.html',html+'\n<!--\n'+(read('LICENSE.txt')+'\n'+licenses).replaceAll('--','- -')+'\n-->')
 console.log('Build OK: dist/index.html + Festival-Twin.html')
}
