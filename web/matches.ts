// Partidas acabadas: en un archivo de este PC o, si entras desde otro, en tu navegador.
import { type Match, merge } from '../engine/stats.ts'
import { guest } from './decks.ts'

const KEY = 'optcg-partidas'
/** Las que guarda un invitado: el navegador admite unos 5 MB en total. */
const MAX_GUEST = 1500
const mine = (): Match[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } }

export async function loadMatches(): Promise<Match[]> {
  if (guest()) return merge(mine())
  const r = await fetch('/api/matches').catch(() => null)
  if (!r?.ok) throw new Error('No se han podido leer las partidas guardadas.')
  return merge(await r.json() as Match[])
}
export async function saveMatch(m: Match) {
  if (guest()) return localStorage.setItem(KEY, JSON.stringify(merge([...mine(), m]).slice(-MAX_GUEST)))
  const r = await fetch('/api/matches', { method: 'POST', body: JSON.stringify(m), keepalive: true })
  if (!r.ok) throw new Error(`Error ${r.status}`)
}
