import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { aiRoute } from './openrouter.mjs'
import { artistRoute } from './artists.mjs'
import { assistantRoute, loadModels } from './assistant.mjs'

// Only serve the built frontend. Never expose the source tree or local configuration.
const files = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'],
  ['/app.js', 'app.js'], ['/app.css', 'app.css'],
  ['/maplibre-gl.js', 'maplibre-gl.js'], ['/maplibre-gl.css', 'maplibre-gl.css'],
  ['/LICENSE.txt', 'LICENSE.txt']
])
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', txt: 'text/plain' }
const folder = new URL('./dist/', import.meta.url)

async function respond(req, res) {
  const name = files.get(req.url.split('?')[0])
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '')) {
    res.writeHead(403).end()
    return
  }
  if (req.url === '/api/gis') return aiRoute(req,res)
  if (req.url === '/api/assistant' || req.url === '/api/assistant/models') return assistantRoute(req,res)
  if (req.url.startsWith('/api/artists/')) return artistRoute(req,res)
  if (!name || !['HEAD', 'GET'].includes(req.method)) {
    res.writeHead(name ? 405 : 404).end()
    return
  }
  try {
    const body = await readFile(new URL(name, folder))
    res.writeHead(200, {
      'Content-Type': mime[name.split('.').pop()] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff'
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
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
      const paths = ['','app.js','app.css','maplibre-gl.js','maplibre-gl.css']
      await Promise.all(paths.map(async path => {
        const response = await fetch(url + path, {signal: AbortSignal.timeout(4000)})
        if (response.status !== 200 || !(await response.arrayBuffer()).byteLength)
          throw Error('Verificarea a esuat pentru ' + url + path + '. Ruleaza npm run build.')
      }))
      console.log('Festival Twin  ' + url + '  (HTTP 200, 5/5 fisiere)')
      const ai = await fetch(url+'api/gis',{signal:AbortSignal.timeout(4000)})
      if(!ai.ok) throw Error('Ruta locala AI nu este disponibila.')
      const {configured,model}=await ai.json()
      console.log('OpenRouter  '+model+' (Asistent GIS)  | '+(configured?'cheie configurata':'cheie lipsa'))
      const assistant = await (await fetch(url+'api/assistant',{signal:AbortSignal.timeout(4000)})).json()
      console.log('Asistent AI  '+assistant.model+' implicit, se poate schimba din pagina')
      const keys = await (await fetch(url+'api/artists/status',{signal:AbortSignal.timeout(4000)})).json()
      console.log('Last.fm  | '+(keys.lastfm?'cheie configurata':'cheie lipsa (optional, popularitatea foloseste doar Deezer)')+'  · chei in .env')
      if (port !== 5173) console.log('Portul 5173 este ocupat. Datele salvate in browser sunt separate pe fiecare port.')
      if (check) {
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
