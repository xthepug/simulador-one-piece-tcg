import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { db } from './engine/load.ts'
import { deckApi } from './server/decks.ts'
import { cardImages, simDecksDir } from './server/images.ts'
import { matchApi } from './server/matches.ts'
import { roomApi } from './server/rooms.ts'

const api = (): Plugin => ({
  name: 'optcg',
  configureServer({ middlewares }) {
    middlewares.use('/img', cardImages(fileURLToPath(new URL('data', import.meta.url)))); middlewares.use('/api/rooms', roomApi(db))
    middlewares.use('/api/matches', matchApi(fileURLToPath(new URL('data/partidas.jsonl', import.meta.url))))
    middlewares.use('/api/decks', deckApi(fileURLToPath(new URL('data/mazos', import.meta.url)), simDecksDir(new URL('local.config.json', import.meta.url))))
  },
})

export default defineConfig({ plugins: [react(), api()], server: { port: 5178, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/salida/**', '**/escritorio/**'] } } })
