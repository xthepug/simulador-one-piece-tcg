import { readFileSync, readdirSync } from 'node:fs'
import { buildDb } from './cards.ts'
import { expandDeck, parseDeck } from './engine.ts'
import type { Card, CardDb } from './types.ts'

const root = new URL('..', import.meta.url)
export const db: CardDb = buildDb(JSON.parse(readFileSync(new URL('data/cards.json', root), 'utf8')) as Card[])
const read = (path: string) => readFileSync(new URL(`data/decks/${path}.deck`, root), 'utf8')
export const precon = (set: string, leader?: string) => parseDeck(read(`precons/${set}`), db, leader)
/** Los 38 precons y los mazos propios; los que traen varios lideres salen una vez por lider. */
export const allDecks = ['precons', 'propios'].flatMap((dir) => readdirSync(new URL(`data/decks/${dir}/`, root)).filter((f) => f.endsWith('.deck')).flatMap((f) => expandDeck(f.slice(0, -5), read(`${dir}/${f.slice(0, -5)}`), db)))
