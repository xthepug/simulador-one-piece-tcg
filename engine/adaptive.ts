// Bot adaptativo: el sencillo, que ademas mira como ataca su rival para defenderse mejor y se equivoca menos cuanto mas lo ha visto.
// Aprende solo del registro publico de la partida, nunca de cartas ocultas.
import { type Plan, type Rand, botAction, lead } from './bot.ts'
import { type Game, other } from './engine.ts'
import type { Action, CardDb, LogEntry, PlayerId } from './types.ts'

/** Ataques del rival y cuantos fueron a personajes. Las partidas viejas pesan menos, asi que no son enteros. */
export interface Seen { attacks: number; chars: number }
export interface Profile { seen: Seen; level: number; games: number; wins: number; frozen: boolean }

export const EMPTY: Profile = { seen: { attacks: 0, chars: 0 }, level: 0.25, games: 0, wins: 0, frozen: false }
/** Techo del nivel: con el maximo todavia comete errores a proposito. */
export const MAX_LEVEL = 0.85
/** Lo mas que puede mejorar dentro de una partida, y cuanto cambia segun quien gane. */
const MATCH_GAIN = 0.35, STEP = 0.08
/** Peso maximo de una partida en el perfil, y lo que se conserva de lo anterior. */
const MATCH_WEIGHT = 10, KEEP = 0.8
/** Ventaja en la mesa a partir de la que afloja. */
const AHEAD = 6
/** Parte de los ataques que van a personajes en un juego normal, y cuantos ataques hay que ver para fiarse a medias. */
const NORMAL = 0.3, DOUBT = 3

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Lo que ha hecho el jugador "foe", sacado del registro. */
export function observe(db: CardDb, log: LogEntry[], foe: PlayerId): Seen {
  const hits = log.filter((l) => l.e === 'Attack' && l.p === foe && l.tgt)
  return { attacks: hits.length, chars: hits.filter((l) => db[l.tgt!].type !== 'Leader').length }
}
const join = (a: Seen, b: Seen, keep = 1, k = 1): Seen => ({ attacks: a.attacks * keep + b.attacks * k, chars: a.chars * keep + b.chars * k })

/** De 0 (reparte sus ataques) a 1 (va siempre a por el lider). */
export const rush = (s: Seen) => clamp(1 - (s.chars + NORMAL * DOUBT) / (s.attacks + DOUBT) / NORMAL, 0, 1)
/** Contra quien va a por el lider: sus vidas valen mas y puede girar personajes sin miedo. Valores medidos con partidas entre bots. */
export const planFor = (s: Seen): Plan => ({ life: 1 + 0.8 * rush(s), exposed: 0.12 * (1 - rush(s)) })

/** Nivel de ahora mismo, entre 0 y MAX_LEVEL: sube con los ataques tuyos que ve y baja si va ganando de largo. */
export function levelNow(g: Game, me: PlayerId, p: Profile): number {
  const gain = p.frozen ? 0 : Math.min(MATCH_GAIN, observe(g.db, g.s.log, other(me)).attacks * 0.03)
  return clamp(p.level + gain - clamp((lead(g, me) - AHEAD) / 20, 0, 0.4), 0, MAX_LEVEL)
}
/** Error al comparar jugadas: el sencillo usa 2 y sin errores es 0. Aqui nunca baja de 0,5. */
export const noiseAt = (level: number) => 2.2 - level * 2

export function adaptiveAction(g: Game, p: Profile, rand: Rand = Math.random): Action {
  const me = g.s.prompt.player, seen = p.frozen ? p.seen : join(p.seen, observe(g.db, g.s.log, other(me)))
  return botAction(g, rand, noiseAt(levelNow(g, me, p)), planFor(seen))
}

/** Perfil despues de una partida acabada: el nivel busca que las partidas esten igualadas. */
export function learn(p: Profile, g: Game, me: PlayerId): Profile {
  if (p.frozen || g.s.winner === null) return p
  const won = g.s.winner === me, now = observe(g.db, g.s.log, other(me))
  return { ...p, seen: join(p.seen, now, KEEP, Math.min(1, MATCH_WEIGHT / (now.attacks || 1))), level: clamp(p.level + (won ? -STEP : STEP), 0, 0.6), games: p.games + 1, wins: p.wins + (won ? 0 : 1) }
}
