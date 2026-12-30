// Vuelca cartas de los mazos sin soporte: texto oficial + efecto compacto. Uso: node tools/dump.ts parte total
import { readFileSync, readdirSync } from 'node:fs'
import { unsupported } from '../engine/engine.ts'
import { db } from '../engine/load.ts'
const root = new URL('../data/decks/', import.meta.url)
const ids = [...new Set(['precons', 'propios'].flatMap((d) => readdirSync(new URL(`${d}/`, root)).flatMap((f) => readFileSync(new URL(`${d}/${f}`, root), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('x')[1]))))].sort().filter((i) => unsupported(db[i]).length)
const c = (o: unknown): string => JSON.stringify(o ?? {}).replace(/"/g, '').replace(/:true/g, '').replace(/NoCancel,?/g, '').replace(/Description:[^,}]*,?/g, '').replace(/InternalDesc(ription)?:[^,}]*,?/g, '')
  .replace(/TargetCount:/g, 'n').replace(/DeployedCharacter/g, 'Chr').replace(/FriendlyOnly/g, 'my').replace(/EnemyOnly/g, 'opp').replace(/OnlyCategories/g, 'cat').replace(/RequirePreviousTargets/g, 'reqPrev').replace(/FullTargetsRequired:\[0\]/g, 'FULL').replace(/LeaderCategoryRequired/g, 'LdrCat').replace(/ButtonText:[^,]*,/g, '').replace(/,?\}$/, '').replace(/^\{/, '')
const [part, total] = process.argv.slice(2).map(Number), size = Math.ceil(ids.length / total)
for (const id of ids.slice(part * size, (part + 1) * size)) {
  const x = db[id]
  console.log(`${id} ${x.name} ${x.type[0]}${x.cost ?? x.life} ${x.power}: ${(x.text ?? '').replace(/\s*\([^)]*\)/g, '').replace(/\n/g, ' ')}${x.trigger ? ' || ' + x.trigger : ''}`)
  for (const a of x.effects?.actionV3s ?? []) console.log(` *${c(a.proc)} ${(a.steps ?? []).map((s) => `<${[c(s.details), s.target ? 'T ' + s.target.map(c).join('&') : '', (s as { targetOverrides?: unknown[] }).targetOverrides ? 'OV ' + c((s as { targetOverrides?: unknown[] }).targetOverrides) : '', s.effect ? '=> ' + c(s.effect) : ''].filter(Boolean).join(' ')}>`).join('')}${(a as { temp?: boolean }).temp ? ' TEMP' : ''}`)
  for (const a of (x.effects?.cardActions ?? []) as Record<string, unknown>[]) console.log(` OLD ${c(a.actionTrigger)} => ${c(a.actionEffect)}`)
}
