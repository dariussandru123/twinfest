import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'

// Offline demo scenario. Online artist lookups are intentionally
// absent so rebuilding the pictures uses the original booking scores.
const script=buildSync({
 stdin:{resolveDir:fileURLToPath(new URL('.',import.meta.url)),contents:`
  import {initial} from './src/geo'
  import {demoLineup} from './src/festival/ui'
  import {fromDemo} from './src/festival/lineup'
  import {loadTrains} from './src/festival/trains.js'
  import {initialWeather} from './src/festival/conditions'
  import {defaultEvent} from './src/festival/event-defaults'
  import {dayCameraPlan} from './src/festival/day-camera-plan'

  export const plan=dayCameraPlan({
   event:defaultEvent,
   plan:initial,shows:fromDemo(demoLineup),trains:loadTrains(),forecasts:initialWeather()
  })
 `},
 platform:'node',bundle:true,format:'cjs',packages:'external',write:false,
 loader:{'.geojson':'json'},define:{'globalThis.localStorage':'undefined'}
})
const mod={exports:{}}
new Function('module','require',script.outputFiles[0].text)(mod,createRequire(import.meta.url))
export const defaultDayPlan=mod.exports.plan
