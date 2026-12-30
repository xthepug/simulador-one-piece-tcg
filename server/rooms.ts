// Salas online: el servidor juega la partida y manda a cada uno solo lo que puede ver.
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Game, autoAction, deckErrors } from '../engine/engine.ts'
import { type Action, type CardDb, type Deck, type PlayerId, type State, baseId } from '../engine/types.ts'
import { cleanName, viewFor } from '../engine/view.ts'

interface Seat { token: string; name: string; deck: Deck; seen: number; gone?: boolean; wake?: () => void }
interface Room { id: string; code?: string; seats: Seat[]; game?: Game; version: number; moves: number; last?: Action }
/** "last": la ultima jugada, si la ven los dos; "moves" cuenta jugadas y "version" cualquier cambio. */
export interface RoomView { id: string; code?: string; me: PlayerId; names: [string, string]; away: boolean; version: number; moves: number; last?: Action; state?: State; legal: Action[] }
export interface RoomInfo { id: string; host: string; locked: boolean }

const MAX_ROOMS = 200, MAX_BYTES = 20_000, WAITING_MS = 30_000, IDLE_MS = 30 * 60_000, AWAY_MS = 10_000
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sin I, O, 0 ni 1
const PUBLIC = ['play', 'activate', 'attack', 'block', 'counter']

/** Las aplicaciones de Windows y Android juegan en el PC de otro: su pagina no viene de este servidor. */
const APPS = /^http:\/\/(simulador\.localhost|(127\.0\.0\.1|localhost):\d+)$/

class Refused extends Error { code: number; constructor(code: number, message: string) { super(message); this.code = code } }

/** El mazo llega del navegador: se comprueba entero antes de usarlo. */
function readDeck(d: any, db: CardDb): Deck {
  const known = (id: unknown): id is string => typeof id === 'string' && /^[A-Z\d]+-\d{3}(_[a-z]\d{1,2})?$/.test(id) && Object.hasOwn(db, baseId(id))
  if (!known(d?.leader) || db[baseId(d.leader)].type !== 'Leader' || !Array.isArray(d.main) || d.main.length !== 50 || !d.main.every((id: unknown) => known(id) && db[baseId(id)].type !== 'Leader')) throw new Refused(400, 'Ese mazo no vale')
  const deck = { leader: d.leader, main: [...d.main] }, [error] = deckErrors(deck, db)
  if (error) throw new Refused(400, error)
  return deck
}

async function readBody(req: IncomingMessage): Promise<any> {
  const parts: Buffer[] = []; let size = 0
  for await (const c of req) { size += c.length; if (size > MAX_BYTES) throw new Refused(413, 'Petición demasiado grande'); parts.push(c) }
  try { const b = JSON.parse(Buffer.concat(parts).toString() || '{}'); if (b && typeof b === 'object') return b } catch { /* se rechaza abajo */ }
  throw new Refused(400, 'Petición no válida')
}

/**
 * GET / lista las salas que esperan rival; POST / crea una; POST /sala/join entra.
 * Con la cabecera x-token: GET /sala?v=N espera a que haya algo mas nuevo que N; POST /sala/act, /name y /leave.
 */
export function roomApi(db: CardDb, pollMs = 25_000) {
  // shortcut: las salas viven en memoria y se pierden al reiniciar; guardarlas en disco si algun dia molesta.
  const rooms = new Map<string, Room>()
  const idle = (x: Seat) => (x.wake ? 0 : Date.now() - x.seen)
  const sweep = () => { for (const r of rooms.values()) if (r.seats.every((x) => x.gone || idle(x) > (r.game ? IDLE_MS : WAITING_MS))) rooms.delete(r.id) }
  const changed = (r: Room) => { r.version++; for (const x of r.seats) x.wake?.() }
  const seat = (token: string, name: unknown, deck: Deck): Seat => ({ token, name: cleanName(name), deck, seen: Date.now() })

  const view = (r: Room, me: PlayerId): RoomView => {
    const name = (p: PlayerId) => r.seats[p]?.name || `Jugador ${p + 1}`, rival = r.seats[1 - me], { game, last } = r
    return {
      id: r.id, code: r.code, me, names: [name(0), name(1)], away: !!rival && (!!rival.gone || idle(rival) > AWAY_MS), version: r.version, moves: r.moves,
      last: last && PUBLIC.includes(last.type) ? last : undefined, state: game && viewFor(game, me), legal: game?.s.prompt.player === me ? game.legal() : [],
    }
  }

  const start = (r: Room) => {
    // Se barajan antes de numerar las cartas: el numero de una carta no dice cual es.
    const mix = ({ leader, main }: Deck): Deck => ({ leader, main: main.map((id) => [randomInt(2 ** 40), id] as const).sort((a, b) => a[0] - b[0]).map(([, id]) => id) })
    r.game = Game.create(db, [mix(r.seats[0].deck), mix(r.seats[1].deck)], randomBytes(4).readUInt32LE(), randomInt(2) as PlayerId)
  }

  const play = (r: Room, me: PlayerId, action: Action, moves: unknown) => {
    // Un doble clic no puede contestar tambien a la pregunta siguiente.
    if (!r.game || r.moves !== moves || r.game.s.prompt.player !== me) throw new Refused(409, 'Esa jugada ya no toca')
    const g = r.game.clone()
    try { g.apply(action); for (let next; (next = autoAction(g));) g.apply(next) } catch { throw new Refused(400, 'Jugada no permitida') }
    r.game = g; r.moves++; r.last = action; changed(r)
  }

  /** Espera a que cambie la sala, o a que pase el tiempo maximo. */
  const wait = (r: Room, x: Seat, req: IncomingMessage) => new Promise<void>((ok) => {
    x.wake?.() // otra pestana o una conexion cortada: la nueva sustituye a la vieja
    const done = () => { clearTimeout(timer); if (x.wake === done) x.wake = undefined; x.seen = Date.now(); ok() }
    const timer = setTimeout(done, pollMs)
    x.wake = done; req.on('close', done)
  })

  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, body: unknown) => { if (res.destroyed) return; res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
    const from = req.headers.origin ?? ''
    if (APPS.test(from)) {
      res.setHeader('Access-Control-Allow-Origin', from); res.setHeader('Vary', 'Origin')
      if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'x-token, content-type'); res.setHeader('Access-Control-Max-Age', '600'); res.statusCode = 204; return void res.end() }
    }
    try {
      sweep()
      const url = new URL(req.url ?? '/', 'http://x'), [id = '', what = ''] = url.pathname.split('/').filter(Boolean), post = req.method === 'POST'
      if (!post && req.method !== 'GET') throw new Refused(405, 'Método no permitido')
      if (!id && !post) return send(200, [...rooms.values()].filter((r) => r.seats.length === 1).map((r): RoomInfo => ({ id: r.id, host: view(r, 0).names[0], locked: !!r.code })))
      const body = post ? await readBody(req) : {}
      if (!id) {
        if (rooms.size >= MAX_ROOMS) throw new Refused(503, 'Hay demasiadas salas abiertas')
        const host = seat(randomUUID(), body.name, readDeck(body.deck, db)), code = body.locked ? Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('') : undefined
        const r: Room = { id: randomBytes(6).toString('hex'), code, seats: [host], version: 0, moves: 0 }
        rooms.set(r.id, r); return send(200, { id: r.id, token: host.token })
      }
      const r = rooms.get(id)
      if (!r) throw new Refused(404, 'Esa sala ya no existe')
      if (post && what === 'join') {
        if (r.seats.length > 1) throw new Refused(409, 'Esa sala ya está llena')
        if (r.code && String(body.code ?? '').trim().toUpperCase() !== r.code) throw new Refused(403, 'El código no es correcto')
        const guest = seat(randomUUID(), body.name, readDeck(body.deck, db))
        r.seats.push(guest); start(r); changed(r); return send(200, { id: r.id, token: guest.token })
      }
      const me = r.seats.findIndex((x) => x.token === req.headers['x-token']) as PlayerId, x = r.seats[me]
      if (!x) throw new Refused(403, 'No estás en esa sala')
      x.seen = Date.now()
      if (!post) { if (Number(url.searchParams.get('v') ?? -1) >= r.version) await wait(r, x, req); return send(200, view(r, me)) }
      if (what === 'act') play(r, me, body.action, body.moves)
      else if (what === 'name') { x.name = cleanName(body.name); changed(r) }
      else if (what === 'leave') {
        x.gone = true
        if (r.game && r.game.s.winner === null) { r.game = r.game.clone().concede(me); r.moves++; r.last = undefined }
        changed(r); if (!r.game || r.seats.every((y) => y.gone)) rooms.delete(r.id)
        return send(200, {})
      } else throw new Refused(404, 'No existe')
      send(200, view(r, me))
    } catch (e) {
      if (e instanceof Refused) return send(e.code, { error: e.message })
      console.error(e); send(500, { error: 'Error del servidor' })
    }
  }
}
