import {Stage as Music2,Gate as DoorOpen,Drinks as GlassWater,Parking as ParkingSquare,Structure as Building2,Camp as Tent,Medical as HeartPulse,Grove as TreePine,Bus,Services as Wallet,Facilities as Users,Arena as Theater} from './signs'
import React from 'react'
import {Store,TrainFront,Footprints,Grid} from 'lucide-react'
export const groups=[
 ['Scene',Music2,'#ffa0d1','stage'],
 ['Arene',Theater,'#d0b5ff','venue'],
 ['Porți de acces',DoorOpen,'#6de0c0','exit'],
 ['Baruri și restaurante',GlassWater,'#ef945e','bar','food'],
 ['Puncte medicale',HeartPulse,'#ff786c','medical'],
 ['Toalete',Users,'#81c6da','toilet'],
 ['Servicii',Wallet,'#f2dabe','service'],
 ['Camping',Tent,'#adcd80','camping'],
 ['Parcări și transport',ParkingSquare,'#8db9df','parking','bus_stop','railway'],
 ['Construcții',Building2,'#c4ccc6','obstacle'],
 ['Aleile și zonele libere',TreePine,'#91c5a5','walkable','walkable_slow','zone','path']
]
export const group=k=>groups.find(g=>g.slice(3).includes(k))||groups.at(-1)
export function Icon({k,size=16}){const I=({walkable:Footprints,food:Store,bus_stop:Bus,railway:TrainFront,zone:Grid})[k]||group(k)[1];return <I size={size}/>}
export const color=k=>group(k)[2]
export const paint=k=>({walkable:'#87879a',walkable_slow:'#305a55',zone:'#508675',railway:'#9caaa8',camping:'#457348',parking:'#395d72',bus_stop:'#365d75',venue:'#8b76c9',stage:'#ff88c8',obstacle:'#d3cddd'})[k]||color(k)
