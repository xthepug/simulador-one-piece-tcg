// Leer y escribir listas de mazo en texto.
import { type CardDb, type Deck, baseId } from './types.ts'

export interface DeckList { leaders: string[]; count: Record<string, number>; unknown: string[] }

const ID = /(?<![A-WYZ0-9]|[A-Z]X)((?:OP|ST|EB|PRB)\d{2}|P)-(\d{3})(?!\d)(_[a-z]\d{1,2}(?!\d))?/gi

/**
 * Lee una lista pegada de OPTCGSim ("4xOP01-016") o de una web ("4 Nami OP01-016", "OP01-016 x4", ["OP01-016", ...]).
 * El arte alternativo ("OP01-016_p1") se conserva y cuenta aparte.
 * Lo que no se reconoce sale en "unknown": nunca se descarta en silencio.
 */
export function readList(text: string, db: CardDb): DeckList {
  const out: DeckList = { leaders: [], count: {}, unknown: [] }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(), ids = [...line.matchAll(ID)].map((m) => `${m[1].toUpperCase()}-${m[2]}${(m[3] ?? '').toLowerCase()}`)
    if (!ids.length) { if (/^\d{1,2}\s*[x×]?\s*[a-z]/i.test(line)) out.unknown.push(line); continue }
    // Sin el codigo solo queda la cantidad y, a veces, el nombre.
    const rest = line.replace(ID, ' ').replace(/^[\s"'*•-]+/, '')
    const q = /^(\d{1,2})(?!\d)\s*[x×]?(?=\W|$|\s)/i.exec(rest) ?? /[x×]\s*(\d{1,2})\W*$/i.exec(rest) ?? /\s(\d{1,2})\s*$/.exec(rest)
    const n = ids.length === 1 && q ? Number(q[1]) : 1
    for (const id of ids) {
      const c = db[baseId(id)]
      if (!c) out.unknown.push(id)
      else if (c.type === 'Leader') { if (!out.leaders.includes(id)) out.leaders.push(id) }
      else if (n) out.count[id] = (out.count[id] ?? 0) + n
    }
  }
  return out
}

export const toDeck = (leader: string, count: Record<string, number>): Deck => ({ leader, main: Object.entries(count).flatMap(([id, n]) => Array<string>(n).fill(id)) })

const ORDER = ['Character', 'Event', 'Stage']
/** Orden de lectura: personajes, eventos y escenarios, cada uno por coste. */
export const sortIds = (ids: string[], db: CardDb) => [...ids].sort((x, y) => { const a = db[baseId(x)], b = db[baseId(y)]; return ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || (a.cost ?? 0) - (b.cost ?? 0) || x.localeCompare(y) })

/** El formato de OPTCGSim: una linea por carta, con el lider primero. */
export const writeList = (leader: string, count: Record<string, number>, db: CardDb) => [...(leader ? [`1x${leader}`] : []), ...sortIds(Object.keys(count), db).map((id) => `${count[id]}x${id}`)].join('\n') + '\n'
