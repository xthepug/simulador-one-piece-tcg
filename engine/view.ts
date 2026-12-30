// Lo que puede saber cada jugador en una partida online.
import { type Game, copyState } from './engine.ts'
import type { Card, PlayerId, State } from './types.ts'

/** Ocupa el sitio de las cartas que no puedes ver. */
export const HIDDEN: Card = { id: '?', name: 'Carta oculta', type: 'Event', colors: [], power: 0, counter: 0, status: '' }

export const cleanName = (n: unknown) => String(n ?? '').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20)

/** Copia del estado sin la mano rival, los mazos, las vidas boca abajo, el azar ni lo que decide el otro. */
export function viewFor(g: Game, me: PlayerId): State {
  const s = copyState(g.s), pr = s.prompt, mine = pr.player === me || pr.kind === 'over'
  const seen = new Set(mine ? [...s.look, ...('uid' in pr ? [pr.uid] : [])] : [])
  const picks = new Set(mine && pr.kind === 'choose' ? pr.from : []) // conservan su numero para poder elegirlas
  for (const p of [0, 1] as PlayerId[]) {
    const pl = s.players[p], zones = ['hand', 'life', 'deck'] as const
    const secret = (u: number) => !seen.has(u) && (s.cards[u].zone === 'deck' || (s.cards[u].zone === 'life' && !s.cards[u].faceUp) || (s.cards[u].zone === 'hand' && p !== me))
    // Se renumeran en orden: si no, se podria seguir la pista a una carta ya vista cuando vuelve al mazo.
    const free = zones.flatMap((z) => pl[z]).filter((u) => secret(u) && !picks.has(u)).sort((a, b) => a - b)
    const next = zones.map((z) => pl[z].map((u) => ({ blank: secret(u), u: secret(u) && !picks.has(u) ? free.shift()! : u })))
    zones.forEach((zone, k) => {
      pl[zone] = next[k].map((x) => x.u)
      for (const { blank, u } of next[k]) if (blank) s.cards[u] = { uid: u, id: HIDDEN.id, owner: p, zone, rested: false, faceUp: false, don: 0, playedTurn: 0, mods: [], used: {} }
    })
  }
  const top = s.stack.at(-1)
  s.stack = mine && top?.t === 'effect' ? [{ t: 'effect', src: top.src, idx: top.idx, step: top.step, me: top.me, prev: [], all: [], did: top.did, confirmed: top.confirmed, don: top.don }] : []
  if (!mine) { s.look = []; s.prompt = { kind: 'main', player: pr.player } }
  return { ...s, rng: 0, delayed: [] }
}
