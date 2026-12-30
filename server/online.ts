// El juego abierto a otros PC: npm run online. Solo sirve el juego ya compilado, nunca el resto del proyecto.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { db } from '../engine/load.ts'
import { deckApi } from './decks.ts'
import { cardImages, simDecksDir } from './images.ts'
import { matchApi } from './matches.ts'
import { roomApi } from './rooms.ts'

const root = fileURLToPath(new URL('..', import.meta.url)), PORT = Number(process.env.PORT ?? 5180), HOST = process.env.HOST ?? '0.0.0.0'
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.json': 'application/json' }

if (!existsSync(join(root, 'dist', 'index.html'))) throw new Error('Falta compilar el juego: usa npm run online')
// Lista cerrada de archivos: nada que no este aqui se puede pedir. Los de texto van comprimidos.
const files = new Map<string, { type: string; data: Buffer; zip: boolean }>()
const add = (url: string, file: string) => { const zip = !['.jpg', '.mp4', '.webm'].includes(extname(file)), data = readFileSync(file); files.set(url, { type: MIME[extname(file)] ?? 'application/octet-stream', data: zip ? gzipSync(data) : data, zip }) }
const addAll = (url: string, dir: string) => { for (const f of readdirSync(dir)) add(`${url}/${f}`, join(dir, f)) }
add('/', join(root, 'dist', 'index.html')); addAll('/assets', join(root, 'dist', 'assets')); addAll('/web/tapetes', join(root, 'web', 'tapetes')); add('/data/cards.json', join(root, 'data', 'cards.json'))

/** Donde se guardan tus mazos y partidas; la aplicacion de Windows usa la carpeta de datos del usuario. */
const own = process.env.OPTCG_DATOS ?? join(root, 'data')
const decks = deckApi(join(own, 'mazos'), simDecksDir(new URL('../local.config.json', import.meta.url))), matches = matchApi(join(own, 'partidas.jsonl'))
const lan = () => (HOST === '0.0.0.0' ? Object.values(networkInterfaces()).flat().filter((x) => x?.family === 'IPv4' && !x.internal).map((x) => `http://${x!.address}:${PORT}`) : [])
/** Tus mazos y partidas son solo para este PC: tampoco valen peticiones que llegan a traves de un tunel. */
const fromHere = (req: IncomingMessage) => /^(::ffff:)?127\.0\.0\.1$|^::1$/.test(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for']
const routes: [string, (req: IncomingMessage, res: ServerResponse) => unknown][] = [
  ['/api/rooms', roomApi(db)], ['/img', cardImages(join(root, 'data'))],
  ...([['/api/decks', decks], ['/api/matches', matches], ['/api/direcciones', async (_, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(lan())) }]] satisfies [string, typeof decks][] as [string, typeof decks][]).map(([path, api]): [string, typeof decks] => [path, async (req, res) => { if (fromHere(req)) return api(req, res); res.statusCode = 403; res.end('{"error":"Solo desde el PC del anfitrión"}') }]),
]

export const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const url = req.url ?? '/', path = url.split('?')[0], route = routes.find(([p]) => path === p || path.startsWith(`${p}/`))
  if (route) { const rest = url.slice(route[0].length); req.url = rest.startsWith('/') ? rest : `/${rest}`; return void route[1](req, res) }
  const f = files.get(path)
  if (!f || req.method !== 'GET') { res.statusCode = 404; return void res.end() }
  res.setHeader('Content-Type', f.type); res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache')
  if (f.zip) res.setHeader('Content-Encoding', 'gzip')
  res.end(f.data)
}).listen(PORT, HOST, () => {
  const at = lan().map((x) => `  ${x}`)
  console.log(`Juego abierto. En este PC:\n  http://localhost:${PORT}\n${at.length ? `Para tu rival, en tu misma red o VPN (prueba en orden):\n${at.join('\n')}\n` : ''}Cierra esta ventana para apagarlo.`)
})
