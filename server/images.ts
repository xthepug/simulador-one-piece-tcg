// Las imagenes normales estan en data/imagenes; los artes alternativos, en data/artes.
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

/** Mazos de tu copia de OPTCGSim, si local.config.json dice donde esta. Es opcional. */
export const simDecksDir = (config: URL): string => { try { return join(JSON.parse(readFileSync(config, 'utf8')).optcgsim, '..', '..', 'Decks') } catch { return '' } }

/** Archivos que valen para una imagen, el mejor primero: sin ese arte sale el normal, y sin la pequena, la grande. android/MainActivity.java hace lo mismo. */
export function imageFiles(path: string): string[] {
  if (/^\/(back|don|donback)$/.test(path)) return [join('imagenes', `${path.slice(1)}.png`)]
  const m = /^\/((?:(?:OP|ST|EB|PRB)\d\d|P)-\d{3})(_[a-z]\d{1,2})?(_small)?$/.exec(path)
  if (!m) return []
  const [, id, art, small = ''] = m
  return [...(art ? [join('artes', `${id}${art}${small}.jpg`)] : []), ...(small ? [join('imagenes', `${id}_small.jpg`)] : []), join('imagenes', `${id}.png`), join('imagenes', `${id}.jpg`), join('artes', `${id}${small}.jpg`)]
}

export const cardImages = (data: string) => async (req: IncomingMessage, res: ServerResponse) => {
  for (const file of imageFiles((req.url ?? '').split('?')[0])) {
    const body = await readFile(join(data, file)).catch(() => null)
    if (!body) continue
    res.setHeader('Content-Type', file.endsWith('.png') ? 'image/png' : 'image/jpeg'); res.setHeader('Cache-Control', 'max-age=86400')
    res.end(body); return
  }
  res.statusCode = 404; res.end()
}
