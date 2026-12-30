import react from '@vitejs/plugin-react'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { db } from './engine/load.ts'
import { deckApi } from './server/decks.ts'
import { assetsDir, cardImages } from './server/images.ts'
import { matchApi } from './server/matches.ts'
import { roomApi } from './server/rooms.ts'

const api = (): Plugin => ({
  name: 'optcg',
  configureServer({ middlewares }) {
    const assets = assetsDir(new URL('local.config.json', import.meta.url))
    middlewares.use('/img', cardImages(assets, fileURLToPath(new URL('data/artes', import.meta.url)))); middlewares.use('/api/rooms', roomApi(db))
    middlewares.use('/api/matches', matchApi(fileURLToPath(new URL('data/partidas.jsonl', import.meta.url))))
    middlewares.use('/api/decks', deckApi(fileURLToPath(new URL('data/mazos', import.meta.url)), join(assets, '..', '..', 'Decks')))
  },
})

export default defineConfig({ plugins: [react(), api()], server: { port: 5178, strictPort: true, host: '127.0.0.1' } })
