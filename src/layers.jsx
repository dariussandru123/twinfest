import React from 'react'
import {Music2,DoorOpen,GlassWater,ParkingSquare,Building2,Tent,HeartPulse,TreePine,Store,Bus,TrainFront,Footprints,Wallet,Grid,Users,Theater} from 'lucide-react'
export const groups=[
 ['Scene',Music2,'#b68bff','stage'],
 ['Arene',Theater,'#8e9bff','venue'],
 ['Porți de acces',DoorOpen,'#54e5c1','exit'],
 ['Baruri și restaurante',GlassWater,'#ffb461','bar','food'],
 ['Puncte medicale',HeartPulse,'#ff7387','medical'],
 ['Toalete',Users,'#50ceee','toilet'],
 ['Servicii',Wallet,'#f189cd','service'],
 ['Camping',Tent,'#8edf91','camping'],
 ['Parcări și transport',ParkingSquare,'#75aeff','parking','bus_stop','railway'],
 ['Construcții',Building2,'#a8b7cc','obstacle'],
 ['Aleile și zonele libere',TreePine,'#73c8a9','walkable','walkable_slow','zone']
]
export const group=k=>groups.find(g=>g.slice(3).includes(k))||groups.at(-1)
export function Icon({k,size=16}){const I=({walkable:Footprints,food:Store,bus_stop:Bus,railway:TrainFront,zone:Grid})[k]||group(k)[1];return <I size={size}/>}
export const color=k=>group(k)[2]
export const paint=k=>({walkable:'#576079',walkable_slow:'#245449',zone:'#289a92',railway:'#91a3b8',camping:'#39744c',parking:'#364d77',bus_stop:'#415b85',venue:'#6863ac',stage:'#a168ff',obstacle:'#9aadc6'})[k]||color(k)
