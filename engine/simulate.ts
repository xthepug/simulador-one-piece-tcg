// Partidas al azar entre todos los mazos comprobando que el estado nunca se corrompe. Uso: npm run simulate -- 1000 [semilla inicial] [todas: mazos al azar con cualquier carta jugable]
import { Game, MAX_CHARS, deckErrors, unsupported } from './engine.ts'
import { allDecks, db } from './load.ts'
import type { Action, PlayerId } from './types.ts'

export function checkState(g: Game) {
  for (const p of [0, 1] as PlayerId[]) {
    const x = g.s.players[p]
    const zones = { deck: x.deck, hand: x.hand, life: x.life, trash: x.trash, field: g.field(p) }
    let total = 0
    for (const [zone, list] of Object.entries(zones)) for (const u of list) {
      total++
      if (g.inst(u).zone !== zone || g.inst(u).owner !== p) throw new Error(`Carta ${g.inst(u).id} mal colocada en ${zone}`)
    }
    total += g.s.cards.filter((c) => c.owner === p && c.zone === 'resolving').length
    if (total !== 51 || new Set(Object.values(zones).flat()).size !== Object.values(zones).flat().length) throw new Error(`Jugador ${p} tiene ${total} cartas`)
    if (g.donTotal(p) + x.don.deck !== (g.card(x.leader).id === 'OP15-058' ? 6 : 10) || Math.min(x.don.deck, x.don.active, x.don.rested, ...g.field(p).map((u) => g.inst(u).don)) < 0) throw new Error(`Jugador ${p} tiene ${g.donTotal(p)} DON!! en juego y ${x.don.deck} en el mazo`)
    if (x.chars.length > MAX_CHARS) throw new Error('Mas de 5 personajes')
  }
  if (g.s.prompt.kind === 'main' && (g.s.stack.length || g.s.battle || g.s.look.length)) throw new Error(`Turno normal con algo a medias: ${g.s.stack.length} tareas, ${g.s.look.length} cartas miradas`)
}

export const pairing = (seed: number) => [allDecks[(seed * 7) % allDecks.length], allDecks[(seed * 7 + 1 + (Math.floor(seed / allDecks.length) * 5) % (allDecks.length - 1)) % allDecks.length]] as const

const playable = Object.values(db).filter((c) => !unsupported(c).length), leaders = playable.filter((c) => c.type === 'Leader')
const pools: Record<string, typeof playable> = {}
/** Mazo legal al azar con cualquier carta que el motor admita. */
export function randomDeck(seed: number) {
  let r = seed * 48271 + 11
  const next = (n: number) => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 12) % n }
  const leader = leaders[seed % leaders.length].id, pool = [...(pools[leader] ??= playable.filter((c) => c.type !== 'Leader' && !deckErrors({ leader, main: [c.id] }, db).some((e) => e.startsWith(c.id))))]
  const main: string[] = []
  while (main.length < 50 && pool.length) { const [c] = pool.splice(next(pool.length), 1); for (let i = 0; i < 2 && main.length < 50; i++) main.push(c.id) }
  return { name: `azar ${leader}`, deck: { leader, main } }
}

export function randomGame(seed: number, check = true, [a, b] = pairing(seed)): { g: Game; actions: Action[] } {
  const g = Game.create(db, [a.deck, b.deck], seed, (seed >> 1) % 2 as PlayerId)
  let r = seed * 7919 + 1
  const actions: Action[] = []
  while (g.s.winner === null) {
    const legal = g.legal()
    if (!legal.length) throw new Error(`Sin acciones en ${g.s.prompt.kind}`)
    if (actions.length > 5000) throw new Error('Partida sin fin')
    r = (Math.imul(r, 1103515245) + 12345) >>> 0
    // Terminar turno pesa menos, para que haya partida.
    const pool = legal.length > 1 && (r >>> 8) % 8 ? legal.filter((x) => x.type !== 'endTurn') : legal
    const x = pool[(r >>> 16) % pool.length]
    actions.push(x)
    try { g.apply(x); if (check) checkState(g) } catch (e) { throw new Error(`${(e as Error).message} [${a.name} - ${b.name}, turno ${g.s.turn}, ${JSON.stringify(x)}, ultimas: ${g.s.log.slice(-4).map((l) => `${l.e} ${l.src ?? ''}`).join(', ')}]`, { cause: e }) }
  }
  return { g, actions }
}

if (process.argv[1]?.endsWith('simulate.ts')) {
  const n = Number(process.argv[2] ?? 1000), from = Number(process.argv[3] ?? 1), t0 = performance.now()
  const reasons: Record<string, number> = {}, any = process.argv[4] === 'todas', used = new Set<string>(), errors: Record<string, number> = {}
  let turns = 0
  for (let seed = from; seed < from + n; seed++) {
    try {
      const { g } = any ? randomGame(seed, true, [randomDeck(seed * 2), randomDeck(seed * 2 + 1)]) : randomGame(seed)
      reasons[g.s.reason!] = (reasons[g.s.reason!] ?? 0) + 1; turns += g.s.turn
      for (const l of g.s.log) if (l.src) used.add(l.src)
    } catch (e) { const m = (e as Error).message, k = m.replace(/\d+/g, '#').slice(0, 60); errors[k] = (errors[k] ?? 0) + 1; if (errors[k] <= 2) console.error(`SEMILLA ${seed}: ${m}\n${((e as Error).cause as Error)?.stack?.split('\n').slice(1, 6).join('\n')}`); process.exitCode = 1 }
  }
  const all = any ? new Set(playable.map((c) => c.id)) : new Set(allDecks.flatMap((d) => [d.deck.leader, ...d.deck.main]))
  console.log(`${n} partidas en ${((performance.now() - t0) / 1000).toFixed(1)} s, media ${(turns / n).toFixed(1)} turnos,`, reasons, `errores ${Object.values(errors).reduce((x, y) => x + y, 0)}, cartas vistas ${[...all].filter((i) => used.has(i)).length}/${all.size}`)
  if (process.argv[4] === 'sinver') console.log('sin ver:', [...all].filter((i) => !used.has(i)).join(' '))
}
