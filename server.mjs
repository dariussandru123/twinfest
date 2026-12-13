import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { aiRoute } from './openrouter.mjs'
import { cameraRoute,dronePhoto,generateDayFrame } from './camera-api.mjs'
import { dayArchiveRoute } from './day-archive.mjs'
import { dronePhotoPath } from './src/festival/drone-reference.js'
import { visionRoute } from './vision-api.mjs'
import { cartoRoute,basemapKey } from './carto.mjs'
import { artistRoute } from './artists.mjs'
import { assistantRoute, loadModels } from './assistant.mjs'
import { commsRoute, isCommsPath } from './comms.mjs'

// Only serve the built frontend. Never expose the source tree or local configuration.
const files = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'],
  ['/app.js', 'app.js'], ['/app.css', 'app.css'],
  ['/maplibre-gl.js', 'maplibre-gl.js'], ['/maplibre-gl.css', 'maplibre-gl.css'],
  ['/field', 'field.html'], ['/field.js', 'field.js'], ['/field.css', 'field.css'],
  ['/LICENSE.txt', 'LICENSE.txt'], ['/'+dronePhotoPath,dronePhotoPath],
  ['/media/day-opening.png','media/day-opening.png'],
  ['/media/day-thermal.png','media/day-thermal.png']
])
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', txt: 'text/plain' }
const folder = new URL('./dist/', import.meta.url)

async function respond(req, res) {
  const path = req.url.split('?')[0]
  const still = /^\/media\/(?:day-1(?:-thermal)?|day-details\/(?:rgb|thermal))\/\d\d-\d\d\.webp$/.test(path)
  const name = still ? path.slice(1) : files.get(path)
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '')) {
    res.writeHead(403).end()
    return
  }
  if (isCommsPath(path)) return commsRoute(req,res)
  if (path.startsWith('/api/carto/')) return cartoRoute(req,res)
  if (req.url === '/api/gis') return aiRoute(req,res)
  if (req.url === '/api/assistant' || req.url === '/api/assistant/models') return assistantRoute(req,res)
  if (req.url === '/api/camera' || req.url === '/api/camera/alert') return cameraRoute(req,res)
  if (path === '/api/day-camera' || path.startsWith('/api/day-camera/'))
    return dayArchiveRoute(req,res,{generate:generateDayFrame})
  if (req.url === '/api/vision') return visionRoute(req,res)
  if (req.url.startsWith('/api/artists/')) return artistRoute(req,res)
  if (!name || !['HEAD', 'GET'].includes(req.method)) {
    res.writeHead(name ? 405 : 404).end()
    return
  }
  try {
    const body = name===dronePhotoPath?dronePhoto:await readFile(new URL(name, folder))
    res.writeHead(200, {
      'Content-Type': still?'image/webp':name.endsWith('.png')?'image/png':mime[name.split('.').pop()] + '; charset=utf-8',
      'Cache-Control': still?'private, max-age=3600':'no-store',
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff'
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    if(still)return res.writeHead(404).end()
    res.writeHead(503).end('Lipseste dist/' + name + '. Ruleaza npm run build.')
  }
}

function listen(host, port) {
  return new Promise((resolve, reject) => {
    const server = createServer(respond)
    server.once('error', reject)
    server.listen({host, port, ipv6Only: host === '::1'}, () => resolve(server))
  })
}

export async function serve({open = false, check = false} = {}) {
  for (let port = 5173; port <= 5183; port++) {
    const servers = []
    try {
      for (const host of ['127.0.0.1', '::1']) {
        try {
          servers.push(await listen(host, port))
        } catch (error) {
          if (host === '::1' && ['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(error.code)) continue
          throw error
        }
      }
      const url = 'http://localhost:' + port + '/'
      const paths = ['','app.js','app.css','maplibre-gl.js','maplibre-gl.css','field','field.js','field.css']
      await Promise.all(paths.map(async path => {
        const response = await fetch(url + path, {signal: AbortSignal.timeout(4000)})
        if (response.status !== 200 || !(await response.arrayBuffer()).byteLength)
          throw Error('Verificarea a esuat pentru ' + url + path + '. Ruleaza npm run build.')
      }))
      console.log('Festival Twin  ' + url + '  (HTTP 200, '+paths.length+'/'+paths.length+' fisiere)  · Aplicatia de teren: '+url+'field')
      const photo=await fetch(url+dronePhotoPath,{signal:AbortSignal.timeout(4000)})
      if(!photo.ok||photo.headers.get('content-type')!=='image/png'||!Buffer.from(await photo.arrayBuffer()).equals(dronePhoto))
        throw Error('Fotografia etalon a dronei nu corespunde originalului.')
      const ai = await fetch(url+'api/gis',{signal:AbortSignal.timeout(4000)})
      if(!ai.ok) throw Error('Ruta locala AI nu este disponibila.')
      const {configured,model}=await ai.json()
      console.log('CARTO Basemaps  | '+(await basemapKey()?'cheie API configurată':'cheie API lipsă')+'  · CARTO_API_KEY în .env.local sau .env')
      console.log('OpenRouter  '+model+' (Asistent GIS)  | '+(configured?'cheie configurata':'cheie lipsa'))
      const assistant = await (await fetch(url+'api/assistant',{signal:AbortSignal.timeout(4000)})).json()
      console.log('Asistent AI  '+assistant.model+' implicit, se poate schimba din pagina')
      const camera=await fetch(url+'api/camera',{signal:AbortSignal.timeout(4000)})
      if(!camera.ok) throw Error('Ruta locala pentru camere nu este disponibila.')
      const frames=await camera.json()
      console.log('Camere AI   '+(frames.configured?'configurate':'neconfigurate')+'  | '+frames.interval/60+' min')
      const keys = await (await fetch(url+'api/artists/status',{signal:AbortSignal.timeout(4000)})).json()
      console.log('Last.fm  | '+(keys.lastfm?'cheie configurata':'cheie lipsa (optional, popularitatea foloseste doar Deezer)')+'  · chei in .env')
      if (port !== 5173) console.log('Portul 5173 este ocupat. Datele salvate in browser sunt separate pe fiecare port.')
      if (check) {
        const alert=await fetch(url+'api/camera/alert',{signal:AbortSignal.timeout(4000)})
        if(!alert.ok) throw Error('Verifică modelul de imagine configurat pentru alerte.')
        for(const thermal of [false,true]){
          const archive=await fetch(url+'api/day-camera'+(thermal?'/thermal':''))
          if(!archive.ok||!Array.isArray((await archive.json()).frames))throw Error('Arhiva nu răspunde.')
          const dir=thermal?'day-1-thermal':'day-1'
          const album=JSON.parse(await readFile(new URL('./public/media/'+dir+'/manifest.json',import.meta.url)))
          for(const frame of album.frames){
            const still=await fetch(url+frame.url)
            if(!still.ok||still.headers.get('content-type')!=='image/webp'||
               !Buffer.from(await still.arrayBuffer()).equals(await readFile(new URL('../public/'+frame.url,folder))))
              throw Error('Cadru lipsă sau modificat la '+frame.time)
          }
          console.log('Ziua 1  | '+album.frames.length+' cadre '+(thermal?'termice':'color')+' pe server · arhivă disponibilă')
        }
        servers.forEach(server => server.close())
        return
      }
      console.log('Pastreaza aceasta fereastra deschisa. Ctrl+C opreste serverul.')
      // Download the OpenRouter model list now, so the picker in the page opens with it.
      loadModels().catch(() => console.log('Lista de modele OpenRouter nu s-a incarcat. Asistentul AI foloseste modelul implicit.'))
      if (open && process.platform === 'win32') {
        spawn('explorer.exe', [url], {windowsHide: true, stdio: 'ignore'})
          .on('error', () => console.log('Deschide manual ' + url))
      }
      return
    } catch (error) {
      servers.forEach(server => server.close())
      if (error.code !== 'EADDRINUSE') throw error
    }
  }
  throw Error('Toate porturile locale 5173-5183 sunt ocupate.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve({open: process.argv.includes('--open'), check: process.argv.includes('--check')})
}
