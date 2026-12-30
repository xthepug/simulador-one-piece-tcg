// Tu nombre, elegido en el menu y guardado en este navegador. Los cambios en plena partida solo valen para esa partida.
import { cleanName } from '../engine/view.ts'

const KEY = 'optcg-nombre-yo'
/** Vacio si nunca se ha puesto uno. */
export const savedName = () => localStorage.getItem(KEY) ?? ''
export const saveName = (name: string) => { const n = cleanName(name); if (n) localStorage.setItem(KEY, n); else localStorage.removeItem(KEY) }
/** Con los que empieza cada partida en este PC. */
export const startNames = (bot: boolean) => [savedName() || 'Jugador 1', bot ? 'Bot' : 'Jugador 2']
