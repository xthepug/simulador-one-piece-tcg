// Guarda los mazos del editor como archivos .deck en tu PC.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

const MAX_BYTES = 20_000

/** El nombre es tambien el nombre del archivo: sin rutas ni nombres reservados de Windows. */
export const validName = (n: string) => /^[\p{L}\p{N}][\p{L}\p{N} _.,()'!&+-]{0,59}$/u.test(n) && !/[ .]$/.test(n) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)

export const listDecks = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.deck')).map((f) => ({ name: f.slice(0, -5), text: readFileSync(join(dir, f), 'utf8') })) : [])

/** Otra web abierta en el navegador no puede leer ni tocar tus archivos. */
export const trusted = ({ headers: { host = '', origin } }: IncomingMessage) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) && (!origin || origin === `http://${host}`)

/** GET lista, PUT /nombre guarda, DELETE /nombre mueve a la papelera; GET /optcgsim lista los de OPTCGSim. */
export function deckApi(dir: string, optcgsim: string) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)) }
    try {
      if (!trusted(req)) return send(403, { error: 'Origen no permitido' })
      const path = decodeURIComponent((req.url ?? '/').split('?')[0]).slice(1)
      if (req.method === 'GET') return send(200, listDecks(path === 'optcgsim' ? optcgsim : dir))
      if (!validName(path)) return send(400, { error: 'Nombre no válido: usa letras, números, espacios o guiones (60 como máximo)' })
      const file = join(dir, `${path}.deck`)
      if (req.method === 'DELETE') {
        if (!existsSync(file)) return send(404, { error: 'Ese mazo ya no existe' })
        mkdirSync(join(dir, 'papelera'), { recursive: true }); renameSync(file, join(dir, 'papelera', `${path} ${Date.now()}.deck`)); return send(200, {})
      }
      if (req.method !== 'PUT') return send(405, { error: 'Método no permitido' })
      const parts: Buffer[] = []; let size = 0
      for await (const c of req) { size += c.length; if (size > MAX_BYTES) return send(413, { error: 'Lista demasiado larga' }); parts.push(c) }
      // Se escribe aparte y se renombra: un corte a medias no estropea el mazo anterior.
      mkdirSync(dir, { recursive: true }); writeFileSync(`${file}.tmp`, Buffer.concat(parts)); renameSync(`${file}.tmp`, file); send(200, {})
    } catch (e) { send(500, { error: (e as Error).message }) }
  }
}
