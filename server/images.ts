// Las imagenes normales se leen de tu copia de OPTCGSim; los artes alternativos, de data/artes.
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

/** Carpeta de imagenes de OPTCGSim, segun local.config.json. */
export const assetsDir = (config: URL): string => JSON.parse(readFileSync(config, 'utf8')).optcgsim

const FIXED = new Map([['/back', ['CardBacks', 'CardBackRegular.png']], ['/don', ['Cards', 'Don', 'Don.png']], ['/donback', ['CardBacks', 'CardBackDon.png']]])

export const cardImages = (assets: string, arts: string) => async (req: IncomingMessage, res: ServerResponse) => {
  const m = /^\/((?:OP|ST|EB|PRB)\d\d|P)-(\d{3})(_[a-z]\d{1,2})?(_small)?$/.exec((req.url ?? '').split('?')[0]), fixed = FIXED.get(req.url ?? '')
  const files = fixed ? [join(assets, ...fixed)]
    : m ? [...(m[3] ? [join(arts, `${m[1]}-${m[2]}${m[3]}${m[4] ?? ''}.jpg`)] : []), ...[...(m[4] ? ['_small.jpg'] : []), '.png', '.jpg'].map((end) => `${m[1]}-${m[2]}${end}`).map((f) => join(assets, 'Cards', m[1], f)), join(arts, `${m[1]}-${m[2]}${m[4] ?? ''}.jpg`)] : [] // sin ese arte sale el normal, y si OPTCGSim no lo tiene, el de data/artes
  for (const file of files) {
    const data = await readFile(file).catch(() => null)
    if (!data) continue
    res.setHeader('Content-Type', file.endsWith('.png') ? 'image/png' : 'image/jpeg')
    res.setHeader('Cache-Control', m?.[3] && !file.startsWith(arts) ? 'no-store' : 'max-age=86400') // el sustituto no se recuerda
    res.end(data); return
  }
  res.statusCode = 404; res.end()
}
