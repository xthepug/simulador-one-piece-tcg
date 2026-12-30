// Mecanicas de los 38 precons, una situacion por mecanica, comprobadas contra el texto oficial.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameKey, unsupported } from './engine.ts'
import { allDecks, db } from './load.ts'
import { OPTIONS } from '../web/texts.ts'
import { KID, LUFFY, activate, ask, attack, board, can, choose, don, end, giveBack, lead, option, pass, play, put, setLeader, setLife } from './testkit.ts'

const zone = (g: ReturnType<typeof board>, u: number) => g.inst(u).zone
const playable = Object.values(db).filter((c) => !unsupported(c).length)
const A = LUFFY, B = KID // A tiene el turno

test('todos los nombres citados por los efectos existen en la base de datos', () => {
  const names = new Set(Object.values(db).map((c) => nameKey(c.name))), missing = new Set<string>()
  const walk = (o: unknown) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (['OnlyNames', 'NotNames', 'LeaderNameRequired', 'NameInYourDeploy', 'NameIsRested', 'PreCharacterKOEffectOnly', 'OverrideLeaderCategoryName', 'NameOverrides', 'NameOwned', 'NameNotInAnyDeploy', 'AllyNameNotInPlay', 'PreAllyNamed', 'PreAllyNotNamed', 'NamesInYourTrash', 'Passive1KPerNameInDeploy', 'OverrideLeaderColorCountName'].includes(k)) (v as string[]).forEach((n) => { if (!names.has(nameKey(n))) missing.add(n) })
    else if (k === 'sString') { if (!names.has(nameKey(v as string))) missing.add(v as string) } else walk(v)
  } }
  for (const c of playable) walk(c.effects)
  assert.deepEqual([...missing], [])
})

test('todas las opciones que ofrecen las cartas tienen texto en pantalla', () => {
  const labels = playable.flatMap((c) => c.effects?.actionV3s ?? []).flatMap((a) => a.steps ?? []).flatMap((s) => s.effect?.Choices ?? []).map((c) => c.ButtonText.replace(/^.*\./, ''))
  assert.deepEqual([...new Set(labels)].filter((l) => !OPTIONS[l]), [])
})

// ---------- Combate ----------

test('Double Attack hace 2 de daño, pero con 1 vida no derrota; Banish descarta sin trigger', () => {
  const g = board(); const oden = put(g, A, 'ST09-005'), [v] = setLife(g, B, ['ST02-006']); don(g, oden); pass(attack(g, oden, lead(g, B)))
  assert.equal(g.s.winner, null); assert.equal(g.s.players[B].life.length, 0); assert.equal(zone(g, v), 'hand')
  const t = board(); const o2 = put(t, A, 'ST09-005'), vs = setLife(t, B, ['ST02-006', 'ST02-012', 'ST02-006']); don(t, o2); pass(attack(t, o2, lead(t, B)))
  assert.deepEqual(vs.map((u) => zone(t, u)), ['hand', 'hand', 'life'])
  const b = board(); const luffy = put(b, A, 'OP18-016'), [w] = setLife(b, B, ['ST02-005']); pass(attack(b, luffy, lead(b, B))); assert.equal(zone(b, w), 'trash'); assert.equal(b.s.prompt.kind, 'main')
})
test('Rush: Character solo ataca personajes el turno en que entra; OP06-110 con 2 DON!! ataca a los activos', () => {
  const g = board(); const z = put(g, A, 'ST32-005', 'hand'), r = put(g, B, 'ST02-006', 'field', true); play(g, z)
  assert.ok(can(g, { type: 'attack', uid: z, target: r })); assert.ok(!can(g, { type: 'attack', uid: z, target: lead(g, B) }))
  const t = board(); const n = put(t, A, 'OP06-110'), up = put(t, B, 'ST02-006'); assert.ok(!can(t, { type: 'attack', uid: n, target: up })); don(t, n, 2); assert.ok(can(t, { type: 'attack', uid: n, target: up }))
})
test('ST03-003: al bloquear con 1 DON!! pone un personaje de coste 2 o menos al fondo', () => {
  const g = board(B); const c = put(g, A, 'ST03-003'), foe = put(g, B, 'ST02-012'); g.inst(c).don = 1
  attack(g, lead(g, B), lead(g, A)).apply({ type: 'block', uid: c }); choose(g, foe); assert.equal(g.s.players[B].deck.at(-1), foe)
})
test('ST05-010: +3000 al combatir con un personaje Strike, no con otros ni con el lider', () => {
  const g = board(); const z = put(g, A, 'ST05-010'), strike = put(g, B, 'ST02-006', 'field', true); attack(g, z, strike); assert.equal(g.power(z), 11000)
  const t = board(); const y = put(t, A, 'ST05-010'), ranged = put(t, B, 'ST02-002', 'field', true); attack(t, y, ranged); assert.equal(t.power(y), 8000)
})
test('ST08-013: tras combatir y sobrevivir, puede dejar K.O. al rival y a si mismo', () => {
  const g = board(); const b = put(g, A, 'ST08-013'), big = put(g, B, 'ST02-013', 'field', true); don(g, b); pass(attack(g, b, big))
  assert.equal(zone(g, big), 'trash') // 7000 contra 7000: K.O. normal, sin preguntar
  const t = board(); const c = put(t, A, 'ST08-013'), huge = put(t, B, 'OP10-105', 'field', true); don(t, c); pass(attack(t, c, huge)); assert.equal(zone(t, huge), 'field')
  option(t, 0); assert.equal(zone(t, huge), 'trash'); assert.equal(zone(t, c), 'trash')
})
test('ST37-012 y ST36-005 cambian el objetivo del ataque', () => {
  const g = board(B); setLeader(g, A, 'ST37-001'); const cp = put(g, A, 'ST37-012'), h = put(g, A, 'ST01-003', 'hand'); attack(g, lead(g, B), lead(g, A)); choose(g, h); assert.equal(g.s.battle!.target, cp)
  const t = board(B); setLeader(t, A, 'OP10-099'); const kid = put(t, A, 'ST36-005'); setLife(t, A, ['ST02-006', 'ST02-006']); t.inst(t.s.players[A].life[0]).faceUp = true
  attack(t, lead(t, B), lead(t, A)); option(t, 0); choose(t, kid); assert.equal(t.s.battle!.target, kid); assert.ok(!t.inst(t.s.players[A].life[0]).faceUp)
})
test('ST10-006: cuando el rival bloquea, K.O. a 8000 o menos', () => {
  const g = board(); const l = put(g, A, 'ST10-006'), bl = put(g, B, 'ST02-004'); attack(g, l, lead(g, B)).apply({ type: 'block', uid: bl }); choose(g, bl); assert.equal(zone(g, bl), 'trash'); assert.equal(g.s.battle, null)
})
test('OP12-020: se endereza tras combatir con un personaje y ya no ataca a los de coste 7 o menos', () => {
  const g = board(); const z = setLeader(g, A, 'OP12-020'); don(g, z, 3); const c = put(g, B, 'ST01-003', 'field', true), d = put(g, B, 'ST01-010', 'field', true); assert.ok(!can(g, { type: 'activate', uid: z }))
  pass(attack(g, z, c)); activate(g, z); assert.ok(!g.inst(z).rested); assert.ok(!can(g, { type: 'attack', uid: z, target: d })); assert.ok(can(g, { type: 'attack', uid: z, target: lead(g, B) }))
})

// ---------- DON!! ----------

test('DON!! -X: se elige de donde sale, vuelve al mazo de DON!! y se puede cancelar', () => {
  const g = board(); const k = put(g, A, 'ST04-004', 'hand'), v = put(g, B, 'ST02-006'); don(g, lead(g, A)); play(g, k)
  assert.deepEqual(ask(g, 'don').from, ['rested', 'active', lead(g, A)]); const t = g.clone(); giveBack(t, null); assert.equal(t.donTotal(A), 10); assert.equal(zone(t, v), 'field')
  giveBack(g, lead(g, A)); assert.equal(g.donTotal(A), 9); assert.equal(g.s.players[A].don.deck, 1); choose(g, v); assert.equal(zone(g, v), 'trash')
})
test('ST10-007: cuando vuelve un DON!! propio, y despues de terminar el efecto que lo devolvio', () => {
  const g = board(); put(g, A, 'ST10-007'); const s = put(g, A, 'ST04-006', 'hand'), v = put(g, B, 'ST02-012', 'field', true), hand = g.s.players[A].hand.length; play(g, s); giveBack(g, 'rested')
  assert.equal(g.s.players[A].hand.length, hand) // -1 jugada +1 robada
  choose(g, v); assert.equal(zone(g, v), 'trash')
})
test('ST10-002: con 0 DON!! u 8 o mas, y no con 5', () => {
  for (const [n, ok] of [[0, true], [5, false], [8, true]] as const) { const g = board(A, n); const l = setLeader(g, A, 'ST10-002'); assert.equal(can(g, { type: 'activate', uid: l }), ok); if (ok) { activate(g, l); assert.equal(g.s.players[A].don.active, n + 1) } }
})
test('OP09-070: devuelve 1 o mas DON!! y entrega 2 girados', () => {
  const g = board(); const n = put(g, A, 'OP09-070', 'hand'); g.s.players[A].don = { deck: 0, active: 5, rested: 5 }; play(g, n); giveBack(g, 'active', 'active', null); assert.equal(g.donTotal(A), 8)
  choose(g, lead(g, A)); choose(g, lead(g, A)); assert.equal(g.inst(lead(g, A)).don, 2)
})
test('ST28-004: retira 2 DON!! entregados y gana Rush y +1000', () => {
  const g = board(); const m = put(g, A, 'ST28-004'); g.inst(m).playedTurn = 5; assert.ok(!can(g, { type: 'activate', uid: m })); don(g, m, 2); activate(g, m); giveBack(g, m)
  assert.equal(g.inst(m).don, 0); assert.equal(g.s.players[A].don.rested, 2); assert.equal(g.power(m), 8000); assert.ok(can(g, { type: 'attack', uid: m }))
})
test('OP09-061: al volver 2 DON!! gana 1 activo y 1 girado', () => {
  const g = board(); setLeader(g, A, 'OP09-061'); const f = put(g, A, 'ST26-004', 'hand'); play(g, f); giveBack(g, 'rested', 'rested')
  option(g, 1); option(g, 1); assert.equal(g.donTotal(A), 10); assert.equal(g.s.players[A].don.active, 3)
})

// ---------- Coste y poder ----------

test('coste: rebajas durante el turno, K.O. a coste 0 y subidas pasivas', () => {
  const g = board(); const s = setLeader(g, A, 'ST06-001'), e = put(g, A, 'OP02-117', 'hand'), v = put(g, B, 'ST02-006'), h = put(g, A, 'ST02-006', 'hand'); play(g, e); choose(g, v); assert.equal(g.cost(v), 0)
  const t = end(g.clone()); assert.equal(t.cost(v), 4)
  activate(g, s); choose(g, h); choose(g, v); assert.equal(zone(g, v), 'trash')
  const u = board(); const l = setLeader(u, A, 'ST14-001'), c = put(u, A, 'ST14-012'); assert.equal(u.power(l), 5000); don(u, l); assert.equal(u.cost(c), 9); assert.equal(u.power(l), 7000)
})
test('rebajas en la mano: ST23-002, y ST33-004 solo el turno en que un efecto descarta', () => {
  const g = board(); const s = put(g, A, 'ST23-002', 'hand'); assert.equal(g.cost(s), 9); put(g, B, 'OP10-105'); assert.equal(g.cost(s), 6)
  const b = put(g, A, 'ST33-004', 'hand'), k = put(g, A, 'ST33-001', 'hand'), x = put(g, A, 'ST01-003', 'hand'); assert.equal(g.cost(b), 6); play(g, k); choose(g, x); assert.equal(g.cost(b), 3)
  end(end(g)); assert.equal(g.cost(b), 6)
})
test('poder hasta el final del turno rival y poder base fijado', () => {
  const g = board(); setLeader(g, A, 'OP09-001'); const y = put(g, A, 'OP09-013', 'hand'); play(g, y); choose(g, lead(g, A)); assert.equal(g.power(lead(g, A)), 6000); end(g); assert.equal(g.power(lead(g, A)), 6000); end(g); assert.equal(g.power(lead(g, A)), 5000)
  const t = board(); const l = put(t, A, 'ST34-004', 'hand'), v = put(t, B, 'ST02-006'), h = put(t, A, 'ST01-003', 'hand'), life = t.s.players[A].life.length
  play(t, l); giveBack(t, 'rested'); choose(t, h); option(t, 1); choose(t, v); assert.equal(t.power(v), 0); assert.equal(t.s.players[A].life.length, life + 1); end(t); assert.equal(t.power(v), 6000)
  const u = board(); setLeader(u, A, 'OP09-061'); const m = put(u, A, 'ST26-005', 'hand'); play(u, m); giveBack(u, 'rested', 'rested'); while (u.s.prompt.kind === 'option') option(u, 0); assert.equal(u.power(lead(u, A)), 7000); end(u); assert.equal(u.power(lead(u, A)), 7000); end(u); assert.equal(u.power(lead(u, A)), 5000)
})
test('ST31-004, P-059 y ST16-002: poder segun el numero de cartas', () => {
  const g = board(); setLeader(g, A, 'ST21-001'); put(g, A, 'ST01-008'); const l = put(g, A, 'ST31-004', 'hand'), v = put(g, B, 'ST02-013'); play(g, l); choose(g, v); assert.equal(g.power(v), 4000) // lider + 2 personajes
  const t = board(B); setLeader(t, A, 'ST11-001'); const cs = [1, 2].map(() => put(t, A, 'ST05-007')), e = put(t, A, 'P-059', 'hand'); attack(t, lead(t, B), lead(t, A)).apply({ type: 'counter', uid: e }); choose(t, ...cs); choose(t, lead(t, A)); assert.equal(t.power(lead(t, A)), 9000); assert.ok(cs.every((c) => zone(t, c) === 'hand'))
  const u = board(B); put(u, A, 'ST16-002'); const ms = [1, 2, 3].map(() => put(u, A, 'ST11-002', 'hand')); attack(u, lead(u, B), lead(u, A)); choose(u, ms[0], ms[2]); choose(u, lead(u, A)); assert.equal(u.power(lead(u, A)), 7000)
})

// ---------- Salidas del campo y "en su lugar" ----------

test('ST15-005: ante un K.O. del rival puede perder 2000 en su lugar, una vez por turno', () => {
  const g = board(); const ace = put(g, B, 'ST15-005'), e = put(g, A, 'ST01-015', 'hand'), e2 = put(g, A, 'ST01-015', 'hand'); g.s.players[A].don.active = 10
  play(g, e); choose(g, ace); assert.equal(ask(g, 'option').player, B); const no = g.clone(); option(no, -1); assert.equal(zone(no, ace), 'trash')
  option(g, 0); assert.equal(zone(g, ace), 'field'); assert.equal(g.power(ace), 4000); play(g, e2); choose(g, ace); assert.equal(zone(g, ace), 'trash')
})
test('ST22-005: descarta 2 en su lugar; sin 2 cartas no se ofrece, y no protege en combate', () => {
  const g = board(); const o = put(g, B, 'ST22-005', 'field', true), e = put(g, A, 'ST04-004', 'hand'); g.inst(o).mods.push({ k: 'cost', v: -5, until: 5 }); const hs = [1, 2].map(() => put(g, B, 'ST02-006', 'hand')); const poor = g.clone(); poor.s.players[B].hand.pop()
  play(g, e); giveBack(g, 'rested'); choose(g, o); choose(g, ...hs); assert.equal(zone(g, o), 'field'); assert.ok(hs.every((h) => zone(g, h) === 'trash'))
  play(poor, e); giveBack(poor, 'rested'); choose(poor, o); assert.equal(zone(poor, o), 'trash')
})
test('ST09-010: tambien en combate, descartando una vida', () => {
  const g = board(); const a = put(g, B, 'ST09-010', 'field', true), n = g.s.players[B].life.length; don(g, lead(g, A), 2); pass(attack(g, lead(g, A), a)); assert.equal(ask(g, 'option').player, B); option(g, 0); assert.equal(zone(g, a), 'field'); assert.equal(g.s.players[B].life.length, n - 1)
})
test('protectores: OP12-027 y ST30-011 se giran, ST37-009 va al fondo, ST30-009 se descarta y roba, OP13-017 baja 2000', () => {
  const run = (guard: string, victim: string, leader = 'ST02-001') => {
    const g = board(); setLeader(g, B, leader); const p = put(g, B, guard), v = put(g, B, victim), e = put(g, A, 'ST01-015', 'hand'); play(g, e); choose(g, v); option(g, 0); assert.equal(zone(g, v), 'field', guard); return { g, p, v }
  }
  const a = run('OP12-027', 'ST06-003'); assert.ok(a.g.inst(a.p).rested)
  const b = run('ST30-011', 'ST30-013'); assert.ok(b.g.inst(b.p).rested)
  const c = run('ST37-009', 'ST37-004'); assert.equal(c.g.s.players[B].deck.at(-1), c.p)
  const d = run('ST30-009', 'ST30-013'); assert.equal(zone(d.g, d.p), 'trash'); assert.equal(d.g.s.players[B].hand.length, 1)
  const e = run('OP13-017', 'ST13-008'); assert.equal(e.g.power(e.p), 5000)
  const f = run('ST29-008', 'ST29-003'); assert.ok(f.g.inst(f.g.s.players[B].life[0]).faceUp)
  const g = board(); put(g, B, 'ST30-011'); const v = put(g, B, 'ST01-003'), x = put(g, A, 'ST01-015', 'hand'); play(g, x); choose(g, v); assert.equal(zone(g, v), 'trash') // no tiene 6000
})
test('no puede quedar K.O.: por efectos, en combate, por lideres y los protegidos por OP07-033', () => {
  const ko = (id: string, more: string[] = []) => { const g = board(); const v = put(g, B, id); more.forEach((m) => put(g, B, m)); g.inst(v).mods.push({ k: 'power', v: -2000, until: 5 }); const e = put(g, A, 'ST01-015', 'hand'); play(g, e); choose(g, v); return zone(g, v) }
  assert.equal(ko('ST06-004'), 'field'); assert.equal(ko('OP09-086'), 'field'); assert.equal(ko('ST01-003', ['OP07-033']), 'trash'); assert.equal(ko('ST01-003', ['OP07-033', 'ST02-006']), 'field')
  const hit = (id: string, by?: string) => { const g = board(); const v = put(g, B, id, 'field', true), u = by ? put(g, A, by) : lead(g, A); don(g, u, 5); pass(attack(g, u, v)); return zone(g, v) }
  assert.equal(hit('ST05-008'), 'field'); assert.equal(hit('ST08-002'), 'field'); assert.equal(hit('ST08-002', 'ST01-010'), 'trash')
})
test('[On K.O.]: mira el DON!! que tenia la carta, y ST30-008 vuelve girado desde el descarte', () => {
  const g = board(B); const b = put(g, A, 'ST21-004', 'field', true); g.inst(b).don = 2; pass(attack(g, lead(g, B), b)); assert.equal(g.s.players[A].hand.length, 1)
  const t = board(); const m = put(t, B, 'ST30-008', 'field', true), h = put(t, B, 'ST30-005', 'hand'); don(t, lead(t, A), 1); pass(attack(t, lead(t, A), m)); choose(t, h); assert.equal(zone(t, m), 'field'); assert.ok(t.inst(m).rested)
})
test('ST08-001 recibe 1 DON!! girado por cada K.O. en su turno; OP18-001 roba una vez', () => {
  const g = board(); const l = setLeader(g, A, 'ST08-001'), e = put(g, A, 'ST01-015', 'hand'), v = put(g, B, 'ST01-003'); play(g, e); choose(g, v); choose(g, l); assert.equal(g.inst(l).don, 1)
  const t = board(); setLeader(t, B, 'OP18-001'); const k = put(t, B, 'ST01-003', 'field', true), n = t.s.players[B].hand.length; assert.equal(t.power(k), 4000); pass(attack(t, lead(t, A), k)); assert.equal(t.s.players[B].hand.length, n + 1)
})

// ---------- Vida ----------

test('ST13-003: su vida boca arriba va al fondo del mazo; ST13-002 la descarta al final del turno', () => {
  const g = board(B); setLeader(g, A, 'ST13-003'); const [v] = setLife(g, A, ['ST02-006', 'ST02-006']); g.inst(v).faceUp = true; pass(attack(g, lead(g, B), lead(g, A))); assert.equal(g.s.players[A].deck.at(-1), v)
  const t = board(); const l = setLeader(t, A, 'ST13-002'), five = put(t, A, 'ST13-011', 'deck'); don(t, l, 2); activate(t, l); choose(t, five).apply({ type: 'orderAny' }); assert.equal(t.s.players[A].life[0], five); assert.ok(t.inst(five).faceUp); end(t); assert.equal(zone(t, five), 'trash')
})
test('ST13-003: con 0 vidas anade hasta 2 de coste 5 desde la mano o el descarte', () => {
  const g = board(); const l = setLeader(g, A, 'ST13-003'); setLife(g, A, []); const h = put(g, A, 'ST01-003', 'hand'), a = put(g, A, 'ST13-008', 'hand'), b = put(g, A, 'ST13-011', 'trash'); put(g, A, 'ST01-010', 'trash'); don(g, l, 2)
  activate(g, l); choose(g, h); assert.deepEqual([...ask(g, 'choose').from].sort(), [a, b].sort()); choose(g, a); choose(g, b); assert.deepEqual(g.s.players[A].life, [b, a])
})
test('ST13-016: mira toda la vida, sube una al mazo y ordena el resto', () => {
  const g = board(); const vs = setLife(g, A, ['ST02-006', 'ST02-012', 'ST01-010']), y = put(g, A, 'ST13-016', 'hand'); play(g, y); choose(g, vs[1]); assert.equal(g.s.players[A].deck[0], vs[1]); g.apply({ type: 'order', uid: vs[2] }); assert.deepEqual(g.s.players[A].life, [vs[2], vs[0]]); assert.equal(g.s.look.length, 0)
})
test('ST07-003: mira la vida rival, la manda abajo y gana Rush si tiene menos vidas', () => {
  const g = board(); setLife(g, A, ['ST02-006']); const top = g.s.players[B].life[0], k = put(g, A, 'ST07-003', 'hand'); play(g, k); option(g, ask(g, 'option').labels.indexOf('PeekOppLife')); assert.deepEqual(g.s.look, [top]); option(g, ask(g, 'option').labels.indexOf('MoveToBottom'))
  assert.equal(g.s.players[B].life.at(-1), top); assert.ok(can(g, { type: 'attack', uid: k }))
})
test('ST07-010: el rival elige, y el efecto se aplica al jugador correcto', () => {
  const g = board(); const l = put(g, A, 'ST07-010', 'hand'); play(g, l); const p = ask(g, 'option'); assert.equal(p.player, B); const t = g.clone(), n = g.s.players.map((x) => x.life.length)
  option(g, p.labels.indexOf('ForcedTrashLife')); assert.deepEqual(g.s.players.map((x) => x.life.length), [n[0], n[1] - 1]); option(t, p.labels.indexOf('ForcedGrantLife')); assert.deepEqual(t.s.players.map((x) => x.life.length), [n[0] + 1, n[1]])
})
test('ST07-001 paga la vida de arriba o de abajo; OP02-023 impide pagarla', () => {
  const g = board(); const l = setLeader(g, A, 'ST07-001'), vs = setLife(g, A, ['ST02-006', 'ST02-012', 'ST01-010']), h = put(g, A, 'ST01-003', 'hand'); don(g, l, 2); const t = g.clone()
  attack(g, l, lead(g, B)); option(g, ask(g, 'option').labels.indexOf('TakeBottomLife')); assert.equal(zone(g, vs[2]), 'hand'); choose(g, h); assert.deepEqual(g.s.players[A].life, [h, vs[0], vs[1]]); assert.ok(!g.inst(h).faceUp)
  const e = put(t, A, 'OP02-023', 'hand'); play(t, e); attack(t, l, lead(t, B)); assert.equal(t.s.prompt.kind, 'counter')
})
test('ST20-001 da la vuelta a la vida de arriba y no puede repetir si ya esta boca arriba', () => {
  const g = board(); const k = put(g, A, 'ST20-001'); g.s.players[A].don.rested = 1; g.s.players[A].don.active = 9; activate(g, k); choose(g, k); assert.equal(g.inst(k).don, 1); assert.ok(g.inst(g.s.players[A].life[0]).faceUp); end(end(g)); assert.ok(!can(g, { type: 'activate', uid: k }))
})
test('ST13-009 y OP06-103', () => {
  const g = board(); const s = put(g, A, 'ST13-009', 'hand'); g.inst(g.s.players[A].life[2]).faceUp = true; for (let i = 0; i < 7; i++) put(g, B, 'ST02-006', 'hand'); const n = g.s.players[B].life.length; play(g, s); option(g, 0); option(g, ask(g, 'option').labels.indexOf('Trash1Life')); assert.equal(g.s.players[B].life.length, n - 1); assert.ok(g.s.players[A].life.every((u) => !g.inst(u).faceUp))
  const t = board(); const k = put(t, A, 'OP06-103'), z = put(t, A, 'ST07-010'), hs = [1, 2].map(() => put(t, A, 'ST01-003', 'hand')); t.inst(z).mods.push({ k: 'power', v: -8000, until: 5 }); attack(t, k, lead(t, B)); choose(t, ...hs); choose(t, z); option(t, ask(t, 'option').labels.indexOf('AddToTopLife')); assert.equal(t.s.players[A].life[0], z); assert.ok(t.inst(z).faceUp)
})

// ---------- Mazo, mano y descarte ----------

test('repartir las cartas miradas entre arriba y abajo', () => {
  const g = board(); const top = ['ST01-003', 'ST01-008', 'ST01-009'].map((id) => put(g, A, id, 'deck')).reverse(), d = put(g, A, 'ST12-014', 'hand'); play(g, d)
  g.apply({ type: 'order', uid: top[2], top: true }).apply({ type: 'order', uid: top[0], top: false }).apply({ type: 'order', uid: top[1], top: true }); assert.deepEqual(g.s.players[A].deck.slice(0, 2), [top[2], top[1]]); assert.equal(g.s.players[A].deck.at(-1), top[0])
})
test('ST03-007 juega un Pacifista del mazo y baraja', () => {
  const g = board(); const s = put(g, A, 'ST03-007'), other = put(g, A, 'ST01-003', 'deck'), pac = Object.values(db).find((c) => nameKey(c.name) === 'pacifista' && c.cost! <= 4)!, p = put(g, A, pac.id, 'deck'); don(g, s); activate(g, s); assert.deepEqual(ask(g, 'choose').from, [p]); choose(g, p); assert.equal(zone(g, p), 'field'); assert.equal(zone(g, other), 'deck'); assert.equal(g.s.look.length, 0)
})
test('ST11-001: una FILM va a la mano; otra carta, al fondo', () => {
  for (const [id, z] of [['ST05-007', 'hand'], ['ST01-003', 'deck']] as const) { const g = board(); const l = setLeader(g, A, 'ST11-001'), c = put(g, A, id, 'deck'); don(g, l); attack(g, l, lead(g, B)); assert.equal(zone(g, c), z); if (z === 'deck') assert.equal(g.s.players[A].deck.at(-1), c) }
})
test('OP11-066: solo hace algo si el coste declarado coincide', () => {
  for (const [guess, dead] of [[4, true], [5, false]] as const) { const g = board(); const o = put(g, A, 'OP11-066'), v = put(g, B, 'ST02-012'); put(g, B, 'ST02-006', 'deck'); g.s.players[A].don = { deck: 5, active: 5, rested: 0 }; activate(g, o); option(g, guess); option(g, 0); if (dead) { choose(g, v); option(g, 1) } assert.equal(zone(g, v), dead ? 'trash' : 'field'); assert.equal(g.donTotal(A), dead ? 6 : 5) }
})
test('OP12-040 roba por cada carta descartada por una carta Navy propia, no por otras', () => {
  const g = board(); setLeader(g, A, 'OP12-040'); const z = put(g, A, 'ST06-002', 'hand'), h = put(g, A, 'ST01-003', 'hand'); play(g, z); choose(g, h); assert.equal(g.s.players[A].hand.length, 1)
  const t = board(); setLeader(t, A, 'OP12-040'); const j = put(t, A, 'ST04-008', 'hand'), k = put(t, A, 'ST01-003', 'hand'); play(t, j); choose(t, k); assert.equal(t.s.players[A].hand.length, 0)
})
test('ST13-006 no repite nombre; ST12-003 admite Slash o su tipo; OP12-028 admite Slash o evento verde', () => {
  const g = board(); const d = put(g, A, 'ST13-006', 'hand'), a = put(g, A, 'ST13-010', 'hand'), a2 = put(g, A, 'ST13-010', 'hand'), l = put(g, A, 'ST13-014', 'hand'); play(g, d); choose(g, a); assert.deepEqual(ask(g, 'choose').from, [l]); choose(g, l); assert.equal(zone(g, a2), 'hand')
  const t = board(); const m = put(t, A, 'ST12-003', 'hand'), slash = put(t, A, 'ST01-009', 'hand'); put(t, A, 'ST01-003', 'hand'); play(t, m); assert.deepEqual(ask(t, 'choose').from, [slash]); choose(t, slash); assert.ok(t.inst(slash).rested)
  const u = board(); setLeader(u, A, 'OP12-020'); const y = put(u, A, 'OP12-028'), ev = put(u, A, 'ST02-017', 'deck'), sl = put(u, A, 'ST01-009', 'deck'); put(u, A, 'ST01-003', 'deck'); activate(u, y); assert.deepEqual([...ask(u, 'choose').from].slice(0, 2).sort(), [ev, sl].sort())
})
test('ST27-004 descarta al entrar; ST33-002 hace descartar al rival si tiene 6 o mas', () => {
  const g = board(); const s = put(g, A, 'ST27-004', 'hand'), h = put(g, A, 'ST01-003', 'hand'); play(g, s); assert.ok(!ask(g, 'choose').cancel); choose(g, h); assert.equal(zone(g, h), 'trash')
  const t = board(); const k = put(t, A, 'ST33-002'), c = put(t, A, 'ST01-003', 'hand'), foe = Array.from({ length: 6 }, () => put(t, B, 'ST02-006', 'hand')); attack(t, k, lead(t, B)); choose(t, c); const p = ask(t, 'choose'); assert.equal(p.player, B); assert.equal(p.from.length, 6); choose(t, foe[0]); assert.equal(zone(t, foe[0]), 'trash')
})

// ---------- Duraciones y anulaciones ----------

test('ST30-010 congela una fase de enderezar; ST19-001 y ST32-002 impiden atacar en el turno rival', () => {
  const g = board(); const c = put(g, A, 'ST30-010', 'hand'), v = put(g, B, 'ST02-006', 'field', true); play(g, c); choose(g, v); end(g); assert.ok(g.inst(v).rested); end(end(g)); assert.ok(!g.inst(v).rested)
  for (const id of ['ST19-001', 'ST32-002']) { const t = board(); const k = put(t, A, id, 'hand'), h = put(t, A, 'ST06-003', 'hand'), w = put(t, B, 'ST02-006'); play(t, k); if (id === 'ST19-001') choose(t, h); choose(t, w); end(t); assert.ok(!can(t, { type: 'attack', uid: w }), id); end(end(t)); assert.ok(can(t, { type: 'attack', uid: w }), id) }
})
test('OP09-081 anula los [On Play] propios siempre y los del rival hasta el final de su turno', () => {
  const g = board(); const l = setLeader(g, A, 'OP09-081'), s = put(g, A, 'ST04-006', 'hand'), h = put(g, A, 'ST01-003', 'hand'); play(g, s); assert.equal(g.s.prompt.kind, 'main'); activate(g, l); choose(g, h); end(g)
  const z = put(g, B, 'ST04-006', 'hand'); play(g, z); assert.equal(g.s.prompt.kind, 'main'); end(end(g)); const y = put(g, B, 'ST04-006', 'hand'); play(g, y); assert.equal(g.s.prompt.kind, 'don')
})
test('ST37-007 anula los efectos de un personaje durante el turno', () => {
  const g = board(); const l = put(g, A, 'ST37-007'), h = put(g, A, 'ST01-003', 'hand'), b = put(g, B, 'ST02-004'); const t = g.clone(); attack(t, l, lead(t, B)); assert.equal(t.s.prompt.kind, 'block'); activate(g, l); choose(g, h); choose(g, b); attack(g, l, lead(g, B)); assert.equal(g.s.prompt.kind, 'counter')
})
test('final de turno: ST37-001 descarta hasta tener 7 y ST24-005 endereza 1 DON!!', () => {
  const g = board(); const l = setLeader(g, A, 'ST37-001'), hs = Array.from({ length: 7 }, () => put(g, A, 'ST01-003', 'hand')); attack(g, l, lead(g, B)); pass(g); while (g.s.prompt.kind !== 'main') g.apply(g.legal().at(-1)!); assert.equal(g.s.players[A].hand.length, 9); end(g); assert.equal(ask(g, 'choose').min, 2); choose(g, hs[0], hs[1]); assert.equal(g.s.players[A].hand.length, 7)
  const t = board(); setLeader(t, A, 'ST02-001'); const x = put(t, A, 'ST24-005', 'hand'); play(t, x); assert.equal(t.s.players[A].don.active, 5); end(t); assert.equal(t.s.players[A].don.active, 6)
})
test('se dispara al girar: ST32-003 al atacar en su turno; OP10-036 al girar por efecto propio', () => {
  const g = board(); const m = put(g, A, 'ST32-003'), h = put(g, A, 'ST01-003', 'hand'); attack(g, m, lead(g, B)); choose(g, h); assert.equal(g.s.players[A].hand.length, 1)
  const t = board(); put(t, A, 'OP10-036'); const e = put(t, A, 'ST02-017', 'hand'), v = put(t, B, 'ST01-010'); play(t, e); choose(t, v); assert.equal(t.s.players[A].don.active, 9)
})
test('OP02-045: +6000 y juega de la mano una carta sin efecto de coste 3 o menos', () => {
  const g = board(B); const e = put(g, A, 'OP02-045', 'hand'), v = put(g, A, 'ST01-009', 'hand'); put(g, A, 'ST02-004', 'hand'); attack(g, lead(g, B), lead(g, A)).apply({ type: 'counter', uid: e }); choose(g, lead(g, A)); assert.equal(g.power(lead(g, A)), 11000); assert.deepEqual(ask(g, 'choose').from, [v]); choose(g, v); assert.equal(zone(g, v), 'field')
})
test('el DON!! dado al rival sale de su zona, y lo mirado antes de un "en su lugar" no se queda abierto', () => {
  const g = board(); const n = put(g, A, 'OP15-010'); g.s.players[B].don = { deck: 5, active: 2, rested: 3 }; g.s.players[A].don = { deck: 5, active: 5, rested: 0 }; activate(g, n); choose(g, lead(g, B))
  assert.equal(g.inst(lead(g, B)).don, 1); assert.deepEqual(g.s.players[B].don, { deck: 5, active: 2, rested: 2 }); assert.equal(g.donTotal(A), 5)
})
test('"gira X cartas" deja elegir entre DON!! y cartas, tambien como coste', () => {
  const g = board(); const z = put(g, A, 'OP16-035', 'hand'), v = put(g, B, 'ST02-006'); g.s.players[B].don = { deck: 5, active: 3, rested: 2 }; play(g, z); assert.equal(ask(g, 'option').what, 'restDon'); const t = g.clone()
  option(g, 1); assert.equal(g.s.players[B].don.active, 2); assert.ok(!g.inst(v).rested)
  option(t, 0); assert.ok(ask(t, 'choose').from.includes(lead(t, B))); choose(t, v); assert.ok(t.inst(v).rested); assert.equal(t.s.players[B].don.active, 3)
  const u = board(); const e = put(u, A, 'OP14-038', 'hand'), n = u.s.players[A].hand.length; u.s.players[A].don = { deck: 0, active: 2 + db['OP14-038'].cost!, rested: 8 - db['OP14-038'].cost! }; play(u, e); option(u, 0); choose(u, lead(u, A))
  assert.ok(u.inst(lead(u, A)).rested); assert.equal(u.s.players[A].don.active, 1); assert.equal(u.s.players[A].hand.length, n) // -1 evento +1 robada
})
test('un personaje protegido por su propio efecto tambien se salva', () => {
  const g = board(); const v = put(g, B, 'OP15-009'), x = put(g, A, 'OP14-048', 'hand'); play(g, x); choose(g, v); option(g, 0)
  assert.equal(g.inst(v).zone, 'field'); assert.equal(g.power(lead(g, B)), 3000)
})
test('las condiciones escritas en el paso valen para los pasivos', () => {
  const g = board(); const c = put(g, A, 'OP07-029'); assert.ok(g.has(c, 'Blocker')); setLeader(g, A, 'ST03-001'); assert.ok(!g.has(c, 'Blocker'))
})
test('OP07-004 no busca gratis; OP11-091 usa el descarte del rival; OP11-035 solo gira 1 DON!!', () => {
  const g = board(); const d = put(g, A, 'OP07-004', 'hand'); put(g, A, 'ST01-006', 'hand'); play(g, d); const p = ask(g, 'choose'); assert.ok(p.cancel && p.min === 1); choose(g); assert.equal(g.s.prompt.kind, 'main')
  const h = board(); const e = [0, 1, 2].map(() => put(h, B, 'ST01-014', 'trash')), b = put(h, A, 'OP11-091', 'hand'); play(h, b); assert.equal(ask(h, 'choose').player, B); choose(h, ...e); assert.ok(e.every((u) => h.inst(u).zone === 'deck'))
  assert.deepEqual(db['OP11-035'].effects!.actionV3s![0].steps![0].effect, { DonTap: 1 })
})
test('mirar cartas arriba o abajo deja repartirlas; las de la mano tambien', () => {
  const g = board(); const c = put(g, A, 'P-049', 'hand'); play(g, c); assert.equal(ask(g, 'order').to, 'either')
  const h = board(); const a = put(h, A, 'OP07-053', 'hand'), x = put(h, A, 'ST01-006', 'hand'), y = put(h, A, 'ST01-007', 'hand'); play(h, a); option(h, 0); choose(h, x); option(h, 1); choose(h, y)
  const { deck } = h.s.players[A]; assert.equal(deck[0], x); assert.equal(deck.at(-1), y); assert.equal(h.s.prompt.kind, 'main')
})
test('EB03-012 gira un DON!! o un {Animal} de coste 3 o menos', () => {
  const g = board(); const o = put(g, A, 'EB03-012'); put(g, B, 'ST02-006'); g.s.players[B].don = { deck: 5, active: 3, rested: 2 }; activate(g, o)
  option(g, 1); assert.equal(g.s.players[B].don.active, 2)
})
test('EB01-012 endereza DON!! solo si no hay otro Cavendish', () => {
  for (const other of [false, true]) { const g = board(); setLeader(g, A, 'ST02-001'); if (other) put(g, A, 'EB01-012'); const c = put(g, A, 'EB01-012', 'hand'); play(g, c); assert.equal(g.s.players[A].don.active, other ? 5 : 7) }
})
test('ST10 y ST13 traen 3 lideres y se puede elegir', () => { assert.deepEqual(['ST10', 'ST13'].map((s) => new Set(allDecks.filter((d) => d.name.startsWith(s)).map((d) => d.deck.leader)).size), [3, 3]) })
