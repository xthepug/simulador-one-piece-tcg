// Crea data/perfil-inicial.json: como atacas, segun tus partidas importadas de OPTCGSim. Uso: node tools/profile.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { EMPTY, type Seen, observe } from '../engine/adaptive.ts'
import { db } from '../engine/load.ts'
import type { LogEntry, PlayerId } from '../engine/types.ts'

/** Casi todas son con un mismo mazo: cuentan como 10 ataques en total, para que pronto pese mas lo que juegues aqui. */
const WEIGHT = 10
const dir = new URL('../data/logs/', import.meta.url)
// En los registros tu eres el 1; en el motor, el 0.
const log = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => readFileSync(new URL(f, dir), 'utf8').trim().split('\n').map((l): LogEntry => { const x = JSON.parse(l); return { ...x, turn: 0, p: (x.p - 1) as PlayerId } }))
const all = observe(db, log, 0), k = Math.min(1, WEIGHT / all.attacks), seen: Seen = { attacks: all.attacks * k, chars: all.chars * k }
writeFileSync(new URL('../data/perfil-inicial.json', import.meta.url), `${JSON.stringify({ ...EMPTY, seen }, null, 1)}\n`)
console.log('Ataques vistos:', all, 'guardado:', seen)
