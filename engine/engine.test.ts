import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game, autoAction, deckErrors, other, parseDeck, unsupported } from './engine.ts'
import { allDecks, db, precon } from './load.ts'
import { pairing, randomGame } from './simulate.ts'
import { KID, LUFFY, attack, board, can, choose, don, lead, put } from './testkit.ts'
import type { PlayerId } from './types.ts'

/** Trigger: Kid ataca al lider Luffy (o al reves) con esta carta como primera vida. */
function trigger(id: string, victim: PlayerId, prepare?: (g: Game) => void) {
  const g = board(other(victim)); const card = put(g, victim, id, 'life'); prepare?.(g)
  attack(g, lead(g, other(victim)), lead(g, victim)); if (g.s.prompt.kind === 'block') g.apply({ type: 'block', uid: null })
  g.apply({ type: 'pass' }); assert.equal(g.s.prompt.kind, 'trigger')
  return { g: g.apply({ type: 'trigger', use: true }), card }
}

// ---------- Reglas ----------

test('preparacion: vidas, manos y mano nueva', () => {
  const g = Game.create(db, [precon('ST01'), precon('ST02')], 3)
  const before = [...g.s.players[0].hand], top = g.s.players[1].deck[0]
  g.apply({ type: 'mulligan', redraw: true }).apply({ type: 'mulligan', redraw: false })
  assert.notDeepEqual(g.s.players[0].hand, before)
  assert.deepEqual(g.s.players.map((p) => [p.hand.length, p.life.length, p.deck.length]), [[5, 5, 40], [5, 5, 40]])
  assert.equal(g.s.players[1].life.at(-1), top) // la carta superior queda al fondo
})
test('primer turno: sin robar, 1 DON!! y sin ataques; el segundo jugador roba, recibe 2 y tampoco ataca', () => {
  const g = Game.create(db, [precon('ST01'), precon('ST02')], 3)
  g.apply({ type: 'mulligan', redraw: false }).apply({ type: 'mulligan', redraw: false })
  assert.equal(g.s.players[0].hand.length, 5); assert.equal(g.s.players[0].don.active, 1); assert.ok(!can(g, { type: 'attack' }))
  g.apply({ type: 'endTurn' })
  assert.equal(g.s.players[1].hand.length, 6); assert.equal(g.s.players[1].don.active, 2); assert.ok(!can(g, { type: 'attack' }))
  g.apply({ type: 'endTurn' }); assert.ok(can(g, { type: 'attack' }))
})
test('el DON!! suma 1000 solo en tu turno y vuelve al empezar el siguiente', () => {
  const g = board(); don(g, lead(g, LUFFY), 2)
  assert.equal(g.power(lead(g, LUFFY)), 7000)
  g.apply({ type: 'endTurn' }); assert.equal(g.power(lead(g, LUFFY)), 5000)
  g.apply({ type: 'endTurn' }); assert.equal(g.s.players[0].don.active, 10); assert.equal(g.inst(lead(g, LUFFY)).don, 0)
})
test('un personaje recien jugado no ataca; se ataca a personajes girados y el empate gana el atacante', () => {
  const g = board(); const h = put(g, LUFFY, 'ST01-008', 'hand'), foe = put(g, KID, 'ST02-002', 'field', true), up = put(g, KID, 'ST02-006')
  g.apply({ type: 'play', uid: h }); assert.equal(g.s.players[0].don.active, 7)
  assert.ok(!can(g, { type: 'attack', uid: h })); assert.ok(!can(g, { type: 'attack', target: up }))
  attack(g, lead(g, LUFFY), foe).apply({ type: 'pass' }); assert.equal(g.inst(foe).zone, 'trash')
})
test('counter: la carta suma en este combate y va al descarte', () => {
  const g = board(); const c = put(g, KID, 'ST02-008', 'hand')
  attack(g, lead(g, LUFFY), lead(g, KID)).apply({ type: 'counter', uid: c }); assert.equal(g.power(lead(g, KID)), 7000)
  g.apply({ type: 'pass' }); assert.equal(g.s.players[1].life.length, 5); assert.equal(g.power(lead(g, KID)), 5000); assert.equal(g.inst(c).zone, 'trash')
})
test('sexto personaje: hay que descartar uno', () => {
  const g = board(); const cs = [1, 2, 3, 4, 5].map(() => put(g, LUFFY, 'ST01-003')), h = put(g, LUFFY, 'ST01-009', 'hand')
  g.apply({ type: 'play', uid: h }).apply({ type: 'replace', uid: cs[2] })
  assert.equal(g.s.players[0].chars.length, 5); assert.equal(g.inst(cs[2]).zone, 'trash'); assert.equal(g.inst(h).zone, 'field')
})
test('la vida perdida va a la mano; sin vidas, el siguiente golpe gana', () => {
  const g = board(); const pl = g.s.players[1]; const v = put(g, KID, 'ST02-006', 'life')
  for (const u of pl.life.slice(1)) g.s.cards[u].zone = 'deck'; pl.deck.push(...pl.life.slice(1)); pl.life = [v]
  const a = put(g, LUFFY, 'ST01-010')
  attack(g, lead(g, LUFFY), lead(g, KID)).apply({ type: 'pass' }); assert.equal(g.inst(v).zone, 'hand'); assert.equal(g.s.winner, null)
  attack(g, a, lead(g, KID)).apply({ type: 'pass' }); assert.equal(g.s.winner, LUFFY); assert.deepEqual(g.legal(), [])
})
test('quedarse sin mazo pierde', () => {
  const g = board(); const pl = g.s.players[1]
  for (const u of pl.deck.slice(1)) { g.s.cards[u].zone = 'trash'; pl.trash.push(u) } pl.deck = pl.deck.slice(0, 1)
  g.apply({ type: 'endTurn' }); assert.equal(g.s.winner, LUFFY)
})
test('una carta que deja el campo devuelve su DON!! girado', () => {
  const g = board(); const c = put(g, LUFFY, 'ST01-003'); don(g, c, 2); const foe = put(g, KID, 'ST02-006', 'field', true)
  g.apply({ type: 'endTurn' }); g.inst(c).rested = true
  attack(g, foe, c).apply({ type: 'pass' }); assert.equal(g.inst(c).zone, 'trash'); assert.equal(g.s.players[0].don.rested, 2)
})
test('rechaza acciones ilegales', () => {
  const g = board(LUFFY, 1); const h = put(g, LUFFY, 'ST01-012', 'hand')
  assert.throws(() => g.apply({ type: 'play', uid: h }), /no permitida/)
})

// ---------- ST01 ----------

test('ST01-001 y ST01-007: entregan 1 DON!! girado, una vez por turno', () => {
  for (const id of ['ST01-001', 'ST01-007']) {
    const g = board(); const nami = put(g, LUFFY, 'ST01-007'); const uid = id === 'ST01-001' ? lead(g, LUFFY) : nami
    g.s.players[0].don = { deck: 0, active: 8, rested: 2 }
    g.apply({ type: 'activate', uid, idx: 0 }); choose(g, nami)
    assert.equal(g.inst(nami).don, 1); assert.equal(g.s.players[0].don.rested, 1); assert.ok(!can(g, { type: 'activate', uid }))
    g.apply({ type: 'endTurn' }).apply({ type: 'endTurn' }); assert.ok(can(g, { type: 'activate', uid }))
  }
})
test('ST01-002: con 2 DON!! solo bloquean los de menos de 5000', () => {
  const g = board(); const u = put(g, LUFFY, 'ST01-002'), small = put(g, KID, 'ST02-004'), big = put(g, KID, 'ST02-013')
  const t = g.clone(); don(g, u, 2); attack(g, u, lead(g, KID)); assert.ok(can(g, { type: 'block', uid: small })); assert.ok(!can(g, { type: 'block', uid: big }))
  don(t, u, 1); attack(t, u, lead(t, KID)); assert.ok(can(t, { type: 'block', uid: big }))
  g.inst(small).mods.push({ k: 'power', v: 4000, until: g.s.turn }); assert.ok(!can(g, { type: 'block', uid: small })) // 5000 justos: no puede
})
test('ST01-002 trigger: se juega', () => { const { g, card } = trigger('ST01-002', LUFFY); assert.equal(g.inst(card).zone, 'field') })
test('ST01-004: con 2 DON!! gana Rush', () => {
  const g = board(); const h = put(g, LUFFY, 'ST01-004', 'hand'); g.apply({ type: 'play', uid: h })
  don(g, h, 1); assert.ok(!can(g, { type: 'attack', uid: h })); don(g, h, 1); assert.ok(can(g, { type: 'attack', uid: h }))
})
test('ST01-005: al atacar con 1 DON!! da +1000 a otra carta durante el turno', () => {
  const g = board(); const j = put(g, LUFFY, 'ST01-005'); don(g, j); attack(g, j, lead(g, KID))
  assert.ok(!can(g, { type: 'choose', uids: [j] as never })); assert.deepEqual((g.s.prompt as { from: number[] }).from, [lead(g, LUFFY)])
  choose(g, lead(g, LUFFY)).apply({ type: 'pass' }); assert.equal(g.power(lead(g, LUFFY)), 6000)
  g.apply({ type: 'endTurn' }); assert.equal(g.power(lead(g, LUFFY)), 5000)
})
test('ST01-006: bloquea girandose y recibe el ataque', () => {
  const g = board(KID); const c = put(g, LUFFY, 'ST01-006'); attack(g, lead(g, KID), lead(g, LUFFY)).apply({ type: 'block', uid: c })
  assert.ok(g.inst(c).rested); g.apply({ type: 'pass' }); assert.equal(g.inst(c).zone, 'trash'); assert.equal(g.s.players[0].life.length, 5)
})
test('ST01-011: hasta 2 DON!! girados a la misma carta', () => {
  const g = board(); const h = put(g, LUFFY, 'ST01-011', 'hand'), n = put(g, LUFFY, 'ST01-003'); g.apply({ type: 'play', uid: h })
  choose(g, n); assert.deepEqual((g.s.prompt as { from: number[] }).from, [n]); choose(g, n)
  assert.equal(g.inst(n).don, 2); assert.equal(g.s.players[0].don.rested, 0); assert.equal(g.s.prompt.kind, 'main')
})
test('ST01-012: Rush, e imbloqueable con 2 DON!!', () => {
  const g = board(); const h = put(g, LUFFY, 'ST01-012', 'hand'); put(g, KID, 'ST02-004'); g.apply({ type: 'play', uid: h })
  const t = g.clone(); attack(t, h, lead(t, KID)); assert.equal(t.s.prompt.kind, 'block')
  don(g, h, 2); attack(g, h, lead(g, KID)); assert.equal(g.s.prompt.kind, 'counter')
})
test('ST01-013: +1000 con 1 DON!!, tambien en el turno rival', () => {
  const g = board(); const z = put(g, LUFFY, 'ST01-013'); assert.equal(g.power(z), 5000); don(g, z); assert.equal(g.power(z), 7000)
  g.apply({ type: 'endTurn' }); assert.equal(g.power(z), 6000)
})
test('ST01-014: counter +3000 y trigger +1000', () => {
  const g = board(KID); const e = put(g, LUFFY, 'ST01-014', 'hand'); attack(g, lead(g, KID), lead(g, LUFFY)).apply({ type: 'counter', uid: e })
  choose(g, lead(g, LUFFY)); assert.equal(g.power(lead(g, LUFFY)), 8000); assert.equal(g.s.players[0].don.active, 9); assert.equal(g.inst(e).zone, 'trash')
  g.apply({ type: 'pass' }); assert.equal(g.power(lead(g, LUFFY)), 5000)
  const t = trigger('ST01-014', LUFFY); choose(t.g, lead(t.g, LUFFY)); assert.equal(t.g.power(lead(t.g, LUFFY)), 6000); assert.equal(t.g.inst(t.card).zone, 'trash')
})
test('ST01-015: K.O. a 6000 o menos; trigger igual', () => {
  const g = board(); const e = put(g, LUFFY, 'ST01-015', 'hand'), ok = put(g, KID, 'ST02-006'), big = put(g, KID, 'ST02-013')
  g.apply({ type: 'play', uid: e }); assert.ok(!(g.s.prompt as { from: number[] }).from.includes(big)); choose(g, ok)
  assert.equal(g.inst(ok).zone, 'trash'); assert.equal(g.s.players[0].don.active, 6)
  let v = 0; const t = trigger('ST01-015', LUFFY, (x) => { v = put(x, KID, 'ST02-006') }); choose(t.g, v); assert.equal(t.g.inst(v).zone, 'trash')
})
test('ST01-016: impide bloquear al elegido; trigger K.O. solo a Blocker de coste 3 o menos', () => {
  const g = board(); const e = put(g, LUFFY, 'ST01-016', 'hand'), viv = put(g, LUFFY, 'ST01-009'); put(g, KID, 'ST02-004')
  g.apply({ type: 'play', uid: e }); assert.ok(!(g.s.prompt as { from: number[] }).from.includes(viv)); choose(g, lead(g, LUFFY))
  const t = g.clone(); attack(g, lead(g, LUFFY), lead(g, KID)); assert.equal(g.s.prompt.kind, 'counter')
  attack(t, viv, lead(t, KID)); assert.equal(t.s.prompt.kind, 'block')
  let b = 0; const r = trigger('ST01-016', LUFFY, (x) => { b = put(x, KID, 'ST02-004'); put(x, KID, 'ST02-013'); put(x, KID, 'ST02-012') })
  assert.deepEqual((r.g.s.prompt as { from: number[] }).from, [b])
})
test('ST01-017: se gira para dar +1000; un escenario nuevo sustituye al anterior', () => {
  const g = board(); const s = put(g, LUFFY, 'ST01-017'), h = put(g, LUFFY, 'ST01-017', 'hand'); g.apply({ type: 'activate', uid: s, idx: 0 }); choose(g, lead(g, LUFFY))
  assert.equal(g.power(lead(g, LUFFY)), 6000); assert.ok(!can(g, { type: 'activate', uid: s }))
  g.apply({ type: 'play', uid: h }); assert.equal(g.s.players[0].stage, h); assert.equal(g.inst(s).zone, 'trash')
})

// ---------- ST02 ----------

test('ST02-001: paga 3 DON!! y descarta 1 para enderezarse; se puede cancelar sin gastar el uso', () => {
  const g = board(KID); const k = lead(g, KID); assert.ok(!can(g, { type: 'activate', uid: k })) // sin mano
  const h = put(g, KID, 'ST02-012', 'hand'); g.inst(k).rested = true
  g.apply({ type: 'activate', uid: k, idx: 0 }); choose(g); assert.ok(can(g, { type: 'activate', uid: k })); assert.equal(g.s.players[1].don.active, 10)
  g.apply({ type: 'activate', uid: k, idx: 0 }); choose(g, h)
  assert.ok(!g.inst(k).rested); assert.equal(g.s.players[1].don.active, 7); assert.equal(g.inst(h).zone, 'trash'); put(g, KID, 'ST02-012', 'hand'); assert.ok(!can(g, { type: 'activate', uid: k }))
})
test('ST02-003: +2000 con 1 DON!! y 3 personajes', () => {
  const g = board(KID); const u = put(g, KID, 'ST02-003'); don(g, u); put(g, KID, 'ST02-012'); assert.equal(g.power(u), 4000)
  put(g, KID, 'ST02-012'); assert.equal(g.power(u), 6000)
})
test('ST02-004 bloquea', () => { const g = board(); const b = put(g, KID, 'ST02-004'); attack(g, lead(g, LUFFY), lead(g, KID)); assert.ok(can(g, { type: 'block', uid: b })) })
test('ST02-005: K.O. a girado de coste 3 o menos; el trigger lo juega y activa su [On Play]', () => {
  const g = board(KID); const h = put(g, KID, 'ST02-005', 'hand'), r = put(g, LUFFY, 'ST01-008', 'field', true); put(g, LUFFY, 'ST01-008'); put(g, LUFFY, 'ST01-010', 'field', true)
  g.apply({ type: 'play', uid: h }); assert.deepEqual((g.s.prompt as { from: number[] }).from, [r]); choose(g, r); assert.equal(g.inst(r).zone, 'trash')
  let v = 0; const t = trigger('ST02-005', KID, (x) => { v = put(x, LUFFY, 'ST01-008', 'field', true) }); choose(t.g, v)
  assert.equal(t.g.inst(v).zone, 'trash'); assert.equal(t.g.inst(t.card).zone, 'field')
})
test('ST02-007: mira 5, coge 1 Supernova y ordena el resto al fondo', () => {
  const g = board(KID); const b = put(g, KID, 'ST02-007'); const ids = ['ST02-009', 'ST02-002', 'ST02-006', 'ST02-011', 'ST02-012']
  const top = [...ids].reverse().map((id) => put(g, KID, id, 'deck')).reverse(); const n = g.s.players[1].deck.length
  g.apply({ type: 'activate', uid: b, idx: 0 }); assert.ok(g.inst(b).rested); assert.equal(g.s.players[1].don.active, 9)
  assert.deepEqual((g.s.prompt as { from: number[] }).from, [top[0]]); choose(g, top[0]); assert.equal(g.inst(top[0]).zone, 'hand')
  g.apply({ type: 'order', uid: top[3] }).apply({ type: 'orderAny' })
  assert.deepEqual(g.s.players[1].deck.slice(-4), [top[3], top[1], top[2], top[4]]); assert.equal(g.s.players[1].deck.length, n - 1); assert.equal(g.s.look.length, 0)
})
test('OP13-012: al elegir la carta, el resto va solo al fondo', () => {
  const g = board(); const v = put(g, LUFFY, 'OP13-012', 'hand'), top = ['ST37-012', 'ST37-012', 'ST37-012', 'ST37-012'].map((id) => put(g, LUFFY, id, 'deck')).reverse()
  g.apply({ type: 'play', uid: v }); assert.equal(g.s.players[0].don.rested, db['OP13-012'].cost); assert.equal(autoAction(g), undefined)
  choose(g, top[1]); g.apply(autoAction(g)!)
  assert.deepEqual(g.s.players[0].deck.slice(-3), [top[0], top[2], top[3]]); assert.equal(g.s.prompt.kind, 'main'); assert.equal(autoAction(g), undefined)
})
test('ST02-008: al atacar con 1 DON!! gira 1 DON!! rival', () => {
  const g = board(KID); const a = put(g, KID, 'ST02-008'); don(g, a); attack(g, a, lead(g, LUFFY)); assert.deepEqual([g.s.players[0].don.active, g.s.players[0].don.rested], [9, 1])
})
test('ST02-009: endereza un Supernova o Heart girado de coste 5 o menos', () => {
  const g = board(KID); const h = put(g, KID, 'ST02-009', 'hand'), bepo = put(g, KID, 'ST02-012', 'field', true); put(g, KID, 'ST02-013', 'field', true); put(g, KID, 'ST02-011', 'field', true)
  g.apply({ type: 'play', uid: h }); assert.deepEqual((g.s.prompt as { from: number[] }).from, [bepo]); choose(g, bepo); assert.ok(!g.inst(bepo).rested)
})
test('ST02-010: se endereza tras combatir con un personaje, una vez por turno', () => {
  const g = board(KID); const h = put(g, KID, 'ST02-010'); don(g, h); const v = [1, 2].map(() => put(g, LUFFY, 'ST01-003', 'field', true))
  attack(g, h, v[0]).apply({ type: 'pass' }); assert.ok(!g.inst(h).rested); attack(g, h, v[1]).apply({ type: 'pass' }); assert.ok(g.inst(h).rested)
  const t = board(KID); const k = put(t, KID, 'ST02-010'); don(t, k); attack(t, k, lead(t, LUFFY)).apply({ type: 'pass' }); assert.ok(t.inst(k).rested)
})
test('ST02-013: Blocker, y se endereza al final del turno con 1 DON!!', () => {
  const g = board(KID); const k = put(g, KID, 'ST02-013'); const t = g.clone(); don(g, k); attack(g, k, lead(g, LUFFY)).apply({ type: 'pass' })
  if (g.s.prompt.kind === 'trigger') g.apply({ type: 'trigger', use: false })
  g.apply({ type: 'endTurn' }); assert.ok(!g.inst(k).rested); attack(g, lead(g, LUFFY), lead(g, KID)); assert.ok(can(g, { type: 'block', uid: k }))
  t.inst(k).rested = true; t.apply({ type: 'endTurn' }); assert.ok(t.inst(k).rested)
})
test('ST02-014: girado y con 1 DON!!, +1000 a Supernovas y Navy en tu turno', () => {
  const g = board(KID); const d = put(g, KID, 'ST02-014'), koby = put(g, KID, 'ST02-006'), heat = put(g, KID, 'ST02-011'); don(g, d); assert.equal(g.power(koby), 6000)
  g.inst(d).rested = true; assert.deepEqual([koby, heat, lead(g, KID), d].map((u) => g.power(u)), [7000, 4000, 6000, 7000])
  g.apply({ type: 'endTurn' }); assert.equal(g.power(koby), 6000)
})
test('ST02-015 y ST02-016: counter y enderezan 1 DON!!; trigger de Scalpel endereza 2', () => {
  for (const [id, plus, left] of [['ST02-015', 2000, 10], ['ST02-016', 4000, 9]] as const) {
    const g = board(); const e = put(g, KID, id, 'hand'); attack(g, lead(g, LUFFY), lead(g, KID)).apply({ type: 'counter', uid: e }); choose(g, lead(g, KID))
    assert.equal(g.power(lead(g, KID)), 5000 + plus); assert.equal(g.s.players[1].don.active, left)
  }
  const t = trigger('ST02-015', KID, (x) => { x.s.players[1].don = { deck: 0, active: 7, rested: 3 } }); assert.equal(t.g.s.players[1].don.active, 9)
})
test('ST02-017: gira un personaje; el trigger juega un Supernova de coste 2 o menos', () => {
  const g = board(KID); const e = put(g, KID, 'ST02-017', 'hand'), v = put(g, LUFFY, 'ST01-010'); g.apply({ type: 'play', uid: e }); choose(g, v); assert.ok(g.inst(v).rested)
  let ok = 0; const t = trigger('ST02-017', KID, (x) => { ok = put(x, KID, 'ST02-008', 'hand'); put(x, KID, 'ST02-011', 'hand'); put(x, KID, 'ST02-009', 'hand') })
  assert.deepEqual((t.g.s.prompt as { from: number[] }).from, [ok]); choose(t.g, ok); assert.equal(t.g.inst(ok).zone, 'field')
})

// ---------- Mazos y partidas ----------

test('los 38 precons (con cada lider) y el mazo propio son validos; toda carta desconocida se rechaza', () => {
  assert.equal(allDecks.length, 43); for (const d of allDecks) assert.deepEqual(deckErrors(d.deck, db), [], d.name)
  assert.ok(unsupported({ ...db['ST01-003'], effects: { actionV3s: [{ proc: { OnPlay: true }, steps: [{ effect: { EfectoInventado: true } }] }] } }).length)
  assert.throws(() => parseDeck('4xNADA-1', db)); assert.match(deckErrors({ leader: 'ST01-001', main: Array(50).fill('ST02-002') }, db).join(), /más de 4.*color/s)
})
test('misma semilla y mismas acciones: misma partida', () => {
  const a = randomGame(42), b = Game.create(db, [pairing(42)[0].deck, pairing(42)[1].deck], 42, 1); for (const x of a.actions) b.apply(x)
  assert.deepEqual(b.s, a.g.s)
})
test('50 partidas al azar terminan sin corromper el estado', () => { for (let i = 1; i <= 50; i++) randomGame(i) })
