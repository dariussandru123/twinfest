import {readFile} from 'node:fs/promises'
import {parseEnv} from 'node:util'

// Local secrets live in .env and .env.openrouter (both git-ignored). They are read on every request,
// so a key added while the server runs applies immediately. Empty values never override.
const filled=values=>Object.fromEntries(Object.entries(values).filter(([,v])=>typeof v==='string'&&v.trim()))
export const readLocal=name=>readFile(new URL('./'+name,import.meta.url),'utf8').catch(()=>'')
// Priority: .env.openrouter, then .env, then the process environment.
export async function localEnv(system=process.env){
  const [base,openrouter]=await Promise.all([readLocal('.env'),readLocal('.env.openrouter')])
  return {...filled(system),...filled(parseEnv(base)),...filled(parseEnv(openrouter))}
}
