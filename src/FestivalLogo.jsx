import React from 'react'

// The gap in each ring leaves room for the other to pass through.
const ring='M19.52 19.52A15.3 7.8 -45 1 0 12.1 24.82'
const mirror='rotate(180 21 14)'

export const festivalIcon='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -7 42 42" fill="none" stroke-width="3.6">
 <style>svg{stroke:#221922}@media(prefers-color-scheme:dark){svg{stroke:white}}</style>
 <path d="${ring}" stroke="#f564ac"/>
 <path d="${ring}" transform="${mirror}"/>
</svg>`)

export function FestivalLogo(){
 return <span className="festival-logo">
  <svg width="42" height="28" viewBox="0 0 42 28" fill="none" aria-hidden="true">
   <path d={ring} stroke="var(--logo-pink)"/>
   <path d={ring} transform={mirror} stroke="currentColor"/>
  </svg>
  <span>Festival<span>Twin</span></span>
 </span>
}
