import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMPTY, MAX_LEVEL, type Profile, adaptiveAction, learn, levelNow, noiseAt, observe, planFor, rush } from './adaptive.ts'
import { botAction } from './bot.ts'
import { Game, other } from './engine.ts'
import { db } from './load.ts'
import { checkState, pairing } from './simulate.ts'
import type { LogEntry } from './types.ts'

const ready = () => { const g = Game.create(db, [pairing(3)[0].deck, pairing(3)[1].deck], 3, 0); while (g.s.prompt.kind === 'mulligan') g.apply({ type: 'mulligan', redraw: false }); return g }
const seeded = (r: number) => () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) / 2 ** 24 }
const attack = (tgt = 'ST01-001', p: 0 | 1 = 0): LogEntry => ({ turn: 1, e: 'Attack', p, tgt })
const CHAR = 'ST01-003'

test('cuenta solo los ataques del rival', () => {
  assert.deepEqual(observe(db, [attack(), attack(CHAR), attack(CHAR, 1), { turn: 1, e: 'Deploy', p: 0, src: CHAR }], 0), { attacks: 2, chars: 1 })
})

test('se defiende mas contra quien va siempre a por el lider, poco a poco', () => {
  assert.deepEqual(planFor(EMPTY.seen), { life: 1, exposed: 0.12 }, 'sin haberlo visto juega como el sencillo')
  assert.equal(rush({ attacks: 10, chars: 4 }), 0)
  const few = planFor({ attacks: 2, chars: 0 }), many = planFor({ attacks: 20, chars: 0 })
  assert.ok(few.life > 1 && many.life > few.life && many.life <= 1.8 && many.exposed < few.exposed && many.exposed >= 0)
})

test('mejora en la partida, afloja si va ganando y nunca pasa del techo', () => {
  const g = ready(), start = levelNow(g, 1, EMPTY)
  for (let i = 0; i < 6; i++) g.s.log.push(attack())
  const later = levelNow(g, 1, EMPTY)
  assert.ok(later > start)
  assert.equal(levelNow(g, 1, { ...EMPTY, frozen: true }), start, 'congelado no aprende')
  for (let i = 0; i < 500; i++) g.s.log.push(attack())
  for (const level of [0, 0.6, 1]) assert.ok(levelNow(g, 1, { ...EMPTY, level }) <= MAX_LEVEL)
  assert.ok(noiseAt(MAX_LEVEL) >= 0.5)
  const full = levelNow(g, 1, EMPTY)
  g.s.players[0].life.splice(0, 4)
  assert.ok(levelNow(g, 1, EMPTY) < full)
})

test('el perfil sube si pierde, baja si gana y no se dispara', () => {
  const g = ready()
  assert.equal(learn(EMPTY, g, 1), EMPTY, 'sin acabar no se guarda')
  for (let i = 0; i < 100; i++) g.s.log.push(attack())
  g.s.winner = 0
  let p: Profile = learn(EMPTY, g, 1)
  assert.ok(p.level > EMPTY.level && p.wins === 1 && p.seen.attacks <= 10)
  for (let i = 0; i < 50; i++) p = learn(p, g, 1)
  assert.ok(p.level <= 0.6 && p.seen.attacks <= 51)
  g.s.winner = 1
  assert.ok(learn(p, g, 1).level < p.level)
  assert.equal(learn({ ...p, frozen: true }, g, 1).games, p.games)
})

test('acaba sus partidas sin mirar cartas ocultas ni tocar la partida', () => {
  for (const seed of [7, 19]) {
    const [a, b] = pairing(seed), g = Game.create(db, [a.deck, b.deck], seed, 0)
    for (let k = 0; g.s.winner === null; k++) {
      assert.ok(k < 3000, 'partida sin fin')
      const me = g.s.prompt.player
      if (me === 0) { g.apply(botAction(g, seeded(k))); continue }
      const before = JSON.stringify(g.s), x = adaptiveAction(g, EMPTY, seeded(k))
      assert.equal(JSON.stringify(g.s), before)
      if (k % 5 === 0) {
        const t = g.clone(), foe = t.s.players[other(me)], own = t.s.players[me]
        const busy: string[] = JSON.stringify([g.s.stack, g.s.delayed, g.s.prompt, g.s.look]).match(/\d+/g) ?? []
        const free = (us: number[]) => us.filter((u) => !busy.includes(`${u}`) && !t.inst(u).faceUp)
        for (const u of free([...foe.hand, ...foe.deck, ...foe.life])) t.inst(u).id = 'OP01-016'
        const mine = free([...own.deck, ...own.life]), ids = mine.map((u) => t.inst(u).id).reverse(); mine.forEach((u, i) => { t.inst(u).id = ids[i] })
        assert.deepEqual(adaptiveAction(t, EMPTY, seeded(k)), x, `semilla ${seed}, decision ${k}: ${g.s.prompt.kind}`)
      }
      g.apply(x); checkState(g)
    }
  }
})
