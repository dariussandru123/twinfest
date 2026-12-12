import * as esbuild from 'esbuild';
import fs from 'node:fs';
const dev = process.argv.includes('--dev');
fs.mkdirSync('dist',{recursive:true});
for (const name of ['maplibre-gl.js','maplibre-gl.css','LICENSE.txt'])
  fs.copyFileSync('node_modules/maplibre-gl/dist/'+name,'dist/'+name);
fs.copyFileSync('index.html','dist/index.html');
const options={entryPoints:['src/main.jsx'],bundle:true,loader:{'.geojson':'json'},outfile:'dist/app.js',minify:true,legalComments:'eof',define:{'process.env.NODE_ENV':'"production"'}};
if (dev || process.argv.includes('--serve')){
 const ctx=await esbuild.context(options);
 if(dev)await ctx.watch();
 const server=await ctx.serve({servedir:'dist',host:'127.0.0.1',port:5173});
 console.log('Festival Twin http://127.0.0.1:'+server.port);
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
