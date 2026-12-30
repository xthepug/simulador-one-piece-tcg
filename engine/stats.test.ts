import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomGame } from './simulate.ts'
import { Game } from './engine.ts'
import { allDecks, db } from './load.ts'
import { type Match, abandoned, cardUse, group, mean, merge, rate, rowsOf, streaks, summarize, trend } from './stats.ts'

const play = (seed: number, id = String(seed)): Match => summarize(randomGame(seed, false).g, { id, at: seed, ms: 60_000, mode: 'yo', names: ['Ana', 'Luis'], decks: ['A', 'B'], lists: [['OP01-016', 'OP01-016_p1'], undefined] })

test('el resumen de una partida cuadra con lo que paso', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { g } = randomGame(seed, false), m = play(seed), [a, b] = m.sides, n = (e: string) => g.s.log.filter((l) => l.e === e).length
    assert.equal(m.winner, g.s.winner); assert.equal(m.turns, g.s.turn)
    assert.equal(a.attacks + b.attacks, n('Attack')); const foreign = (e: string) => g.s.log.filter((l) => l.e === e && !l.b).length; assert.equal(a.damage + b.damage, foreign('LeaderHit')); assert.equal(a.kos + b.kos, foreign('Destroyed')); assert.equal(a.turns + b.turns, n('StartTurn'))
    for (const x of m.sides) { assert.ok(x.leaderAttacks <= x.attacks && x.hits <= x.attacks); assert.equal(Object.values(x.cards).reduce((p, q) => p + q, 0), x.deploys + x.events + x.counters) }
    if (m.hit !== undefined) assert.ok(m.sides[m.hit].damage > 0)
  }
})
test('los K.O. propios no se apuntan al rival y las abandonadas se reconocen', () => {
  const { g } = randomGame(1, false), o = { id: 'a', at: 1, mode: 'yo' as const, names: ['A', 'B'], decks: ['', ''], lists: [] }, before = summarize(g, o).sides[0].kos
  g.s.log.push({ turn: 9, e: 'Destroyed', p: 1, src: 'OP01-016', b: 1 }); assert.equal(summarize(g, o).sides[0].kos, before)
  g.s.log.push({ turn: 9, e: 'Destroyed', p: 1, src: 'OP01-016' }); assert.equal(summarize(g, o).sides[0].kos, before + 1)
  const left = rowsOf([summarize(Game.create(db, [allDecks[0].deck, allDecks[1].deck], 1, 0).concede(0), o)])
  assert.deepEqual(left.map((r) => [abandoned(r), r.won]), [[true, false], [true, true]]); assert.ok(!rowsOf([play(1)]).some(abandoned))
})
test('las partidas repetidas se juntan sin perder datos', () => {
  const m = play(1, 'x'), again: Match = { ...m, at: 99, ms: undefined, winner: (1 - m.winner) as 0 | 1, sides: [{ ...m.sides[0], deck: '', main: undefined }, m.sides[1]] }, [r, ...more] = merge([m, again])
  assert.equal(more.length, 0); assert.deepEqual([r.winner, r.at, r.ms, r.sides[0].deck], [again.winner, m.at, m.ms, 'A']); assert.deepEqual(r.sides[0].main, { 'OP01-016': 2 })
})
test('victorias, rachas, medias y cartas', () => {
  const won = [true, true, false, true, false, false, false], base = rowsOf([play(3)])[0], rows = won.map((w, i) => ({ ...base, won: w, me: { ...base.me, attacks: i, hits: 1, cards: { 'OP01-016': 2 } } }))
  assert.deepEqual(rate(rows), { n: 7, wins: 3 }); assert.deepEqual(streaks(rows), { now: -3, best: 2, worst: 3 })
  assert.equal(mean(rows, { label: '', num: (r) => r.me.attacks }), 3); assert.equal(mean(rows, { label: '', num: (r) => r.me.hits, den: (r) => r.me.attacks }), 7 / 21); assert.equal(mean([], { label: '', num: () => 1 }), undefined)
  assert.deepEqual(cardUse(rows), [{ id: 'OP01-016', uses: 14, n: 7, wins: 3 }]); assert.deepEqual(trend(rows, 2), [1, 1, .5, .5, .5, 0, 0])
  assert.deepEqual(group(rowsOf([play(1), play(2)]), (r) => r.me.name).map(([k, l]) => [k, l.length]), [['Ana', 2], ['Luis', 2]])
})
