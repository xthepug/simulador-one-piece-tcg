import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readList, toDeck, writeList } from './decklist.ts'
import { Game, deckErrors, unsupported } from './engine.ts'
import { allDecks, db } from './load.ts'
import { viewFor } from './view.ts'

test('lee los formatos habituales de lista', () => {
  const same = (t: string) => assert.deepEqual(readList(t, db), { leaders: ['OP01-001'], count: { 'OP01-016': 4, 'OP09-056': 2 }, unknown: [] }, t)
  same('1xOP01-001\n4xOP01-016\n2xOP09-056\n')
  same('Leader (1)\r\n1 Roronoa Zoro OP01-001\r\n\r\nCharacter (6)\r\n4 Nami OP01-016\r\n2 Mr.3(Galdino) OP09-056')
  same('1 Roronoa Zoro (OP01-001)\n4x Nami (OP01-016)\n2 Mr.3 [OP09-056]')
  same('OP01-001 x1\nOP01-016 x4\nOP09-056 x2')
  same('op01-001 1\nop01-016 4\nop09-056 2')
  same('["Exported from una web","OP01-001","OP01-016","OP01-016","OP01-016","OP01-016","OP09-056","OP09-056"]')
  same('OP01-001\nOP01-016\nOP01-016\nOP01-016\nOP01-016\nMr.3 OP09-056\nMr.3 OP09-056')
})
test('el arte alternativo se conserva, no cambia las reglas y llega a la partida', () => {
  const l = readList('1xOP01-001_p1\n2xOP01-016\n4x Nami (op01-016_P1)', db)
  assert.deepEqual(l, { leaders: ['OP01-001_p1'], count: { 'OP01-016': 2, 'OP01-016_p1': 4 }, unknown: [] })
  assert.deepEqual(readList(writeList(l.leaders[0], l.count, db), db), l)
  assert.match(deckErrors(toDeck(l.leaders[0], l.count), db).join('|'), /OP01-016: más de 4/)
  const { deck } = allDecks[0], alt = { leader: `${deck.leader}_p1`, main: [`${deck.main[0]}_p2`, ...deck.main.slice(1)] }, g = Game.create(db, [alt, deck], 1)
  assert.deepEqual(deckErrors(alt, db), [])
  assert.deepEqual(g.clone().s.cards.filter((c) => c.art).map((c) => [c.id, c.art]), [[deck.leader, alt.leader], [deck.main[0], alt.main[0]]])
  assert.ok(viewFor(g, 1).cards.filter((c) => c.id === '?').every((c) => !c.art)) // el rival no lo ve si la carta esta oculta
})
test('avisa de lo que no reconoce y de varios lideres', () => {
  assert.deepEqual(readList('4xOP99-001\n4 Carta Inventada\nhola', db).unknown, ['OP99-001', '4 Carta Inventada'])
  assert.deepEqual(readList('1xOP01-001\n1xOP01-002', db).leaders, ['OP01-001', 'OP01-002'])
  assert.deepEqual(readList('', db), { leaders: [], count: {}, unknown: [] })
})
test('exportar e importar cualquier mazo devuelve el mismo mazo', () => {
  for (const { name, deck } of allDecks) {
    const count: Record<string, number> = {}; for (const id of deck.main) count[id] = (count[id] ?? 0) + 1
    const back = readList(writeList(deck.leader, count, db), db)
    assert.deepEqual([back.leaders, back.unknown], [[deck.leader], []], name); assert.deepEqual(back.count, count, name)
    assert.deepEqual(deckErrors(toDeck(back.leaders[0], back.count), db), [], name)
  }
})
test('reglas de construccion', () => {
  const errs = (leader: string, count: Record<string, number>) => deckErrors(toDeck(leader, count), db).join('|')
  assert.match(errs('', {}), /Falta el líder/)
  assert.match(errs('ST01-001', { 'ST01-003': 5 }), /ST01-003: más de 4 copias/); assert.match(errs('ST01-001', { 'ST01-003': 4 }), /4 cartas en vez de 50/)
  assert.doesNotMatch(errs('ST01-001', { 'OP16-042': 50 }), /copias/); assert.match(errs('ST01-001', { 'ST02-006': 1 }), /color distinto/)
  const five = Object.values(db).find((c) => c.colors[0] === 'Red' && c.type === 'Character' && c.cost === 5)!.id
  assert.match(errs('OP12-001', { [five]: 1 }), /no admite cartas de coste 5/); assert.doesNotMatch(errs('ST01-001', { [five]: 1 }), /no admite/)
  assert.match(errs('ST37-001', { 'ST01-004': 1 }), /solo admite cartas Alabasta/)
})
test('una regla de partida desconocida se rechaza', () => assert.ok(unsupported({ ...db['OP15-058'], text: 'Under the rules of this game, you start with 9 Life cards.' }).includes('regla especial de la carta')))
test('se pueden jugar todas las cartas', () => assert.deepEqual(Object.values(db).filter((c) => unsupported(c).length).map((c) => c.id), []))
