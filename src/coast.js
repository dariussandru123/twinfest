// CARTO streets v2. Keep the provider's source URL, glyphs and font families.
const zoom = (...stops) => ['interpolate',['linear'],['zoom'],...stops]
const get = field => ['get',field]
const kind = get('kind')
const oneOf = (...values) => ['in',kind,['literal',values]]
const polygon = ['==',['geometry-type'],'Polygon']
const localName = ['coalesce',get('name:ro'),get('name'),get('name:en'),'']
const land='#262635', sea='#1b3450'

export function coastLayers(map,style,source) {
  const add=(id,type,layer,paint,other={})=>{
    const data=layer?{source,'source-layer':layer}:{}
    map.addLayer({id:'street-'+id,type,...data,paint,...other},'floor')
  }
  const fill=(id,layer,color,filter=polygon,opacity=1)=>{
    add(id,'fill',layer,{'fill-color':color,'fill-opacity':opacity},{filter})
  }
  const stroke=(id,layer,color,width,filter,options={},minzoom=0)=>{
    add(id,'line',layer,{'line-color':color,'line-width':width,...options},
      {filter,minzoom,layout:{'line-cap':'round','line-join':'round'}})
  }
  add('sky','background',null,{'background-color':sea})
  fill('land','earth',land)
  const terrain=['match',kind,
    ['forest','wood','nature_reserve','national_park'],'#243943',
    ['grass','grassland','scrub','meadow','park','garden','orchard','pitch','recreation_ground'],'#2f4149',
    ['beach','sand'],'#c5a77c',
    ['farmyard','farmland'],'#2b2c3c',
    ['residential','urban_area','neighbourhood'],'#323243',
    ['commercial','industrial','aerodrome','railway'],'#414351',
    ['school','college','hospital','university','hotel'],'#484958',
    ['pedestrian','footway','pier'],'#575969',
    'rgba(0,0,0,0)']
  fill('cover','landcover',terrain)
  fill('landuse','landuse',terrain)
  fill('water','water',sea)
  // Soft bands along shorelines, drawn from the water boundary.
  stroke('shallows','water','#499c9e',zoom(7,2,12,13,16,32),polygon,
    {'line-opacity':.36,'line-blur':zoom(7,2,12,12,16,29)})
  stroke('shore','water','#7cbeb9',zoom(8,.35,13,1.3,17,2.4),polygon,{'line-opacity':.8})
  stroke('streams','water','#3f9fbd',zoom(10,.6,15,2,18,6),['==',['geometry-type'],'LineString'])
  const major=oneOf('highway','major_road')
  const minor=oneOf('minor_road','pier','aeroway')
  const majorWidth=zoom(6,.65,10,1.7,13,3.8,16,9,19,32)
  const minorWidth=zoom(10,.35,13,1.5,16,5.5,19,20)
  stroke('paths','roads','#9bb9b5',zoom(12,.6,16,1.6,19,4),oneOf('path'),{'line-dasharray':[2,2],'line-opacity':.75},12)
  stroke('local-border','roads','#181726',zoom(10,.8,13,2.8,16,7.5,19,23),minor)
  stroke('local','roads','#838396',minorWidth,minor)
  stroke('artery-border','roads','#1d1b29',zoom(6,1.5,10,3.2,13,6,16,12,19,36),major)
  stroke('artery','roads','#d7ae77',majorWidth,major)
  stroke('rail-base','roads','#161522',zoom(9,1,14,3.5,18,9),oneOf('rail'))
  stroke('rail','roads','#a5aea5',zoom(9,.65,14,1.7,18,4),oneOf('rail'),{'line-dasharray':[3,3]})
  fill('blocks','buildings','#64677b',polygon,zoom(12,0,14,.72,16,.95))
  add('city3d','fill-extrusion','buildings',{
    'fill-extrusion-color':'#828297',
    'fill-extrusion-height':['max',0,['to-number',get('height'),0]],
    'fill-extrusion-base':['max',0,['to-number',get('min_height'),0]],
    'fill-extrusion-opacity':zoom(14,0,16,.84)
  },{minzoom:14,filter:polygon,layout:{visibility:map.getPitch()>0?'visible':'none'}})

  if(!style.glyphs)return
  map.setGlyphs(style.glyphs)
  const fonts=style.layers.map(l=>l.layout?.['text-font']).filter(f=>Array.isArray(f)&&f.length&&f.every(x=>typeof x==='string'))
  const upright=fonts.filter(f=>!/italic|oblique/i.test(f[0]))
  const regular=upright.find(f=>/regular|book/i.test(f[0]))||upright[0]||fonts[0]
  const bold=upright.find(f=>/bold|medium/i.test(f[0]))||regular
  if(!regular)return
  function label(id,layer,filter,minzoom,size,color,layout={},maxzoom=24){
    add(id,'symbol',layer,{
      'text-color':color,'text-halo-color':'#192738','text-halo-width':1.6,'text-halo-blur':.6
    },{filter,minzoom,maxzoom,layout:{
      'text-field':localName,'text-font':regular,'text-size':size,
      'text-padding':5,'text-letter-spacing':.015,'text-max-width':12,
      visibility:map.festivalLabels===false?'none':'visible',...layout
    }})
  }
  label('road-text','roads',['all',minor,['has','name']],13,zoom(13,10,16,12,19,15),'#cad7ea',
    {'symbol-placement':'line','symbol-spacing':320,'text-max-angle':28})
  label('beaches','pois',['all',['has','name'],oneOf('beach')],13.8,12,'#a4e0e5',
    {'text-variable-anchor':['right','left'],'text-radial-offset':.6})
  label('poi','pois',['all',['has','name'],oneOf('hospital','station','airport','park','marina','aerodrome','bus_station','ferry_terminal','attraction')],12.2,12,'#8de1df',
    {'text-variable-anchor':['top','bottom','right','left'],'text-radial-offset':.5})
  label('highway-text','roads',major,8.5,zoom(9,10,14,12,18,15),'#ffdfb4',
    {'text-field':['coalesce',get('ref'),get('name'),''],'text-font':bold,'symbol-placement':'line','symbol-spacing':360})
  label('water-text','water',['all',['has','name'],['==',['geometry-type'],'Point']],9,13,'#83deec',
    {'text-letter-spacing':.1})
  label('districts','places',oneOf('neighbourhood','macrohood'),12.5,12,'#c7cde4',{'text-letter-spacing':.08},17)
  label('towns','places',oneOf('locality'),5,zoom(6,11,10,14,13,17,16,20),'#f4f6ff',
    {'text-font':bold,'text-letter-spacing':.025,'symbol-sort-key':['to-number',get('min_zoom'),12]},17)
  // One geographic label for the local coastline, kept separate from imported festival data.
  map.addSource('street-sea',{type:'geojson',data:{
    type:'Feature',properties:{},geometry:{type:'Point',coordinates:[28.674,43.971]}
  }})
  map.addLayer({id:'street-black-sea',type:'symbol',source:'street-sea',minzoom:11,maxzoom:14.5,
    layout:{'text-field':'MAREA NEAGRĂ','text-font':regular,'text-size':12,'text-letter-spacing':.17,'text-max-width':8,
      visibility:map.festivalLabels===false?'none':'visible'},
    paint:{'text-color':'#7bc6dc','text-opacity':.9}},'floor')
}
