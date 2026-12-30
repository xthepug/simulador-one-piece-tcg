import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game } from './engine.ts'
import { allDecks, db } from './load.ts'
import type { PlayerId } from './types.ts'
import { HIDDEN, viewFor } from './view.ts'

const cards = { ...db, [HIDDEN.id]: HIDDEN }

test('la vista de cada jugador no contiene nada oculto en ningun momento de la partida', () => {
  for (let n = 0; n < 24; n++) {
    const pick = (k: number) => allDecks[(n * 7 + k * 3) % allDecks.length].deck
    const g = Game.create(db, [pick(0), pick(1)], n)
    for (let k = 0; k < 600 && g.s.winner === null; k++) {
      for (const me of [0, 1] as PlayerId[]) {
        const v = viewFor(g, me), foe = v.players[1 - me], real = g.s.players[1 - me], mine = g.s.prompt.player === me, pr = g.s.prompt
        const allowed = new Set(mine ? [...g.s.look, ...('uid' in pr ? [pr.uid] : [])] : [])
        assert.equal(v.rng, 0)
        for (const c of v.cards) if (c.id !== HIDDEN.id) { const r = g.s.cards[c.uid]; assert.ok(allowed.has(c.uid) || !(r.zone === 'deck' || (r.zone === 'life' && !r.faceUp) || (r.zone === 'hand' && r.owner !== me)), `carta ${c.uid} en ${r.zone}`) }
        assert.deepEqual([foe.hand.length, foe.life.length, foe.deck.length], [real.hand.length, real.life.length, real.deck.length])
        assert.equal(new Set(v.players.flatMap((p) => [...p.hand, ...p.life, ...p.deck, ...p.trash, ...p.chars])).size, g.s.players.flatMap((p) => [...p.hand, ...p.life, ...p.deck, ...p.trash, ...p.chars]).length)
        // El navegador calcula el poder con esta vista: tiene que dar lo mismo que el servidor.
        const client = new Game(cards, v)
        for (const u of [...v.players[0].chars, ...v.players[1].chars, v.players[0].leader, v.players[1].leader]) assert.equal(client.power(u), g.power(u))
        if (mine && pr.kind === 'choose') for (const u of pr.from) assert.equal(v.cards[u].zone, g.s.cards[u].zone)
      }
      const all = g.legal(), free = all.filter((a) => a.type !== 'endTurn'); g.apply((free.length ? free : all)[(k * 7919 + n) % (free.length || all.length)])
    }
  }
})
