// Guarda en tu PC el resumen de cada partida acabada, una por linea.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { trusted } from './decks.ts'

const MAX_BYTES = 50_000

/** Una linea a medias (se fue la luz) no impide leer las demas. */
export const readMatches = (file: string): unknown[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : [] } catch { return [] } }) : [])

/** GET las lista y POST anade una. */
export const matchApi = (file: string) => async (req: IncomingMessage, res: ServerResponse) => {
  const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
  try {
    if (!trusted(req)) return send(403, { error: 'Origen no permitido' })
    if (req.method === 'GET') return send(200, readMatches(file))
    if (req.method !== 'POST') return send(405, { error: 'Método no permitido' })
    const parts: Buffer[] = []; let size = 0, m: any
    for await (const c of req) { size += c.length; if (size > MAX_BYTES) return send(413, { error: 'Partida demasiado grande' }); parts.push(c) }
    try { m = JSON.parse(Buffer.concat(parts).toString()) } catch { /* se rechaza abajo */ }
    if (typeof m?.id !== 'string' || typeof m.at !== 'number' || ![0, 1].includes(m.winner) || m.sides?.length !== 2 || !m.sides.every((x: any) => typeof x?.name === 'string' && typeof x.leader === 'string' && x.cards && typeof x.cards === 'object')) return send(400, { error: 'Partida no válida' })
    // El salto va delante: si la ultima linea quedo a medias, esta no se pega a ella.
    appendFileSync(file, `\n${JSON.stringify(m)}`); send(200, {})
  } catch (e) { send(500, { error: (e as Error).message }) }
}
