// Estadisticas: el resumen que se guarda de cada partida acabada y las cuentas que se hacen con ellos.
import type { Game } from './engine.ts'
import { type LogEntry, type PlayerId, baseId } from './types.ts'

export type Mode = 'adaptativo' | 'sencillo' | 'yo' | 'online'
/** Lo que hizo un jugador. "deck" va vacio si no se sabe (el rival online). "cards": veces que uso cada carta; "main": copias de cada una en su mazo, si se saben. */
export interface Side {
  name: string; bot: boolean; deck: string; leader: string; redraw: boolean; turns: number; attacks: number; leaderAttacks: number; hits: number; top: number
  damage: number; kos: number; blocks: number; counters: number; counterPower: number; events: number; effects: number; triggers: number; deploys: number; don: number; draws: number; heals: number; life: number
  cards: Record<string, number>; main?: Record<string, number>
}
/** "at": cuando acabo; "ms": cuanto duro, si se vio entera; "hit": quien hizo el primer dano. */
export interface Match { id: string; at: number; ms?: number; mode: Mode; turns: number; first: PlayerId; winner: PlayerId; reason: string; hit?: PlayerId; sides: [Side, Side] }

export function summarize(g: Game, o: { id: string; at: number; ms?: number; mode: Mode; names: readonly string[]; decks: readonly string[]; lists: readonly (string[] | undefined)[]; bot?: PlayerId }): Match {
  const { s, db } = g
  const side = (p: PlayerId): Side => {
    const mine = s.log.filter((l) => l.p === p), all = (...e: string[]) => mine.filter((l) => e.includes(l.e)), sum = (l: LogEntry[]) => l.reduce((n, x) => n + (x.a ?? 0), 0)
    const attacks = all('Attack'), combats = all('CombatResult'), cards: Record<string, number> = {}
    for (const l of all('Deploy', 'ActivateEvent', 'Counter')) if (l.src) cards[l.src] = (cards[l.src] ?? 0) + 1
    const main = o.lists[p]?.reduce<Record<string, number>>((n, k) => { const id = baseId(k); n[id] = (n[id] ?? 0) + 1; return n }, {})
    const foe = (e: string) => s.log.filter((l) => l.p !== p && l.e === e && !l.b).length
    return {
      name: o.names[p], bot: o.bot === p, deck: o.decks[p], leader: g.card(s.players[p].leader).id, redraw: all('Mulligan').length > 0, turns: all('StartTurn').length,
      attacks: attacks.length, leaderAttacks: attacks.filter((l) => db[l.tgt!]?.type === 'Leader').length, hits: combats.filter((l) => l.a! >= l.b!).length, top: Math.max(0, ...combats.map((l) => l.a!)),
      damage: foe('LeaderHit'), kos: foe('Destroyed'), blocks: all('Blocker').length, counters: all('Counter').length, counterPower: sum(all('Counter')), events: all('ActivateEvent').length, effects: all('Activate').length,
      triggers: all('UseTrigger').length, deploys: all('Deploy').length, don: all('AttachDon').length, draws: sum(all('Draw')), heals: sum(all('Heal')), life: s.players[p].life.length, cards, main,
    }
  }
  const hurt = s.log.find((l) => l.e === 'LeaderHit' && !l.b)
  return { id: o.id, at: o.at, ms: o.ms, mode: o.mode, turns: s.turn, first: s.first, winner: s.winner!, reason: s.reason ?? '', hit: hurt && ((1 - hurt.p) as PlayerId), sides: [side(0), side(1)] }
}

/** Una linea por partida, de la mas vieja a la mas nueva. Si se repite (deshacer el final, o los dos jugadores en el mismo PC) vale la ultima, sin perder lo que solo sabia la otra. */
export function merge(list: Match[]): Match[] {
  const out = new Map<string, Match>()
  for (const m of list) {
    const old = out.get(m.id)
    out.set(m.id, old ? { ...m, at: old.at, ms: m.ms ?? old.ms, sides: m.sides.map((x, p) => ({ ...x, deck: x.deck || old.sides[p].deck, main: x.main ?? old.sides[p].main })) as [Side, Side] } : m)
  }
  return [...out.values()].sort((a, b) => a.at - b.at)
}

/** Una partida vista por uno de los dos. */
export interface Row { m: Match; me: Side; foe: Side; won: boolean; first: boolean; hit?: boolean }
export const rowsOf = (list: Match[]): Row[] => list.flatMap((m) => ([0, 1] as const).map((p): Row => ({ m, me: m.sides[p], foe: m.sides[1 - p], won: m.winner === p, first: m.first === p, hit: m.hit === undefined ? undefined : m.hit === p })))
export const flip = (r: Row): Row => ({ m: r.m, me: r.foe, foe: r.me, won: !r.won, first: !r.first, hit: r.hit === undefined ? undefined : !r.hit })

/** Las abandonadas van aparte: no son ni victoria ni derrota. "winner" es quien se quedo. */
export const abandoned = (r: Row) => r.m.reason === 'abandono'

export interface Rate { n: number; wins: number }
export const rate = (rows: Row[]): Rate => ({ n: rows.length, wins: rows.filter((r) => r.won).length })
/** Partidas agrupadas, con el grupo mas jugado primero. */
export function group(rows: Row[], key: (r: Row) => string): [string, Row[]][] {
  const out = new Map<string, Row[]>()
  for (const r of rows) { const k = key(r), l = out.get(k); if (l) l.push(r); else out.set(k, [r]) }
  return [...out].sort((a, b) => b[1].length - a[1].length)
}

/** Racha de ahora (negativa si es de derrotas) y las mejores. */
export function streaks(rows: Row[]) {
  let now = 0, best = 0, worst = 0
  for (const { won } of rows) { now = won ? Math.max(now, 0) + 1 : Math.min(now, 0) - 1; best = Math.max(best, now); worst = Math.min(worst, now) }
  return { now, best, worst: -worst }
}

/** Media de "num" por partida o, con "den", por cada unidad de "den". Sin datos, undefined. */
export interface Metric { label: string; num: (r: Row) => number; den?: (r: Row) => number; as?: '%' | 'min' }
export function mean(rows: Row[], { num, den = () => 1 }: Metric): number | undefined {
  const d = rows.reduce((n, r) => n + den(r), 0)
  return d ? rows.reduce((n, r) => n + num(r), 0) / d : undefined
}

export interface CardUse extends Rate { id: string; uses: number }
/** "n" y "wins": partidas en las que se uso la carta. */
export function cardUse(rows: Row[]): CardUse[] {
  const out = new Map<string, CardUse>()
  for (const r of rows) for (const [id, uses] of Object.entries(r.me.cards)) {
    const c = out.get(id) ?? { id, uses: 0, n: 0, wins: 0 }
    c.uses += uses; c.n++; if (r.won) c.wins++; out.set(id, c)
  }
  return [...out.values()].sort((a, b) => b.uses - a.uses)
}

/** Una carta en las partidas en las que iba en el mazo: "had" son todas esas y "used" las que la usaron. Las que no guardaron la lista no cuentan. */
export function cardIn(rows: Row[], id: string) {
  const had = rows.filter((r) => r.me.main?.[id]), used = had.filter((r) => r.me.cards[id])
  return { had: rate(had), used: rate(used), uses: used.reduce((n, r) => n + r.me.cards[id], 0) }
}

/** Porcentaje de victorias de las ultimas "span" partidas, en cada momento. */
export const trend = (rows: Row[], span = 10) => rows.map((_, i) => { const { n, wins } = rate(rows.slice(Math.max(0, i + 1 - span), i + 1)); return wins / n })
