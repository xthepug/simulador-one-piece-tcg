import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botAction } from './bot.ts'
import { Game, other } from './engine.ts'
import { db } from './load.ts'
import { checkState, pairing } from './simulate.ts'

const seeded = (r: number) => () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) / 2 ** 24 }

test('el bot acaba sus partidas, no mira cartas ocultas y no toca la partida al pensar', () => {
  for (const seed of [5, 11, 23]) {
    const [a, b] = pairing(seed), g = Game.create(db, [a.deck, b.deck], seed, 0)
    for (let k = 0; g.s.winner === null; k++) {
      assert.ok(k < 3000, 'partida sin fin')
      const before = JSON.stringify(g.s), me = g.s.prompt.player, x = botAction(g, seeded(k), 0)
      assert.equal(JSON.stringify(g.s), before)
      // Misma mesa con otra mano rival y otro orden de mazos y vidas: tiene que decidir lo mismo.
      if (k % 5 === 0) {
        const t = g.clone(), foe = t.s.players[other(me)], own = t.s.players[me]
        const busy: string[] = JSON.stringify([g.s.stack, g.s.delayed, g.s.prompt, g.s.look]).match(/\d+/g) ?? []
        const free = (us: number[]) => us.filter((u) => !busy.includes(`${u}`) && !t.inst(u).faceUp)
        for (const u of free([...foe.hand, ...foe.deck, ...foe.life])) t.inst(u).id = 'OP01-016'
        const mine = free([...own.deck, ...own.life]), ids = mine.map((u) => t.inst(u).id).reverse(); mine.forEach((u, i) => { t.inst(u).id = ids[i] })
        assert.deepEqual(botAction(t, seeded(k), 0), x, `semilla ${seed}, decision ${k}: ${g.s.prompt.kind}`)
      }
      g.apply(x); checkState(g)
    }
  }
})
