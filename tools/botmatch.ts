// Mide a los bots. Uso: node tools/botmatch.ts partidas [semilla] [azar | espejo | adaptativo | serie | techo] [error] [todas]
// "azar": el sencillo contra quien juega al azar. "espejo": el sencillo contra si mismo sin errores a proposito.
// El adaptativo contra el sencillo: "adaptativo" empieza sin perfil cada partida; "serie" lo conserva. "techo": el adaptativo a tope contra el sencillo sin errores.
import { EMPTY, adaptiveAction, learn } from '../engine/adaptive.ts'
import { botAction } from '../engine/bot.ts'
import { Game } from '../engine/engine.ts'
import { db } from '../engine/load.ts'
import { checkState, pairing, randomDeck } from '../engine/simulate.ts'
import type { PlayerId } from '../engine/types.ts'

const [n = '20', from = '1', rival = 'azar', noise = '', any] = process.argv.slice(2)
const learns = ['adaptativo', 'serie', 'techo'].includes(rival)
let profile = rival === 'techo' ? { ...EMPTY, level: 0.6 } : EMPTY
let wins = 0, turns = 0, moves = 0, slow = 0, spent = 0, errors = 0
for (let i = 0; i < +n; i++) {
  const seed = +from + i, bot = (i % 2) as PlayerId
  let r = seed * 7919 + 1
  const rand = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) / 2 ** 24 }
  const [a, b] = any ? [randomDeck(seed * 2), randomDeck(seed * 2 + 1)] : pairing(seed)
  const g = Game.create(db, [a.deck, b.deck], seed, ((i >> 1) % 2) as PlayerId)
  try {
    for (let k = 0; g.s.winner === null; k++) {
      if (k > 3000) throw new Error('Partida sin fin')
      const legal = g.legal()
      if (g.s.prompt.player === bot || rival !== 'azar') {
        const t = performance.now(), mine = g.s.prompt.player === bot
        const x = mine && learns ? adaptiveAction(g, profile, rand) : botAction(g, rand, mine || rival === 'adaptativo' || rival === 'serie' ? (noise ? +noise : undefined) : 0), ms = performance.now() - t
        spent += ms; moves++; slow = Math.max(slow, ms); g.apply(x)
      } else { const pool = legal.length > 1 && rand() > 0.125 ? legal.filter((x) => x.type !== 'endTurn') : legal; g.apply(pool[Math.floor(rand() * pool.length)]) }
      checkState(g)
    }
    turns += g.s.turn; if (g.s.winner === bot) wins++
    if (rival === 'serie') profile = learn(profile, g, bot)
  } catch (e) { errors++; process.exitCode = 1; if (errors < 4) console.error(`SEMILLA ${seed} [${a.name} - ${b.name}] turno ${g.s.turn}: ${(e as Error).stack?.split('\n').slice(0, 5).join('\n')}`) }
}
console.log(`${n} partidas contra ${rival}: gana ${wins}, errores ${errors}, media ${(turns / +n).toFixed(1)} turnos; ${(spent / moves).toFixed(0)} ms por jugada, la mas lenta ${slow.toFixed(0)} ms${rival === 'serie' ? `; nivel final ${profile.level.toFixed(2)}` : ''}`)
