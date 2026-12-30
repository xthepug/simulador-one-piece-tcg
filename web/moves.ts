// Que hace cada personaje al entrar: un gesto y un efecto.
import type { Card } from '../engine/types.ts'

export type Move = 'golpe' | 'tajo' | 'disparo' | 'poder' | 'flotar'
/** Particulas: "sube" flota hacia arriba, "estalla" sale del centro, "cae" baja, "gira" da vueltas al personaje, "rayo" son relampagos. */
export interface Fx { how: 'sube' | 'estalla' | 'cae' | 'gira' | 'rayo'; shape: 'llama' | 'chispa' | 'humo' | 'petalo' | 'corazon' | 'cristal' | 'burbuja'; colors: string[] }

const FX = {
  fuego: { how: 'sube', shape: 'llama', colors: ['#fff3a0', '#ffb020', '#ff5a1c', '#d42a10'] },
  magma: { how: 'estalla', shape: 'llama', colors: ['#ffd060', '#ff5a1c', '#a81808', '#401008'] },
  rayo: { how: 'rayo', shape: 'chispa', colors: ['#ffffff', '#bfe6ff', '#6fb4ff', '#ffe66b'] },
  hielo: { how: 'estalla', shape: 'cristal', colors: ['#ffffff', '#d5f4ff', '#8fdcff', '#4db4ff'] },
  arena: { how: 'gira', shape: 'humo', colors: ['#e8cf94', '#c9a55c', '#94743a'] },
  humo: { how: 'sube', shape: 'humo', colors: ['#ffffff', '#cfd6de', '#8d97a5'] },
  oscuridad: { how: 'gira', shape: 'humo', colors: ['#2a1040', '#5a2090', '#120818', '#8d4be0'] },
  luz: { how: 'estalla', shape: 'chispa', colors: ['#ffffff', '#fffac0', '#ffe14d'] },
  amor: { how: 'sube', shape: 'corazon', colors: ['#ff9ccb', '#ff4f9a', '#ffd3e6'] },
  petalos: { how: 'gira', shape: 'petalo', colors: ['#ffd3e6', '#ff9cc8', '#ffffff'] },
  veneno: { how: 'sube', shape: 'burbuja', colors: ['#c77bff', '#8a2be2', '#7dff6b'] },
  espectros: { how: 'gira', shape: 'humo', colors: ['#ffffff', '#ffd3ef', '#cfd6ff'] },
  haki: { how: 'rayo', shape: 'chispa', colors: ['#ffffff', '#ffb3c0', '#8a1030', '#e0304f'] },
  agua: { how: 'gira', shape: 'burbuja', colors: ['#d5f4ff', '#6fc8ff', '#2f86e0'] },
  hilos: { how: 'rayo', shape: 'chispa', colors: ['#ffffff', '#ffd3ef', '#ff7ad0'] },
  musica: { how: 'sube', shape: 'chispa', colors: ['#ff6b8b', '#ffd84d', '#6fe0ff', '#c77bff'] },
  chispas: { how: 'estalla', shape: 'chispa', colors: ['#ffffff', '#ffe9a8', '#ffb84d'] },
} satisfies Record<string, Fx>

/** Poderes que se reconocen por el nombre; manda la primera linea que encaja. */
const POWER: [RegExp, keyof typeof FX][] = [
  [/portgas|\bace\b|sabo|marco|king\b|oven|charlotte linlin|kin'?emon|flame|belo betty|^sanji$/i, 'fuego'],
  [/shanks|zoro|mihawk|roger|rayleigh|oden|newgate|garp|xebec|loki|dragon|katakuri/i, 'haki'],
  [/sakazuki|akainu/i, 'magma'], [/enel|nami\b|zeus|yamato|kaido|gear|\blaw\b|trafalgar|kid\b|eustass/i, 'rayo'],
  [/kuzan|aokiji|monet|yuki/i, 'hielo'], [/crocodile|mr\.0/i, 'arena'], [/smoker|gastino|caesar/i, 'humo'],
  [/teach|moria|gecko|imu|saint|elders|lucci|gunko/i, 'oscuridad'], [/borsalino|kizaru|bonney|vegapunk/i, 'luz'], [/hancock|sugar|pudding|sandersonia|marigold/i, 'amor'],
  [/robin|chopper|vivi|sunday|wednesday|aramaki|shirahoshi|carrot|izo|kiku|tama|hiyori|momonosuke|perospero/i, 'petalos'], [/magellan|reiju|queen\b/i, 'veneno'],
  [/perona|brook/i, 'espectros'], [/jinbe|arlong|hody|fisher|koala/i, 'agua'], [/doflamingo|issho|fujitora/i, 'hilos'], [/uta\b|scratchmen|apoo/i, 'musica'],
]
const MOVE: Record<string, Move> = { Slash: 'tajo', Strike: 'golpe', Ranged: 'disparo', Special: 'poder', Wisdom: 'flotar' }

export function moveOf(c: Card): { move: Move; fx: Fx } {
  return { move: MOVE[c.attributes?.[0] ?? ''] ?? 'poder', fx: FX[POWER.find(([re]) => re.test(c.name))?.[1] ?? 'chispas'] }
}
