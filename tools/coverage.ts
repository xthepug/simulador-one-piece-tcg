// Que efectos se ejecutan de verdad en partidas al azar y cuales nunca. Uso: node tools/coverage.ts 400 [semilla inicial] [parte de N, para sumar varios procesos]
import { Game } from '../engine/engine.ts'
import { allDecks, db } from '../engine/load.ts'
import { randomGame } from '../engine/simulate.ts'
import type { EffectTask } from '../engine/types.ts'

const seen = new Set<string>()
const proto = Game.prototype as unknown as { applyStep: (t: EffectTask, ...r: unknown[]) => void; takeDon: (t: EffectTask, ...r: unknown[]) => void }
for (const k of ['applyStep', 'takeDon'] as const) {
  const original = proto[k]
  proto[k] = function (this: Game, t: EffectTask, ...r: unknown[]) { seen.add(`${this.inst(t.src).id}#${t.idx}:${t.step}`); original.call(this, t, ...r) }
}
const n = Number(process.argv[2] ?? 400), from = Number(process.argv[3] ?? 1)
for (let i = from; i < from + n; i++) randomGame(i, false)

let total = 0
const never: string[] = []
for (const id of new Set(allDecks.flatMap((d) => [d.deck.leader, ...d.deck.main]))) db[id].effects?.actionV3s?.forEach((a, idx) => {
  if (a.proc?.Passive) return
  a.steps?.forEach((s, step) => {
    const e = Object.keys(s.effect ?? {})
    if (!e.length || s.effect!.Choices || s.effect!.DeclareCost || s.target?.[0].DonAreaCard && !s.effect!.DonMinus) return // no pasan por applyStep
    total++; if (!seen.has(`${id}#${idx}:${step}`)) never.push(`${id}#${idx}:${step}`)
  })
})
console.log(`NUNCA ${never.join(' ')}`)
console.log(`${total - never.length} de ${total} pasos ejecutados en ${n} partidas`)
