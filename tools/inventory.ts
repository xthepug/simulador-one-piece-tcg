// Que mecanicas usan los mazos y cuales no entiende el motor. Uso: node tools/inventory.ts [keys|cards]
import { readFileSync, readdirSync } from 'node:fs'
import { unsupported } from '../engine/engine.ts'
import { db } from '../engine/load.ts'

const root = new URL('../data/decks/', import.meta.url)
const decks = ['precons', 'propios'].flatMap((d) => readdirSync(new URL(`${d}/`, root)).map((f) => ({ name: f.replace('.deck', ''), ids: readFileSync(new URL(`${d}/${f}`, root), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('x')[1]) })))
const ids = [...new Set(decks.flatMap((d) => d.ids))].sort()
const mode = process.argv[2]
const bad = ids.filter((id) => unsupported(db[id]).length)
console.log(`${ids.length} cartas en ${decks.length} mazos; sin soporte ${bad.length}; formato antiguo ${ids.filter((i) => db[i].effects?.cardActions).length}; mazos jugables ${decks.filter((d) => d.ids.every((i) => !unsupported(db[i]).length)).length}`)

if (mode === 'keys') {
  const seen: Record<string, { n: number; values: Set<string>; ex: string[] }> = {}
  const walk = (id: string, o: unknown, path: string) => {
    if (Array.isArray(o)) { o.forEach((x) => walk(id, x, path)); return }
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
      const kind = ['proc', 'details', 'target', 'targetOverrides', 'effect', 'actionTrigger', 'actionEffect'].includes(k) ? k : ''
      if (kind || ['actionV3s', 'cardActions', 'steps', 'refs', 'data', 'action'].includes(k) || /^-?\d+$/.test(k)) { walk(id, v, kind || path); continue }
      const e = (seen[`${path}.${k}`] ??= { n: 0, values: new Set(), ex: [] })
      e.n++; if (e.ex.length < 3 && !e.ex.includes(id)) e.ex.push(id)
      if (e.values.size < 6 && v !== true) e.values.add(JSON.stringify(v))
    }
  }
  for (const id of ids) walk(id, db[id].effects, '')
  for (const [k, e] of Object.entries(seen).sort()) if (!k.endsWith('.Description')) console.log(`${k} ${e.n} ${[...e.values].join(' ').slice(0, 90)} [${e.ex.join(',')}]`)
}
