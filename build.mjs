import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { serve } from './server.mjs';
const dev = process.argv.includes('--dev');
fs.mkdirSync('dist',{recursive:true});
for (const name of ['maplibre-gl.js','maplibre-gl.css','LICENSE.txt'])
  fs.copyFileSync('node_modules/maplibre-gl/dist/'+name,'dist/'+name);
fs.copyFileSync('index.html','dist/index.html');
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
 const licenses=['react','react-dom','scheduler','lucide-react'].map(n=>n+'\n'+fs.readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n')
 fs.writeFileSync('Festival-Twin.html',html+'\n<!--\n'+(read('LICENSE.txt')+'\n'+licenses).replaceAll('--','- -')+'\n-->')
 console.log('Build OK: dist/index.html + Festival-Twin.html')
}
