// Composicion de un mazo y sugerencias. Los papeles de cada carta salen de su texto oficial.
import { deckErrors } from './engine.ts'
import { type Row, cardIn, rate } from './stats.ts'
import { type Card, type CardDb, type Deck, baseId } from './types.ts'

const has = (r: RegExp) => (c: Card) => r.test(c.text ?? '')
/** La palabra clave suelta, al empezar una frase: "gains [Blocker]" o "cannot activate [Blocker]" no cuentan. */
const own = (k: string) => has(new RegExp(`(^|[.)\\]]\\s*)\\[${k}`))
const gains = (k: string) => (c: Card) => !own(k)(c) && has(new RegExp(`\\bgains? [^.]*\\[${k}`))(c)
const isChar = (c: Card) => c.type === 'Character'

export const ROLES = {
  blocker: ['Con Blocker', own('Blocker\\]')], gainBlocker: ['Ganan o dan Blocker', gains('Blocker\\]')],
  c1: ['Counter de 1000', (c) => isChar(c) && c.counter === 1000], c2: ['Counter de 2000', (c) => isChar(c) && c.counter === 2000], c0: ['Personajes sin counter', (c) => isChar(c) && !c.counter], cEvent: ['Eventos de Counter', (c) => c.type === 'Event' && has(/\[Counter\]/)(c)],
  rush: ['Con Rush o que lo ganan', (c) => own('Rush')(c) || gains('Rush')(c)], double: ['Double Attack, propio o ganado', (c) => own('Double Attack')(c) || gains('Double Attack')(c)], banish: ['Banish, propio o ganado', (c) => own('Banish')(c) || gains('Banish')(c)],
  cards: ['Roban o buscan cartas', has(/(^|[^\w])[Dd]raw \d|[^.]*\band add (it|them|up to \d[^.]*) to your hand/)],
  removal: ['Quitan cartas al rival', has(/(K\.O\.|[Rr]eturn|[Pp]lace|[Tt]rash) (up to )?(a total of )?(\d+|all|any number)( of)? (your opponent's (?!hand|Life|deck|trash|DON)[^.:]{0,45}?(Characters?|Stages?)|((rested|active) )?Characters?\b(?! cards?| to your hand))|opponent (returns|places|trashes) \d+ of their Characters/)],
  weaken: ['Bajan poder o coste al rival', has(/(opponent's|(up to \d+|all) (rested )?Characters?)[^.:]*?[−-]\d+ (power|cost)|[−-]\d+ (power|cost)[^.:]*opponent's Characters?/)], ramp: ['Añaden DON!!', has(/[Aa]dd up to \d+ DON!! cards? from your DON!! deck/)],
  onPlay: ['Con efecto al jugarlas', own('On Play\\]')], trigger: ['Con Trigger', (c) => !!c.trigger?.trim()], cheap: ['Coste 2 o menos', (c) => (c.cost ?? 0) <= 2], big: ['Coste 7 o más', (c) => (c.cost ?? 0) >= 7],
} satisfies Record<string, [string, (c: Card) => boolean]>
export type Role = keyof typeof ROLES
export const isRole = (r: Role, c: Card) => ROLES[r][1](c)

/** Probabilidad de tener al menos una de "n" cartas en una mano inicial de 5. */
export const inHand = (n: number, size: number) => { if (!n) return 0; let none = 1; for (let i = 0; i < 5; i++) none *= Math.max(0, size - n - i) / Math.max(1, size - i); return 1 - none }

export function composition(deck: Deck, db: CardDb) {
  const main = deck.main.map((k) => db[baseId(k)]).filter(Boolean), n = main.length, avg = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
  const count = (keys: (c: Card) => string[]) => { const m = new Map<string, number>(); for (const c of main) for (const k of keys(c)) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]) }
  return {
    main, n, curve: Array.from({ length: 11 }, (_, i) => main.filter((c) => Math.min(c.cost ?? 0, 10) === i).length), avgCost: avg(main.map((c) => c.cost ?? 0)), avgPower: avg(main.filter(isChar).map((c) => c.power)), counterPower: main.filter(isChar).reduce((t, c) => t + c.counter, 0),
    roles: (Object.keys(ROLES) as Role[]).map((role) => { const l = main.filter((c) => isRole(role, c)); return { role, n: l.length, names: [...new Set(l.map((c) => c.name))] } }),
    kinds: count((c) => [c.type]), colors: count((c) => c.colors), types: count((c) => c.types ?? []), attributes: count((c) => (isChar(c) ? c.attributes ?? [] : [])),
  }
}

/** Cuanto encaja una carta con el mazo; undefined si pide un lider que no es el tuyo. */
function fit(c: Card, leader: Card, share: Map<string, number>, inDeck: Set<string>, names: Set<string>): number | undefined {
  const text = c.text ?? ''
  if (/Leader is multicolored/.test(text) && leader.colors.length < 2) return
  for (const [, list] of text.matchAll(/Leader (?:has|is) (?:the |a )?((?:[{[<][^}\]>]+[}\]>](?: type| attribute)?(?:,? (?:or|and) |, )?)+)/g)) {
    const asked = [...list.matchAll(/[{[<]([^}\]>]+)[}\]>]/g)].map((m) => m[1])
    if (!asked.some((a) => a === leader.name || leader.types?.includes(a) || leader.attributes?.includes(a))) return
  }
  for (const [, part] of text.matchAll(/Leader's type includes "([^"]+)"/g)) if (!leader.types?.some((t) => t.includes(part))) return
  let score = 4 * Math.max(0, ...(c.types ?? []).map((t) => share.get(t) ?? 0))
  const types = [...text.matchAll(/\{([^}]+)\}/g)].map((m) => share.get(m[1]) ?? 0), cards = [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).filter((x) => names.has(x) && x !== c.name)
  // Un efecto que pide tipos o cartas que no llevas no hace nada.
  if (types.length) score += Math.max(...types) < 0.15 ? -3 : 2 * Math.max(...types)
  if (cards.length) score += cards.some((x) => inDeck.has(x)) ? 1 : -2
  return score + c.counter / 2000 + (Object.keys(ROLES) as Role[]).filter((r) => ['blocker', 'rush', 'cards', 'removal', 'double', 'trigger'].includes(r) && isRole(r, c)).length * 0.4 + (text ? 0 : -1)
}

export interface Pick { id: string; have: number; why: string }
export interface Tip { kind: 'falta' | 'sobra' | 'bien' | 'juego'; text: string; picks?: Pick[] }
export interface Advice { tips: Tip[]; cuts: Pick[]; fits: Pick[] }

/** Minimos orientativos de un mazo equilibrado de 50 cartas. */
const WANT: { roles: Role[]; min: number; text: string }[] = [
  { roles: ['c2'], min: 8, text: 'con counter de 2000 (lo que mejor para los ataques)' }, { roles: ['blocker', 'gainBlocker'], min: 4, text: 'con Blocker' }, { roles: ['cheap'], min: 12, text: 'de coste 2 o menos, para los primeros turnos' },
  { roles: ['cards'], min: 8, text: 'para robar o buscar, y así no quedarte sin mano' }, { roles: ['removal'], min: 6, text: 'para quitar personajes al rival' }, { roles: ['big'], min: 3, text: 'de coste 7 o más, para cerrar la partida' },
]
const PICKS = 6, FITS = 12
/** Partidas que hacen falta para sacar conclusiones de tus resultados, y de una carta concreta. */
export const PLAYED = 8, CARD_PLAYED = 4
const cards = (n: number) => `${n} ${n === 1 ? 'carta' : 'cartas'}`, pct = (x: number) => `${Math.round(x * 100)} %`

/** "rows": tus partidas con este mazo. */
export function advise(deck: Deck, db: CardDb, rows: Row[]): Advice {
  const leader = db[baseId(deck.leader)], comp = composition(deck, db), { main, n } = comp, tips: Tip[] = []
  const have = new Map<string, number>(); for (const c of main) have.set(c.id, (have.get(c.id) ?? 0) + 1)
  const share = new Map(comp.types.map(([t, k]) => [t, k / Math.max(1, n)])); for (const t of leader.types ?? []) share.set(t, Math.max(share.get(t) ?? 0, 0.5))
  const inDeck = new Set([leader.name, ...main.map((c) => c.name)]), all = Object.values(db), names = new Set(all.map((c) => c.name))
  const scored = (list: Card[]) => list.flatMap((c) => { const k = fit(c, leader, share, inDeck, names); return k === undefined ? [] : [{ c, k }] }).sort((a, b) => b.k - a.k || (a.c.id < b.c.id ? 1 : -1))
  const mine = new Map(scored([...new Set(main)]).map(({ c, k }) => [c.id, k]))
  const cuts = [...have].flatMap(([id, k]): (Pick & { bad: number })[] => {
    const c = db[id], score = mine.get(id), { had, used } = cardIn(rows, id), enough = had.n >= PLAYED, avg = had.wins / had.n, wr = used.wins / used.n
    if (score === undefined) return [{ id, have: k, bad: 9, why: 'su efecto pide otro líder' }]
    if (enough && k >= 2 && used.n <= had.n * 0.1) return [{ id, have: k, bad: 6, why: `solo la has usado en ${used.n} de ${had.n} partidas` }]
    if (enough && used.n >= CARD_PLAYED && wr <= avg - 0.15) return [{ id, have: k, bad: 5 + avg - wr, why: `cuando la usas ganas el ${pct(wr)}, y tu media es ${pct(avg)}` }]
    if (score < 0) return [{ id, have: k, bad: 2 - score, why: 'su efecto pide cartas o tipos que casi no llevas' }]
    if (isChar(c) && !c.counter && !c.text) return [{ id, have: k, bad: 1, why: 'no tiene efecto ni counter' }]
    return []
  }).sort((a, b) => b.bad - a.bad).slice(0, 8).map(({ bad: _, ...x }) => x), cut = new Set(cuts.map((c) => c.id))
  const pool = scored(all.filter((c) => c.type !== 'Leader' && !cut.has(c.id) && (have.get(c.id) ?? 0) < 4 && c.colors.some((x) => leader.colors.includes(x)) && !deckErrors({ leader: leader.id, main: [c.id] }, db).some((e) => e.startsWith(`${c.id}:`))))
  const top = [...share].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const why = (c: Card, skip: Role[] = []) => {
    const type = top.find((t) => c.types?.includes(t) && share.get(t)! >= 0.15), roles = (['blocker', 'gainBlocker', 'c2', 'cEvent', 'rush', 'double', 'cards', 'removal', 'weaken', 'ramp'] as Role[]).filter((r) => !skip.includes(r) && isRole(r, c)).slice(0, 2).map((r) => ROLES[r][0][0].toLowerCase() + ROLES[r][0].slice(1))
    return [type && `tipo ${type}`, `coste ${c.cost ?? 0}`, ...roles].filter(Boolean).join(' · ')
  }
  const used = new Set<string>(), take = (test: (c: Card) => boolean, max: number, skip?: Role[]) => {
    const out: Pick[] = [], seen = new Set<string>()
    for (const { c } of pool) if (out.length < max && !used.has(c.id) && !seen.has(c.name) && test(c)) { used.add(c.id); seen.add(c.name); out.push({ id: c.id, have: have.get(c.id) ?? 0, why: why(c, skip) }) }
    return out
  }

  if (n < 50) tips.push({ kind: 'falta', text: `Al mazo le ${n === 49 ? 'falta' : 'faltan'} ${cards(50 - n)} para poder jugarlo.` })
  for (const { roles, min, text } of WANT) {
    const test = (c: Card) => roles.some((r) => isRole(r, c)), k = main.filter(test).length
    if (k < min) tips.push({ kind: 'falta', text: `Llevas ${cards(k)} ${text}. Lo habitual es tener ${min} o más.`, picks: take(test, PICKS, roles) })
    else tips.push({ kind: 'bien', text: `Llevas ${cards(k)} ${text}.` })
  }
  const zero = main.filter((c) => isRole('c0', c)).length, big = main.filter((c) => isRole('big', c)).length, events = main.filter((c) => c.type === 'Event').length
  if (zero > 14) tips.push({ kind: 'sobra', text: `Llevas ${zero} personajes sin counter: en la mano no te ayudan a defenderte.` })
  if (big > 12) tips.push({ kind: 'sobra', text: `Llevas ${big} cartas de coste 7 o más: es fácil que se te atasque la mano al principio.` })
  if (events > 16) tips.push({ kind: 'sobra', text: `Llevas ${events} eventos: puede que te falten personajes para atacar.` })

  if (rows.length >= PLAYED) {
    const a = rate(rows.filter((r) => r.first)), b = rate(rows.filter((r) => !r.first)), lost = rows.filter((r) => !r.won), quick = lost.filter((r) => r.m.turns <= 10).length
    if (a.n >= 4 && b.n >= 4 && Math.abs(a.wins / a.n - b.wins / b.n) >= 0.25) { const f = a.wins / a.n > b.wins / b.n; tips.push({ kind: 'juego', text: `Ganas bastante más ${f ? 'empezando' : 'yendo segundo'} (${pct(f ? a.wins / a.n : b.wins / b.n)} contra ${pct(f ? b.wins / b.n : a.wins / a.n)}). Si puedes elegir, ya sabes.` }) }
    if (lost.length >= 4 && quick / lost.length >= 0.5) tips.push({ kind: 'juego', text: `${quick} de tus ${lost.length} derrotas llegan en 10 turnos o menos: más counters, Blockers y cartas baratas te ayudarían a aguantar.` })
    const def = (l: Row[]) => l.reduce((t, r) => t + r.me.counters + r.me.blocks, 0) / l.length, won = rows.filter((r) => r.won)
    if (won.length >= 4 && lost.length >= 4 && def(won) >= def(lost) * 1.4) tips.push({ kind: 'juego', text: 'Cuando ganas te defiendes mucho más (counters y bloqueos) que cuando pierdes. Guarda más cartas para defender.' })
  }

  return { tips, cuts, fits: take(() => true, FITS) }
}
