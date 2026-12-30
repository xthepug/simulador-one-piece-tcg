import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLAYED, type Role, advise, composition, inHand, isRole } from './advice.ts'
import { deckErrors } from './engine.ts'
import { allDecks, db } from './load.ts'
import { randomGame } from './simulate.ts'
import { rowsOf, summarize } from './stats.ts'

test('reconoce el papel de cada carta', () => {
  const yes: [Role, string[]][] = [['blocker', ['OP01-014', 'EB02-044', 'EB04-038']], ['gainBlocker', ['EB02-012', 'OP02-074', 'OP09-084']], ['rush', ['OP01-025']], ['cards', ['OP01-016', 'OP13-012']], ['removal', ['OP01-026', 'OP04-112', 'EB01-053', 'OP06-051', 'OP05-040']], ['weaken', ['OP09-073', 'OP15-015']], ['cEvent', ['OP01-026']], ['c1', ['OP01-016']], ['c0', ['OP01-025']], ['trigger', ['OP01-026']]]
  for (const [r, ids] of yes) for (const id of ids) assert.ok(isRole(r, db[id]), `${r} ${id}`)
  for (const id of ['OP01-120', 'OP06-055', 'EB05-010', 'OP06-048']) assert.ok(!isRole('blocker', db[id]) && !isRole('gainBlocker', db[id]), id)
  assert.ok(!isRole('blocker', db['EB02-012']) && !isRole('trigger', db['OP01-016']) && !isRole('removal', db['OP01-016']) && !isRole('removal', db['OP07-055']))
  for (const id of ['OP01-047', 'OP06-112', 'OP07-093']) assert.ok(!isRole('removal', db[id]), id)
  for (const id of ['OP01-067', 'EB02-005', 'OP04-002']) assert.ok(!isRole('weaken', db[id]), id)
})
test('la composicion cuadra y cuenta los artes como la misma carta', () => {
  for (const { deck } of allDecks) {
    const c = composition(deck, db), n = (r: Role) => c.roles.find((x) => x.role === r)!.n
    assert.equal(c.curve.reduce((a, b) => a + b, 0), 50); assert.equal(n('c0') + n('c1') + n('c2'), c.kinds.find(([k]) => k === 'Character')![1]); assert.equal(c.counterPower, n('c1') * 1000 + n('c2') * 2000)
  }
  assert.equal(composition({ leader: 'OP01-001', main: ['OP01-016', 'OP01-016_p1'] }, db).roles.find((x) => x.role === 'c1')!.n, 2)
  assert.ok(Math.abs(inHand(4, 50) - 0.3528) < 0.001); assert.equal(inHand(0, 50), 0); assert.equal(inHand(50, 50), 1); assert.equal(inHand(0, 0), 0)
})
test('solo sugiere cartas que se pueden meter, sin repetir, y quita cartas que llevas', () => {
  for (const { deck, name } of allDecks) {
    const { tips, fits, cuts } = advise(deck, db, []), picks = [...tips.flatMap((t) => t.picks ?? []), ...fits]
    assert.ok(fits.length > 0, name); assert.equal(new Set(picks.map((p) => p.id)).size, picks.length)
    for (const { id, have } of picks) { assert.ok(have < 4); assert.deepEqual(deckErrors({ leader: deck.leader, main: [id] }, db).filter((e) => e.startsWith(`${id}:`)), []) }
    for (const { id } of cuts) assert.ok(deck.main.includes(id) && !picks.some((p) => p.id === id))
  }
  assert.match(advise({ leader: 'OP01-001', main: [] }, db, []).tips[0].text, /faltan 50 cartas/); assert.match(advise({ leader: 'OP01-001', main: Array(49).fill('OP01-016') }, db, []).tips[0].text, /falta 1 carta /)
})
test('con partidas suficientes senala lo que no usas', () => {
  const [a, b] = allDecks, rows = Array.from({ length: PLAYED }, (_, i) => rowsOf([summarize(randomGame(i + 1, false, [a, b]).g, { id: `${i}`, at: i, mode: 'yo', names: ['A', 'B'], decks: ['a', 'b'], lists: [a.deck.main, undefined] })])[0])
  const id = a.deck.main[0], none = rows.map((r) => ({ ...r, me: { ...r.me, cards: Object.fromEntries(Object.entries(r.me.cards).filter(([k]) => k !== id)) } }))
  assert.match(advise(a.deck, db, none).cuts.find((c) => c.id === id)!.why, /0 de 8 partidas/)
  // Una carta recien metida no se manda quitar por las partidas de antes, ni sale a la vez en las dos listas.
  const add = advise(a.deck, db, rows).tips.find((t) => t.picks?.length)!.picks![0].id, r = advise({ leader: a.deck.leader, main: [...a.deck.main.slice(0, 48), add, add] }, db, rows), picks = [...r.tips.flatMap((t) => t.picks ?? []), ...r.fits]
  assert.ok(!r.cuts.some((c) => c.id === add)); assert.ok(!r.cuts.some((c) => picks.some((p) => p.id === c.id)))
  // Sin la lista guardada no se saca ninguna conclusion.
  assert.ok(!advise(a.deck, db, none.map((x) => ({ ...x, me: { ...x.me, main: undefined } }))).cuts.some((c) => /partidas|media/.test(c.why)))
})
