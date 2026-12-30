// Ayudas para montar situaciones concretas en las pruebas.
import { Game } from './engine.ts'
import { db, precon } from './load.ts'
import type { Action, DonSource, PlayerId, Prompt } from './types.ts'

export const LUFFY = 0 as PlayerId, KID = 1 as PlayerId

/** Partida en el turno 5 (o 6), con el campo vacio, sin manos y con el DON!! indicado. */
export function board(active: PlayerId = LUFFY, don = 10) {
  const g = Game.create(db, [precon('ST01'), precon('ST02')], 1)
  g.apply({ type: 'mulligan', redraw: false }).apply({ type: 'mulligan', redraw: false })
  g.s.turn = active === LUFFY ? 5 : 6; g.s.active = active; g.s.prompt = { kind: 'main', player: active }
  for (const p of g.s.players) { for (const u of p.hand) { g.s.cards[u].zone = 'deck'; p.deck.push(u) } p.hand = []; p.don = { deck: 10 - don, active: don, rested: 0 } }
  return g
}
export function put(g: Game, p: PlayerId, id: string, zone: 'field' | 'hand' | 'deck' | 'life' | 'trash' = 'field', rested = false) {
  const uid = g.s.cards.length, pl = g.s.players[p]
  g.s.cards.push({ uid, id, owner: p, zone, rested, don: 0, faceUp: false, playedTurn: 0, mods: [], used: {} })
  if (zone === 'field') { if (db[id].type === 'Stage') pl.stage = uid; else pl.chars.push(uid) } else pl[zone].unshift(uid)
  return uid
}
export const lead = (g: Game, p: PlayerId) => g.s.players[p].leader
export const don = (g: Game, u: number, n = 1) => { for (let i = 0; i < n; i++) g.apply({ type: 'attachDon', uid: u }) }
export const can = (g: Game, m: Partial<Action> & { type: Action['type'] }) => g.legal().some((a) => Object.entries(m).every(([k, v]) => (a as Record<string, unknown>)[k] === v))
export const choose = (g: Game, ...uids: number[]) => g.apply({ type: 'choose', uids })
export const attack = (g: Game, uid: number, target: number) => g.apply({ type: 'attack', uid, target })
export const setLeader = (g: Game, p: PlayerId, id: string) => { g.inst(lead(g, p)).id = id; return lead(g, p) }
/** Deja a un jugador solo con estas vidas, de arriba abajo. */
export function setLife(g: Game, p: PlayerId, ids: string[]) {
  const pl = g.s.players[p]
  for (const u of pl.life) { g.s.cards[u].zone = 'deck'; pl.deck.push(u) }
  pl.life = []
  return [...ids].reverse().map((id) => put(g, p, id, 'life')).reverse()
}
export const play = (g: Game, uid: number) => g.apply({ type: 'play', uid })
export const activate = (g: Game, uid: number) => { const a = g.legal().find((x) => x.type === 'activate' && x.uid === uid); if (!a) throw new Error('No se puede activar'); return g.apply(a) }
export const option = (g: Game, i: number) => g.apply({ type: 'option', i })
export const giveBack = (g: Game, ...from: (DonSource | null)[]) => { for (const f of from) g.apply({ type: 'don', from: f }); return g }
export const pass = (g: Game) => { if (g.s.prompt.kind === 'block') g.apply({ type: 'block', uid: null }); return g.apply({ type: 'pass' }) }
export const end = (g: Game) => g.apply({ type: 'endTurn' })
export const ask = <K extends Prompt['kind']>(g: Game, kind: K) => { if (g.s.prompt.kind !== kind) throw new Error(`Se esperaba ${kind} y es ${JSON.stringify(g.s.prompt)}`); return g.s.prompt as Extract<Prompt, { kind: K }> }
