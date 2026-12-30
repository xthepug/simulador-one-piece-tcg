// Bot sencillo: prueba cada jugada en una copia de la partida y se queda con la que deja mejor mesa, con algo de error a proposito.
// Solo usa lo que veria un jugador: ver mask().
import { Game, MAX_CHARS, copyState, other } from './engine.ts'
import type { Action, PlayerId } from './types.ts'

export type Rand = () => number
/** Como plantea la partida: cuanto valen sus propias vidas (1 = lo normal) y cuanto le resta a un personaje quedar girado. */
export interface Plan { life: number; exposed: number }
const NORMAL: Plan = { life: 1, exposed: 0.12 }
/** Personaje sin efecto y con 1000 de counter: ocupa el sitio de cada carta oculta del rival. */
const BLANK = 'ST01-003'
const LIFE = [0, 4.5, 8, 11.3, 14.4, 17.4], CARD = 1.6
const LOST = 1000
/** Copias que puede probar por jugada antes de resolver el resto por reglas: evita pausas largas. */
const TRIES = 300
let tries = 0
let style = NORMAL, thinker: PlayerId | undefined

/** Copia sin informacion oculta: las cartas del rival que no se ven pasan a ser una cualquiera, y las propias sin ver se barajan. */
export function mask(g: Game, me: PlayerId, rand: Rand): Game {
  const { s } = g, m = new Game(g.db, copyState({ ...s, log: [] })), foe = other(me)
  m.s.rng = Math.floor(rand() * 2 ** 32)
  // Las que tienen un efecto a medias ya se han ensenado.
  const known = new Set([...s.look, ...[...s.stack, ...s.delayed, s.prompt].flatMap((x) => [...('src' in x ? [x.src] : []), ...('uid' in x ? [x.uid] : [])])])
  const seen = (u: number) => known.has(u) || (s.cards[u].zone === 'life' && s.cards[u].faceUp)
  for (const zone of ['hand', 'deck', 'life'] as const) for (const u of s.players[foe][zone]) if (!seen(u)) m.inst(u).id = BLANK
  const mine = [...s.players[me].deck, ...s.players[me].life].filter((u) => !seen(u)), ids = mine.map((u) => s.cards[u].id).sort()
  for (const u of mine) m.inst(u).id = ids.splice(Math.floor(rand() * ids.length), 1)[0]
  return m
}

// ---------- Valorar la mesa ----------

const life = (n: number) => LIFE[n] ?? LIFE[5] + (n - 5) * 2.5
const inHand = (g: Game, u: number) => CARD - 0.2 + g.counter(u) / 5000 + (g.card(u).cost ?? 0) * 0.03
function onField(g: Game, u: number): number {
  const c = g.card(u)
  if (c.type === 'Stage') return 2 + (c.cost ?? 0) * 0.3
  return 0.6 + (c.cost ?? 0) * 0.7 + c.power / 4000 + (g.has(u, 'Blocker') ? 0.8 : 0)
}
function side(g: Game, p: PlayerId, plan = NORMAL): number {
  const x = g.s.players[p]
  let v = life(x.life.length) * plan.life + x.don.active * 0.25 + g.donTotal(p) * 0.35 + (x.stage === null ? 0 : onField(g, x.stage)) + Math.min(x.deck.length, 6) * 0.2
  for (const u of x.hand) v += inHand(g, u)
  for (const u of [x.leader, ...x.chars]) v += g.inst(u).don * 0.25
  // Girado queda expuesto y no bloquea.
  for (const u of x.chars) v += onField(g, u) * (g.inst(u).rested ? 1 - plan.exposed : 1) + (g.power(u) - g.card(u).power - g.inst(u).don * 1000) / 10000
  return v
}
function score(g: Game, me: PlayerId): number {
  if (g.s.winner !== null) return g.s.winner === me ? LOST : -LOST
  return side(g, me, style) - side(g, other(me))
}
/** Ventaja en la mesa, contando solo lo que se ve. */
export const lead = (g: Game, me: PlayerId) => side(g, me) - side(g, other(me))

// ---------- Respuestas rapidas, por reglas ----------

const worth = (g: Game, u: number) => (g.inst(u).zone === 'field' ? onField(g, u) : inHand(g, u) + (g.card(u).cost ?? 0) * 0.3)

/** Lo que cuesta perder este combate. */
function atStake(g: Game): number {
  const { target } = g.s.battle!, n = g.s.players[g.inst(target).owner].life.length
  if (g.card(target).type !== 'Leader') return onField(g, target)
  return n ? (life(n) - life(n - 1)) * (g.inst(target).owner === thinker ? style.life : 1) - CARD : LOST
}
/** Personajes de la mano que hacen falta para aguantar, si compensa gastarlos. */
function counters(g: Game, legal: Action[]): Action | undefined {
  const { attacker, target } = g.s.battle!, need = g.power(attacker) - g.power(target)
  if (need < 0) return
  const use = legal.flatMap((a) => (a.type === 'counter' && g.card(a.uid).type !== 'Event' ? [a.uid] : [])).sort((a, b) => g.counter(b) - g.counter(a) || inHand(g, a) - inHand(g, b))
  const set: number[] = []
  for (let sum = 0; sum <= need; sum += g.counter(set.at(-1)!)) { if (!use.length) return; const left = need - sum; set.push(use.splice(Math.max(0, use.findLastIndex((u) => g.counter(u) > left)), 1)[0]) }
  if (set.reduce((n, u) => n + inHand(g, u), 0) < atStake(g)) return { type: 'counter', uid: set[0] }
}
function quick(g: Game, rand: Rand): Action {
  const pr = g.s.prompt, legal = g.legal(), me = pr.player
  switch (pr.kind) {
    case 'counter': return counters(g, legal) ?? { type: 'pass' }
    case 'block': {
      const b = legal.flatMap((a) => (a.type === 'block' && a.uid !== null ? [a.uid] : [])).sort((x, y) => onField(g, x) - onField(g, y))[0]
      return { type: 'block', uid: b !== undefined && g.power(g.s.battle!.attacker) >= g.power(g.s.battle!.target) && onField(g, b) < atStake(g) + 2 ? b : null }
    }
    case 'replace': return { type: 'replace', uid: [...g.s.players[me].chars].sort((a, b) => onField(g, a) - onField(g, b))[0] }
    case 'choose': {
      // Del rival, lo mejor; de lo propio, lo que menos duela.
      const by = [...pr.from].sort((a, b) => worth(g, a) - worth(g, b)), foe = by.filter((u) => g.inst(u).owner !== me).reverse()
      const a: Action = { type: 'choose', uids: [...foe, ...by.filter((u) => g.inst(u).owner === me)].slice(0, Math.max(pr.min, foe.length ? pr.max : Math.min(1, pr.max))) }
      return g.allowed(a) ? a : legal.at(-1)!
    }
    case 'don': return legal.find((a) => a.type === 'don' && a.from === 'rested') ?? legal[0]
    case 'main': return { type: 'endTurn' }
    default: return legal[pr.kind === 'option' && pr.what === 'choice' ? Math.floor(rand() * legal.length) : 0]
  }
}

// ---------- Elegir probando ----------

/** Sigue la copia hasta que no quede nada a medias. */
function settle(g: Game, me: PlayerId, depth: number, rand: Rand): Game {
  for (let i = 0; i < 60 && g.s.prompt.kind !== 'main' && g.s.prompt.kind !== 'over'; i++) g.apply(depth > 0 && tries < TRIES && g.s.prompt.player === me ? best(g, me, depth - 1, 5, 0, rand) : quick(g, rand))
  return g
}

/** Jugadas que merece la pena probar. En el turno, dar DON!! solo cuenta junto al ataque para el que se da. */
function plans(g: Game, max: number): Action[][] {
  const pr = g.s.prompt, legal = g.legal(), me = g.s.players[pr.player]
  if (pr.kind === 'main') return legal.flatMap((a): Action[][] => {
    if (a.type === 'endTurn' || a.type === 'attachDon') return []
    if (a.type !== 'attack') return [[a]]
    const least = Math.max(0, Math.ceil((g.power(a.target) - g.power(a.uid)) / 1000)), extra = g.card(a.target).type === 'Leader' ? [0, 1, 2] : [0, 1]
    return extra.filter((k) => least + k <= me.don.active).map((k) => [...Array<Action>(least + k).fill({ type: 'attachDon', uid: a.uid }), a])
  })
  if (pr.kind === 'choose' && legal.length > max) {
    const by = [...pr.from].sort((a, b) => worth(g, b) - worth(g, a)), sets = [[], ...by.map((u) => [u])]
    for (let n = Math.max(2, pr.min); n <= Math.min(pr.max, by.length); n++) sets.push(by.slice(0, n), by.slice(-n))
    const ok = sets.map((uids): Action => ({ type: 'choose', uids })).filter((a) => g.allowed(a))
    // Los de los extremos: el mejor y el peor son los que suelen importar.
    if (ok.length) return (ok.length <= max ? ok : [...ok.slice(0, Math.ceil(max / 2)), ...ok.slice(-Math.floor(max / 2))]).map((a) => [a])
  }
  return legal.slice(0, Math.max(max, 12)).map((a) => [a])
}

function best(g: Game, me: PlayerId, depth: number, max: number, noise: number, rand: Rand): Action {
  const pr = g.s.prompt
  if (pr.kind === 'order' || pr.kind === 'mulligan') return quick(g, rand)
  if (pr.kind === 'counter') { const c = counters(g, g.legal()); if (c) return c }
  const main = pr.kind === 'main', wobble = () => (rand() + rand() - 1) * noise
  // Terminar el turno vale lo que vale la mesa tal como esta: hay que mejorarla para seguir jugando.
  let top = main ? score(g, me) + 0.05 : -Infinity, pick: Action = main ? { type: 'endTurn' } : quick(g, rand)
  for (const plan of plans(g, max)) {
    tries++
    const t = g.clone()
    for (const a of plan) t.apply(a)
    const v = score(settle(t, me, depth, rand), me) + wobble()
    if (v > top) { top = v; pick = plan[0] }
  }
  return pick
}

/** Mano aceptable: algo que jugar en los tres primeros turnos. */
const keep = (g: Game, me: PlayerId) => g.s.players[me].hand.filter((u) => g.card(u).type === 'Character' && g.card(u).cost! <= 4).length >= 2

/** La jugada del bot para la decision que tiene delante. "noise": cuanto se equivoca al comparar jugadas (0 = nada). "plan": el que pide el rival que tiene delante. */
export function botAction(g: Game, rand: Rand = Math.random, noise = 2, plan = NORMAL): Action {
  const me = g.s.prompt.player
  if (g.s.prompt.kind === 'mulligan') return { type: 'mulligan', redraw: !keep(g, me) }
  tries = 0; style = plan; thinker = me
  return best(mask(g, me, rand), me, 1, 24, noise, rand)
}
