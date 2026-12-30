// El perfil que el bot adaptativo guarda de ti, en este navegador.
import initial from '../data/perfil-inicial.json'
import { EMPTY, type Profile } from '../engine/adaptive.ts'

const KEY = 'optcg-perfil'
/** La primera vez parte de tus partidas de OPTCGSim. */
export function loadProfile(): Profile {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Profile | null; if (p && typeof p.level === 'number' && typeof p.seen?.attacks === 'number') return { ...EMPTY, ...p } } catch { /* guardado a medias: se empieza de nuevo */ }
  return initial
}
export const saveProfile = (p: Profile) => localStorage.setItem(KEY, JSON.stringify(p))
