// Mecanicas que no salen en los precons, una situacion por mecanica, comprobadas contra el texto oficial.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game } from './engine.ts'
import { db, precon } from './load.ts'
import { Compiler } from './text.ts'
import { KID, LUFFY, activate, ask, attack, board, can, choose, don, end, giveBack, lead, option, pass, play, put, setLeader, setLife } from './testkit.ts'

const zone = (g: ReturnType<typeof board>, u: number) => g.inst(u).zone
const A = LUFFY, B = KID // A tiene el turno

test('OP05-119 devuelve 10 DON!!, manda el resto al fondo y da otro turno, solo uno', () => {
  const g = board(); const z = put(g, A, 'OP05-119', 'hand'), x = put(g, A, 'ST01-003'); play(g, z); giveBack(g, 'rested') // solo hay un sitio de donde sacarlos: salen los 10
  assert.equal(zone(g, x), 'deck'); assert.equal(zone(g, z), 'field'); end(g); assert.equal(g.s.active, A); assert.equal(g.donTotal(A), 2); end(g); assert.equal(g.s.active, B)
})
test('OP08-043: para atacar, el rival tiene que descartar 2; sin 2 cartas no ataca', () => {
  const g = board(); setLeader(g, A, 'OP02-001'); setLife(g, A, ['ST01-006', 'ST01-006']); const z = put(g, A, 'OP08-043', 'hand'), v = put(g, B, 'ST02-006'); play(g, z); end(g)
  const t = g.clone(); for (const u of [...t.s.players[B].hand]) { t.s.players[B].hand = []; t.inst(u).zone = 'trash' } assert.ok(!can(t, { type: 'attack', uid: v }))
  const a = put(g, B, 'ST02-006', 'hand'), b = put(g, B, 'ST02-006', 'hand'); attack(g, v, lead(g, A)); const p = ask(g, 'choose'); assert.equal(p.player, B); assert.equal(p.min, 2); choose(g, a, b); assert.equal(zone(g, a), 'trash'); assert.ok(g.s.battle)
})
test('EB02-030: descartar 1 en lugar del K.O. en combate', () => {
  const g = board(B); const e = put(g, A, 'EB02-030', 'hand'), h = put(g, A, 'ST01-003', 'hand'), c = put(g, A, 'ST01-003', 'field', true); attack(g, lead(g, B), c).apply({ type: 'counter', uid: e }); pass(g)
  if (g.s.prompt.kind === 'replace') g.apply(g.legal()[0]); choose(g, h); assert.equal(zone(g, c), 'field'); assert.equal(zone(g, h), 'trash')
})
test('OP13-064 anula a los propios que no son Roger Pirates', () => {
  const g = board(); const b = put(g, A, 'ST02-004'), r = put(g, B, 'ST02-004'); assert.ok(g.has(b, 'Blocker')); put(g, A, 'OP13-064'); assert.ok(!g.has(b, 'Blocker')); assert.ok(g.has(r, 'Blocker'))
})
test('OP15-058 juega con 6 DON!!', () => {
  const p = precon('ST04'); const g = Game.create(db, [{ ...p, leader: 'OP15-058' }, precon('ST02')], 1); assert.equal(g.donTotal(A) + g.s.players[A].don.deck, 6)
})
test('OP03-040 gana al quedarse sin mazo', () => {
  const g = board(); const n = setLeader(g, A, 'OP03-040'); g.s.players[A].deck = g.s.players[A].deck.slice(0, 1); don(g, n); pass(attack(g, n, lead(g, B))); while (g.s.prompt.kind === 'trigger') g.apply(g.legal().at(-1)!); option(g, 0); assert.equal(g.s.winner, A)
})
test('EB06-027 activa gratis un evento de la mano', () => {
  const g = board(); setLeader(g, A, 'OP04-039'); const z = put(g, A, 'EB06-027', 'hand'), e = put(g, A, 'OP15-019', 'hand'); play(g, z); const left = g.s.players[A].don.active; choose(g, e)
  assert.equal(zone(g, e), 'trash'); assert.equal(g.s.players[A].don.active, left); assert.equal(g.power(lead(g, A)), 6000)
})
test('OP04-044 pide uno de coste 8 y otro de coste 3; OP17-119 limita el coste total a 4', () => {
  const g = board(); const k = put(g, A, 'OP04-044', 'hand'), x = put(g, B, 'ST02-006'), y = put(g, B, 'ST01-010'), z = put(g, B, 'ST02-012'); play(g, k)
  const ok = (h: typeof g, ...uids: number[]) => h.allowed({ type: 'choose', uids })
  assert.ok(ok(g, x)); assert.ok(ok(g, x, z)); assert.ok(!ok(g, x, y)); assert.ok(!g.legal().some((a) => a.type === 'choose' && a.uids.includes(x) && a.uids.includes(y)))
  const t = board(); const l = put(t, A, 'OP17-119', 'hand'), [a, b, c] = ['ST02-006', 'ST02-012', 'ST01-003'].map((i) => put(t, B, i)); play(t, l)
  assert.ok(ok(t, a)); assert.ok(ok(t, b, c)); assert.ok(!ok(t, a, b)); choose(t, b, c); assert.equal(zone(t, b), 'trash'); assert.equal(zone(t, c), 'trash'); assert.equal(t.cost(l), 18)
})
test('EB04-057 protege a los suyos con 2 vidas o menos', () => {
  for (const n of [2, 3]) { const g = board(); const k = put(g, A, 'OP04-044', 'hand'), v = put(g, B, 'EB04-057'); setLife(g, B, Array(n).fill('ST01-003')); play(g, k); if (ask(g, 'choose').from.includes(v)) choose(g, v); assert.equal(zone(g, v), n === 2 ? 'field' : 'hand') }
})
test('OP07-026 congela un DON!! girado durante una fase de enderezar', () => {
  const g = board(); const z = put(g, A, 'OP07-026', 'hand'); g.s.players[B].don = { deck: 0, active: 5, rested: 5 }; play(g, z); if (g.s.prompt.kind === 'option') option(g, 1)
  end(g); assert.equal(g.s.players[B].don.rested, 1); end(end(g)); assert.equal(g.s.players[B].don.rested, 0)
})
test('OP15-025 da los 2 DON!! al mismo personaje', () => {
  const g = board(); const z = put(g, A, 'OP15-025', 'hand'), v = put(g, B, 'ST02-006'), w = put(g, B, 'ST02-012'); g.s.players[B].don = { deck: 5, active: 3, rested: 2 }; play(g, z)
  option(g, 0); choose(g, v); option(g, 0); assert.ok(!ask(g, 'choose').from.includes(w)); choose(g, v); assert.equal(g.inst(v).don, 2)
})
test('EB06-002 cuesta 2 menos en la mano si no tienes uno de 7000 de base', () => {
  const g = board(); const s = put(g, A, 'EB06-002', 'hand'); assert.equal(g.cost(s), 2); put(g, B, 'ST02-013'); assert.equal(g.cost(s), 2); put(g, A, 'ST02-013'); assert.equal(g.cost(s), 4)
})
test('EB06-001 iguala el poder base al del lider rival', () => {
  const g = board(); const l = setLeader(g, A, 'EB06-001'); setLeader(g, B, 'OP02-001')
  const ids = ['EB02-017', 'EB02-019', 'EB02-022', 'EB02-054', 'OP17-030'] // East Blue y Straw Hat Crew, sin repetir nombre
  const us = ids.map((i) => put(g, A, i)); assert.equal(us.length, 5); activate(g, l); us.forEach((u) => assert.equal(g.power(u), 6000))
})
test('EB06-005 con lider Ace juega un Luffy o un Whitebeard de 6000 o menos y ya no se juegan mas personajes; P-998 roba 1', () => {
  const ace = Object.values(db).find((c) => c.type === 'Leader' && c.name === 'Portgas.D.Ace')!.id
  const g = board(); setLeader(g, A, ace); const z = put(g, A, 'EB06-005', 'hand'), l = put(g, A, 'ST01-012', 'hand'), k = put(g, A, 'ST01-003', 'hand'), y = put(g, A, 'OP01-024', 'hand'); play(g, z)
  assert.deepEqual(ask(g, 'choose').from.sort(), [l, y].filter((u) => g.power(u) <= 6000).sort()); choose(g, y); assert.equal(zone(g, y), 'field'); assert.ok(!can(g, { type: 'play', uid: k }))
  const t = board(); const e = put(t, A, 'P-998', 'hand'); play(t, e); assert.equal(t.s.players[A].hand.length, 1); assert.equal(zone(t, e), 'trash')
})
test('el compilador de textos rechaza lo que no entiende entero', () => {
  const c = new Compiler(Object.values(db)), card = { ...db['ST01-003'], text: '[On Play] Draw 1 card.' }
  assert.ok(c.card(card).actions?.length); assert.ok(c.card({ ...card, text: '[On Play] Draw 1 card and sing.' }).why)
})
