export async function gisRequest(options={}){
  if(location.protocol==='file:')throw Error('Deschide aplicația prin Porneste-Festival-Twin.cmd pentru a folosi AI.')
  let res
  try{
    res=await fetch('/api/gis',{...options,cache:'no-store'})
  }catch(err){
    if(options.signal?.aborted)throw err
    throw Error('Serverul local de la '+location.origin+' nu răspunde. Verifică adresa din fereastra Festival Twin.')
  }
  const body=await res.json().catch(()=>null)
  // The local API also passes through HTTP errors from OpenRouter.
  if(!res.ok&&typeof body?.error==='string')throw Error(body.error)
  if(res.status===404||res.status===405||!body&&res.ok)
    throw Error('Ruta AI lipsește la '+location.origin+'. Deschide adresa afișată de Porneste-Festival-Twin.cmd.')
  if(!res.ok)throw Error('Serverul local a răspuns cu eroarea HTTP '+res.status+'.')
  return body
}
