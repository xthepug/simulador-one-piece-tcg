// Mazos disponibles: los precons (fijos) y los tuyos (archivos en data/mazos).
import { readList, toDeck } from '../engine/decklist.ts'
import { deckErrors, expandDeck } from '../engine/engine.ts'
import { type CardDb, type Deck, baseId } from '../engine/types.ts'
import { phone } from './server.ts'
import { COLOR } from './texts.ts'

export interface Saved { name: string; text: string }
export interface Entry { key: string; name: string; title: string; own: boolean; deck: Deck; errors: string[] }

/** Quien entra desde otro PC no toca los mazos del anfitrion: guarda los suyos en su navegador. */
export const guest = () => !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)
const KEY = 'optcg-mazos'
const mine = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const keep = (d: Record<string, string>) => localStorage.setItem(KEY, JSON.stringify(d))

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api/decks/${path}`, init).catch(() => { throw new Error('No hay conexión con el simulador. ¿Sigue abierto?') })
  const data = await r.json().catch(() => ({})) as T & { error?: string }
  if (!r.ok) throw new Error(data.error ?? `Error ${r.status}`)
  return data
}
/** La aplicacion de Android empieza con los mazos propios que trae el proyecto. */
async function firstDecks() {
  if (!phone() || localStorage.getItem(KEY) !== null) return
  const files = Object.entries(import.meta.glob<string>('../data/mazos/*.deck', { query: '?raw', import: 'default' }))
  keep(Object.fromEntries(await Promise.all(files.map(async ([path, load]) => [path.split('/').at(-1)!.slice(0, -5), await load()]))))
}
export const loadDecks = async () => (await firstDecks(), guest() ? Object.entries(mine()).map(([name, text]): Saved => ({ name, text })) : api<Saved[]>(''))
export const simDecks = async () => (guest() ? [] : api<Saved[]>('optcgsim'))
export const saveDeck = async (name: string, text: string) => (guest() ? keep({ ...mine(), [name]: text }) : api(encodeURIComponent(name), { method: 'PUT', body: text }))
export const deleteDeck = async (name: string) => { if (!guest()) return api(encodeURIComponent(name), { method: 'DELETE' }); const { [name]: _, ...rest } = mine(); keep(rest) }

const FILES = import.meta.glob<string>('../data/decks/precons/*.deck', { query: '?raw', import: 'default', eager: true })
const title = (name: string, leader: string, db: CardDb) => { const l = db[baseId(leader)]; return l ? `${name} · ${l.name} (${l.colors.map((c) => COLOR[c]).join(' y ')})` : `${name} · sin líder` }

/** Primero los tuyos, luego los precons. */
export function entries(saved: Saved[], db: CardDb): Entry[] {
  const own = saved.map(({ name, text }): Entry => {
    const l = readList(text, db), deck = toDeck(l.leaders[0] ?? '', l.count)
    return { key: `mio:${name}`, name, title: title(name, deck.leader, db), own: true, deck, errors: [...l.unknown.map((u) => `No existe ${u}`), ...deckErrors(deck, db)] }
  })
  const precons = Object.entries(FILES).flatMap(([path, text]) => { const set = path.split('/').at(-1)!.slice(0, -5); return expandDeck(set, text, db).map(({ name, deck }): Entry => ({ key: `precon:${name}`, name, title: title(set, deck.leader, db), own: false, deck, errors: [] })) })
  return [...own, ...precons]
}
