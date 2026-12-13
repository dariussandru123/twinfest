import * as esbuild from 'esbuild';
import fs from 'node:fs';
import {createHash} from 'node:crypto'
import {detailBounds,detailScale} from './src/festival/drone-zones.js'
import { serve } from './server.mjs';
import { dronePhoto,dronePhotoData } from './camera-api.mjs';
import { dronePhotoPath } from './src/festival/drone-reference.js';
const dev = process.argv.includes('--dev');
fs.mkdirSync('dist',{recursive:true});
for (const name of ['maplibre-gl.js','maplibre-gl.css','LICENSE.txt'])
  fs.copyFileSync('node_modules/maplibre-gl/dist/'+name,'dist/'+name);
fs.copyFileSync('index.html','dist/index.html');
fs.copyFileSync('field.html','dist/field.html');
fs.mkdirSync('dist/media',{recursive:true})
fs.writeFileSync('dist/'+dronePhotoPath,dronePhoto)
for(const name of ['media/day-opening.png','media/day-thermal.png']){
 fs.copyFileSync('public/'+name,'dist/'+name)
}
// Details are shared by all camera zones. A missing or stale asset always
// falls back to the exact source capture instead of a different exposure.
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const worker=esbuild.buildSync({entryPoints:['src/festival/detail-worker.js'],minify:true,bundle:true,write:false,format:'iife'}).outputFiles[0].text
const parallelWorker=esbuild.buildSync({entryPoints:['src/festival/parallel-worker.js'],minify:true,bundle:true,write:false,format:'iife'}).outputFiles[0].text
const workerId=hash(worker).slice(0,12)
const detailFiles={}
const index='public/media/day-details/manifest.json'
const detailIndex=fs.existsSync(index)?JSON.parse(fs.readFileSync(index,'utf8')):null
// Lower-resolution exports are previews only. Never return one as the final detail.
const valid=[4,detailScale].includes(detailIndex?.scale)&&JSON.stringify(detailIndex.bounds)===JSON.stringify(detailBounds)
for(const folder of ['media/day-1','media/day-1-thermal']){
 const album=JSON.parse(fs.readFileSync('public/'+folder+'/manifest.json','utf8'))
 fs.mkdirSync('dist/'+folder,{recursive:true})
 const mode=folder==='media/day-1'?'rgb':'thermal'
 const detailDir='media/day-details/'+mode
 fs.mkdirSync('dist/'+detailDir,{recursive:true})
 for(const {url,minute} of album.frames){
  if(!/^media\/day-1(?:-thermal)?\/\d\d-\d\d\.webp$/.test(url))throw Error('Fișier de arhivă nevalid.')
  fs.copyFileSync('public/'+url,'dist/'+url)
  const source=hash(fs.readFileSync('public/'+url))
  const entry=detailFiles[mode+'/'+minute]={detailHash:workerId+'-'+source}
  const detail=valid&&detailIndex.frames[url]
  const relative=detailDir+'/'+url.split('/').pop()
  if(!detail||detail.minute!==minute||detail.url!==relative||!fs.existsSync('public/'+relative))continue
  if(source!==detail.source)continue
  const image=fs.readFileSync('public/'+relative)
  if(hash(image)!==detail.sha)continue
  fs.writeFileSync('dist/'+relative,image)
  const field=detailIndex.scale===detailScale?'detailUrl':'previewUrl'
  entry[field]=relative+'?v='+detail.sha.slice(0,12)
 }
}
const options={entryPoints:['src/main.jsx'],bundle:true,loader:{'.geojson':'json','.webp':'dataurl'},outfile:'dist/app.js',minify:true,legalComments:'eof',define:{__DETAIL_WORKER__:JSON.stringify(worker),__PARALLEL_WORKER__:JSON.stringify(parallelWorker),__DAY_DETAILS__:JSON.stringify(detailFiles),'process.env.NODE_ENV':'"production"'}};
// The field staff app: a separate, phone-sized page served by the same local server (/field).
const field={...options,entryPoints:['src/field/main.jsx'],outfile:'dist/field.js'};
if (dev){
 const contexts=await Promise.all([options,field].map(o=>esbuild.context(o)));
 try {
   for(const ctx of contexts){await ctx.rebuild();await ctx.watch();}
   await serve({open:process.argv.includes('--open')});
 } catch (error) {
   await Promise.all(contexts.map(ctx=>ctx.dispose()));
   throw error;
 }
} else {
 await esbuild.build(field);
 // Keep the JS and CSS from the same build when a dev watcher is active.
 const {outputFiles}=await esbuild.build({...options,write:false})
 const built=new Map(outputFiles.map(file=>[file.path.split(/[\\/]/).pop(),file.text]))
 const read=name=>built.get(name)??fs.readFileSync('dist/'+name,'utf8')
 const html=read('index.html').replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,
 (_,f)=>'<style>'+read(f)+'</style>').replace(/<script src="\.\/([^"]+)"><\/script>/g,
 (_,f)=>'<script>'+read(f).replace(/<\/script/gi,'<\\/script')+'\n</script>')
 .replaceAll(dronePhotoPath,dronePhotoData)
 // Keep the standalone file small. Alongside the project, it can also
 // use the AI detail album. Moved on its own, it still has the originals.
 .replaceAll('media/day-details/','public/media/day-details/')
 .replace(/media\/day-(?:opening|thermal)\.png/g,url=>'data:image/png;base64,'+fs.readFileSync('dist/'+url).toString('base64'))
 .replace(/media\/day-1(?:-thermal)?\/\d\d-\d\d\.webp/g,url=>'data:image/webp;base64,'+fs.readFileSync('dist/'+url).toString('base64'))
 const expected=Object.keys(detailFiles).length
 if((html.match(/data:image\/webp;base64,/g)?.length??0)<expected||!html.includes('aerial-detail|'))throw Error('Export incomplet al camerelor.')
 for(const file of outputFiles)fs.writeFileSync(file.path,file.contents)
 const licenses=['react','react-dom','scheduler','lucide-react'].map(n=>n+'\n'+fs.readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n')
 fs.writeFileSync('Festival-Twin.html',html+'\n<!--\n'+(read('LICENSE.txt')+'\n'+licenses).replaceAll('--','- -')+'\n-->')
 console.log('Build OK: dist/index.html + Festival-Twin.html')
}
