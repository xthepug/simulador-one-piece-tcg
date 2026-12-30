// Artes de cada carta: el normal y los alternativos, que estan en data/artes.
import arts from '../data/artes.json'
import { baseId } from '../engine/types.ts'

/** Codigos de todos sus artes, con el normal primero. */
export const artsOf = (id: string) => [id, ...((arts as Record<string, string[]>)[id] ?? []).map((a) => `${id}_${a}`)]
export const artName = (key: string) => { const n = artsOf(baseId(key)).indexOf(key); return n > 0 ? `Arte alternativo ${n}` : 'Arte normal' }
