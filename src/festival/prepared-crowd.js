import {crowdLayout} from './twin-geometry'
import {loadLanes} from './lanes'
import {crowdMotion} from './crowd-motion'
import {simulationEvents} from './simulation-events'

// Keep just the last set of routes for a plan. The live feed and the map
// create separate, equivalent forecasts. Lane edits are saved separately
// from the GIS plan, so check both inputs when either page is mounted.
const routes=new WeakMap()
const timelines=new WeakMap()

export function prepareCrowd(plan,geometry,result){
  const cached=routes.get(plan)
  const lanes=loadLanes(plan,geometry)
  const network=JSON.stringify(lanes)
  const demand=JSON.stringify(result)
  if(cached?.network===network&&cached.demand===demand)return cached
  const layout=cached?.network===network?cached.layout:crowdLayout(plan,geometry,lanes)
  const entry={network,demand,layout,motion:crowdMotion(result,layout)}
  routes.set(plan,entry)
  return entry
}

// The live clock only reads the current minute. Build the full timeline
// on the first visit to the simulation, and discard it with its routes.
export function preparedEvents(result,motion){
  if(!motion)return simulationEvents(result,motion)
  if(!timelines.has(motion))timelines.set(motion,simulationEvents(result,motion))
  return timelines.get(motion)
}
