import {center,id,kind} from '../geo'

// Centre lines traced on the original Nibiru plan. Project from the original
// metric frame via WGS84 so an edit to the outer site bounds cannot shift the
// network. The simulator validates each leg against the current walking grid.
const lon=28.6410824,lat=43.96588745
const scale=111320*Math.cos(lat*Math.PI/180)

export function defaultLanes(plan,geometry){
  const features=new Map(plan.features.map(f=>[id(f),f]))
  const gate=features.get('nib-156')
  if(!gate||kind(gate)!=='exit'||!['surf-053','surf-108','nib-350','nib-195','nib-189'].every(k=>features.has(k)))return []
  const other=plan.features.find(f=>kind(f)==='exit'&&f!==gate)
  const project=([x,y])=>geometry.project([lon+x/scale,lat-y/111320])
  const lanes=[]
  function add(id,name,width,points,options={}){
    const line=points.map(project)
    if(options.gate!=null)line.unshift(geometry.project(center(options.gate===0?gate:other)))
    lanes.push({id,name,width,points:line,direction:'both',...options})
  }

  // Shared junctions. Widths describe the usable corridor in the scenario,
  // independently of the full length of the entrance building in the GIS.
  const fork=[87,-16],square=[89.25,1.25],west=[35.2,136.8],central=[157,108]
  const arena=[123.5,195.75],arenaEntry=[146.4,204.14],south=[245.5,237]
  const east=[307.5,264.75],main=[346.25,86.75]
  add('entry-1','Poarta Acces 1',14,[[90,-40],[96,-26],fork],{gate:0})
  add('beer-garden','Beer Garden · Scena 01',3.5,
    [fork,[65.45,-29.3],[43.6,-28.5],[34,-17]],{stage:1})
  add('promenade','Promenada principală',4.5,
    [fork,[118,-5],[141,3],[171,14],[193.75,33.5],[235,39],[259,42.5],[281,52.75],[307,61.75],main])
  add('center-stage','Piațeta Center Stage',10,[main,[367,107.75]],{stage:0})
  add('plaza','Piațeta de acces',9,[fork,square])
  add('central','Aleea centrală',6,
    [square,[96,10],[122.75,40],[147,65],[159.75,79.25],[162,94],central])
  add('arena','Aleea spre arenă',5,[central,[149,124],[136,161],arena,arenaEntry])
  add('arena-stage','Nibiru Arena · Scena 02',8,[arenaEntry,[157,237]],{stage:2})

  // The paths around the western roundabout and through the south plaza
  // connect both gates to the stages and the market.
  add('west','Aleea de vest',5,
    [square,[74,15.5],[60,29.75],[54,41],[50,47.75],[43,64],[38,81],[35.8,100],[36,118],west])
  add('west-arena','Ocolire spre arenă',4.5,
    [west,[43.5,153],[51.75,171.25],[63.75,189.75],[76.5,203.75],[93.75,216.75],[107.5,224.5],[113.5,221.5],arena])
  add('west-central','Legătura dintre ronduri',6,[west,[54,138],[77,136.75],[98,132.75],[115,128.5],[137.5,120.75],central])
  add('central-south','Rond central – piațeta de sud',4,
    [central,[172,113.75],[184.75,117.25],[201,133],[213.5,141.5],[228,148],[237,197],[240,213.25],[245.5,230.5],south])
  add('south','Aleea de sud',5,[east,[293.75,251.5],[285,251],south,[198.5,221.25],[161.75,207.75],arenaEntry])
  add('east','Aleea de est',4.5,[east,[327,266.75],[333.5,235.5],[349.5,239],[372.75,198],[385.75,177.75],[372,151],main])
  if(other&&id(other)==='nib-008'){
    add('entry-2','Poarta Acces 2',12,[[313,318],[317,294],east],{gate:1})
  }
  // Public streets through the market. Shared vertices are real junctions,
  // so people can turn into each row without cutting through a shop.
  const market=[192,99],across=[221,80],northRow=[264,76],corner=[306,84.5]
  const endRow=[299,131],garden=[305.5,162],curve=[353,173],stands=[184.75,117.25]
  add('market-north','Bulevardul standurilor',5,
    [stands,market,[200,91],across,[242,78],northRow,[285,78],corner,[330,95],[347,109],[372,151]])
  add('market-link','Acces de pe promenadă',4,
    [[193.75,33.5],[212.5,40],[211,54],[207,70],across])
  add('market-cafes','Aleea cafenelelor',3.4,
    [market,[209,103],[214,105],[223,108],[226,111],[229,111],[233,112],[238,114],[241,115],[250,118],[259,121],[259,122],[278.5,124],endRow])
  add('market-south','Piața de sud',4.5,
    [[228,148],[244.5,149],[260,152],[279,154],[293,158],garden,[305.5,166],[317.5,176],[320.5,177],[331.5,181],[338.5,184],[343.5,184],[350.5,177],curve,[375.5,174.5],[385.75,177.75]])
  add('market-east','Aleea restaurantelor',3.6,
    [corner,[326,96],[340,111.5],[338,109.5],[324,114.5],[321,115.5],[313,118.5],[306,123],endRow,[300,144],garden])
  add('market-ring','Arcada de est',3.2,
    [[340,111.5],[349,125],[354,139],[357,149],[357,171],curve])
  add('market-west','Legătura spre terenuri',3.2,
    [[159.75,79.25],[169,86],[182,91],market])
  add('market-square','Piața centrală',3.2,
    [[226,111],[221,125.5],[218,130],[213.5,141.5]])
  add('garden-route','Ocolire prin piațeta de sud',4,
    [garden,[307,184],[301,195],[286,196],[292,202],[292,204],[289,207],[263,204],[257,204],[254,215],[253,217],[252,219],[252,224],[254,226],[258,226],[267.5,231.5],[245.5,237]])
  return lanes
}
