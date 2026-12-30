// Compara lo que hace cada carta de los mazos con su texto oficial y lista las diferencias. Uso: node tools/crosscheck.ts [todas: tambien las que no estan en los mazos]
import { nameKey, unsupported } from '../engine/engine.ts'
import { allDecks, db } from '../engine/load.ts'
import { categoryNames } from '../engine/text.ts'
import type { Card, Target } from '../engine/types.ts'

const ids = [...new Set(allDecks.flatMap((d) => [d.deck.leader, ...d.deck.main]))].sort()
const all = Object.values(db)
if (process.argv[2] === 'todas') { const seen = new Set(ids); ids.length = 0; ids.push(...all.filter((c) => !seen.has(c.id) && !unsupported(c).length && c.text !== undefined).map((c) => c.id)) }
const strip = (s: string) => s.replace(/[^a-z0-9]/gi, '').toLowerCase()

const catName = categoryNames(all)
const LATER = 'the end of your opponent.s next|the start of your next'

function fromText(c: Card): Set<string> {
  const f = new Set<string>(), raw = `${c.text ?? ''} ${c.trigger ?? ''}`.replace(/[−–]/g, '-').replace(/\((?!Galdino|Bentham|Crocodile).*?\)/g, ' ')
  // "Activa el efecto [Main]" se comprueba por separado.
  const add = (re: RegExp, g: (m: RegExpMatchArray) => string | null) => { for (const m of raw.matchAll(re)) { const x = g(m); if (x) f.add(x) } }
  add(/(base )?cost of (\d+) or less/g, (m) => `${m[1] ? 'base ' : ''}cost<=${m[2]}`)
  add(/(base )?cost of (\d+) or more/g, (m) => `${m[1] ? 'base ' : ''}cost>=${m[2]}`)
  add(/(base )?cost of (\d+)(?! or| to|\d)/g, (m) => `${m[1] ? 'base ' : ''}cost=${m[2]}`)
  add(/cost of (\d+) to (\d+)/g, (m) => `cost${m[1]}-${m[2]}`)
  add(/(\d{4,5}) (base )?power or (less|more)/g, (m) => `${m[2] ?? ''}pow${m[3] === 'less' ? '<=' : '>='}${m[1]}`)
  add(/(\d{4,5}) or (less|more) (base )?power/g, (m) => `${m[3] ?? ''}pow${m[2] === 'less' ? '<=' : '>='}${m[1]}`)
  add(/base power of (\d+) or (less|more)/g, (m) => `base pow${m[2] === 'less' ? '<=' : '>='}${m[1]}`)
  add(/with (\d{4,5}) (base )?power(?! or)/g, (m) => `${m[2] ?? ''}pow=${m[1]}`)
  add(/([+-]\d+) (power|cost)/g, (m) => `${m[2]}${m[1]}`)
  add(/DON!! -(\d+)/g, (m) => `don-${m[1]}`)
  add(/DON!! x(\d+)/g, (m) => `donx${m[1]}`)
  add(/[➀➁➂]|[①②③]/g, (m) => `paga${'➀➁➂'.indexOf(m[0]) + 1 || '①②③'.indexOf(m[0]) + 1}`)
  add(/[Dd]raw (\d+) cards?/g, (m) => `roba${m[1]}`)
  add(/[Ll]ook at (\d+) cards? from the top of your deck/g, (m) => `mira${m[1]}`)
  add(/trash(?:es)? (\d+) .{0,60}?cards?.{0,60}? from (?:your|their) hand/g, (m) => `descarta${m[1]}`)
  add(/\[Once Per Turn\]/g, () => 'una vez')
  add(new RegExp(LATER, 'g'), () => 'dura')
  add(/up to (\d+)(?: of your opponent.s)?(?: rested| active)? ?(?:Leader or )?(?:Character|DON)/g, (m) => (+m[1] > 1 ? `hasta${m[1]}` : null))
  for (const [re, k] of [[/\[On Play\]/, 'OnPlay'], [/\[When Attacking\]/, 'OnAttack'], [/\[On K\.O\.\]/, 'OnKO'], [/\[On Block\]/, 'OnBlock'], [/\[Activate: Main\]/, 'Activate'], [/\[Counter\]/, 'Counter'], [/\[End of Your Turn\]/, 'EndOfTurn'], [/\[On Your Opponent's Attack\]|when your opponent attacks/, 'OnOpponentAttack'], [/\[Your Turn\]/, 'YourTurn'], [/\[Opponent's Turn\]/, 'OpponentTurn']] as const) if (re.test(c.text ?? '')) f.add(k)
  if (c.trigger) f.add('Trigger')
  for (const [k, re] of Object.entries({ Rush: /gains? .{0,20}\[Rush\]|(^|\s)\[Rush\]/, Blocker: /gains? .{0,20}\[Blocker\]|(^|\s)\[Blocker\](?! Char)/, Banish: /gains? .{0,20}\[Banish\]|^\[Banish\]/, DoubleAttack: /\[Double Attack\]/, KO: /(^|[\s:.])K\.O\. (up|all|1|the)/, bounce: /[Rr]eturn .{0,90}(Character|\[Sanji\]).{0,90} to the owner.s hand/, hand: /add .{0,120}to your hand/, conViva: /./ })) if (k !== 'conViva' && re.test(raw)) f.add(k)
  for (const m of raw.matchAll(/(\d+) or (less|more) Life cards/g)) f.add(`vida${m[2] === 'less' ? '<=' : '>='}${m[1]}`)
  for (const m of raw.matchAll(/(\d+) or (less|more) DON!! cards/g)) f.add(`dones${m[2] === 'less' ? '<=' : '>='}${m[1]}`)
  for (const m of raw.matchAll(/\{([^}]+)\}/g)) f.add(`{${strip(m[1])}}`)
  if (/type including "|type includes "/.test(raw)) for (const m of raw.matchAll(/type (?:including|includes) "([^"]+)"/g)) f.add(`{${strip(m[1])}}`)
  const KEY = /^(On|When|Activate|Once|End|Your|Opponent|DON|Counter|Main|Trigger|Rush|Blocker|Banish|Double|Unblockable)/
  for (const m of raw.matchAll(/\[([^\]]+)\]/g)) if (!KEY.test(m[1])) f.add(`[${nameKey(m[1])}]`)
  if (/opponent.s/.test(raw.replace(/\[[^\]]*\]|opponent.s (next|turn|effects?)/g, ''))) f.add('rival')
  return f
}

function fromEffects(c: Card): Set<string> {
  const f = new Set<string>()
  const cats = (l: number[]) => l.forEach((k) => f.add(`{${strip(catName[k])}}`))
  const cond = (d: Record<string, any>) => {
    if (d.DonX) f.add(`donx${d.DonX}`)
    for (const [k, t] of [['LifeXOrLess', 'vida<='], ['LifeXOrMore', 'vida>='], ['OppLifeXOrLess', 'vida<='], ['OppLifeXOrMore', 'vida>='], ['CombinedLifeXOrLess', 'vida<='], ['DonXOrMore', 'dones>='], ['OppDonXOrMore', 'dones>='], ['DonXOrLess', 'dones<='], ['AllyCostOrMore', 'cost>='], ['AllyBaseCostOrMore', 'base cost>='], ['OppBaseCostOrMoreX2', 'base cost>='], ['BoardLessThanCostX', 'cost>='],
      ['CharacterPowerXOrMore', 'pow>='], ['PowerXOrMore', 'pow>='], ['OppPowerXOrMore', 'pow>='], ['OppCharBaseXOrMore', 'base pow>='], ['SelfAnyBaseXOrMore', 'base pow>='], ['TwoCharacterBasePowerX', 'base pow='], ['PreAllyOriginalPowerOrLower', 'base pow<='], ['PreAllyCostOrLower', 'cost<=']] as const) if (d[k] !== undefined && !(k === 'LifeXOrMore' && d[k] === 1)) f.add(`${t}${d[k]}`)
    if (d.CostXOrHigherCharacterCategory) { cats([d.CostXOrHigherCharacterCategory.eCategory]); f.add(`cost>=${d.CostXOrHigherCharacterCategory.iCount}`) }
    if (d.CostZeroExists) f.add('cost=0')
    if (d.LifeIsZero) f.add('vida0')
    for (const k of ['LeaderCategoryRequired', 'PreAllyCategory', 'AnotherCharacterOfCategory', 'FieldIsOnlyCategory', 'TopDeckHasCategory', 'YourCharacterKOd', 'CardTrashedFromMyCategory']) if (d[k]) cats(d[k])
    for (const k of ['LeaderNameRequired', 'AllyNameInPlay', 'AllyNameNotInPlay', 'NameInYourDeploy', 'NameIsRested', 'PreCharacterKOEffectOnly', 'OverrideLeaderCategoryName']) d[k]?.forEach((n: string) => f.add(`[${nameKey(n)}]`))
    for (const k of ['NamesWithBasePowerInYourDeploy', 'NamesWithExactBasePowerInYourDeploy']) d[k]?.forEach((n: { sString: string; iCount: number }) => { f.add(`[${nameKey(n.sString)}]`); f.add(`base pow${k.includes('Exact') ? '=' : '>='}${n.iCount}`) })
    for (const k of ['OppLifeXOrLess', 'OppLifeXOrMore', 'OppHandXOrMore', 'OppDonXOrMore', 'OppPowerXOrMore', 'OppRestedCharacters', 'LessDon', 'LessOrEqDon', 'LifeLess', 'LifeLessOrEqual', 'LessOrEqLife', 'OppBaseCostOrMoreX2', 'OppCharBaseXOrMore', 'CombinedLifeXOrLess', 'AfterFailedKO']) if (d[k]) f.add('rival')
  }
  const target = (t: Target) => {
    const range = (lo: number | undefined, hi: number | undefined, base: string, what: string) => { if (lo !== undefined && lo === hi) f.add(`${base}${what}=${lo}`); else if (lo !== undefined && hi !== undefined) f.add(`${base}${what}${lo}-${hi}`); else { if (lo !== undefined) f.add(`${base}${what}>=${lo}`); if (hi !== undefined) f.add(`${base}${what}<=${hi}`) } }
    range(t.CostOrMore, t.CostOrLess, '', 'cost'); range(t.OriginalCostOrMore, t.OriginalCostOrLess, 'base ', 'cost'); range(t.PowerXOrMore, t.PowerXOrLess, '', 'pow'); range(t.OriginalPowerXOrMore, t.OriginalPowerXOrLess, 'base ', 'pow')
    if (t.CostZero) f.add('cost=0')
    if (t.OnlyCategories) cats(t.OnlyCategories)
    for (const n of [...(t.OnlyNames ?? []), ...(t.NotNames ?? [])]) f.add(`[${nameKey(n)}]`)
    if (t.EnemyOnly || t.CostOppLifeOrLess || t.CostOppDonOrLess || t.CostCombinedLifeOrLess) f.add('rival')
  }
  for (const a of c.effects?.actionV3s ?? []) {
    const p = a.proc ?? {}; cond(p)
    for (const [k, n] of [['OnPlay'], ['OnAttack'], ['OnKO'], ['OnKOEffectOnly', 'OnKO'], ['OnBlock'], ['ActivateMain', 'Activate'], ['Counter'], ['EndOfTurn'], ['OnOpponentAttack'], ['YourTurn'], ['OpponentTurn'], ['Trigger'], ['OncePerTurn', 'una vez']]) if (p[k] && !(c.type === 'Event' && k === 'ActivateMain')) f.add(n ?? k)
    for (const s of a.steps ?? []) {
      const e = s.effect ?? {}; cond(s.details ?? {}); [...(s.target ?? []), ...(s.targetOverrides ?? [])].forEach(target)
      const t = s.target?.[0], n = t?.TargetCount ?? 0
      for (const [k, v] of Object.entries(e)) {
        if (typeof v === 'number' && /^(Buff(?!.*Blocker)|FieldPowerBuff|PassivePowerChange)/.test(k)) f.add(`power${v > 0 ? '+' : ''}${v}`)
        if (typeof v === 'number' && /^(ChangeCost|PassiveCostChange|AllyFieldCostChange|HandCostChange)/.test(k)) f.add(`cost${v > 0 ? '+' : ''}${v}`)
        if (/ToOppEnd|ToOwners|OppNoOnPlay|^CantAttack$|^CantRest$/.test(k)) f.add('dura')
        if (/Opp|ForceOpponent/.test(k)) f.add('rival')
      }
      if (e.Passive1KPerXTrash) f.add('power+1000'); if (e.Passive1CostPerXTrash) f.add('cost+1')
      if (e.DonMinus) f.add(`don-${e.DonMinus}`)
      if (e.DrawCards) f.add(`roba${e.DrawCards}`)
      if (e.StartTopDeck > 1) f.add(`mira${e.StartTopDeck}`)
      if (e.TrashCard && t?.HandCard && n && n < 99) f.add(`descarta${n}`)
      if (n > 1 && (t!.DeployedCharacter || t!.DonAreaCard) && !t!.HandCard && !e.OptionalReturnDon) f.add(`hasta${n}`)
      if (e.Rush || e.GainRush || e.FieldRush) f.add('Rush'); if (e.Blocker || e.GainBlockerToOppEnd) f.add('Blocker'); if (e.Banish || e.GainBanish) f.add('Banish'); if (e.DoubleAttack || e.GainDoubleAttack) f.add('DoubleAttack')
      if (e.KOCard) f.add('KO'); if (e.SendToHand && t && (t.DeployedCharacter || t.AutoSelf)) f.add('bounce')
      if ((e.SendToHand && !t?.DeployedCharacter) || e.TakeTopLife || e.TakeBottomLife) f.add('hand')
    }
  }
  return f
}

// Diferencias esperables que no son errores: el mismo texto dicho de otra forma.
let bad = 0
for (const id of ids) {
  const c = db[id], t = fromText(c), e = fromEffects(c)
  const wb = [...e].filter((x) => /whitebeard|spade/.test(x)); if (t.has('{whitebeardpirates}')) wb.forEach((x) => x !== '{whitebeardpirates}' && e.delete(x))
  if (c.type === 'Event') for (const x of ['Activate', 'YourTurn']) { t.delete(x); e.delete(x) }
  const missing = [...t].filter((x) => !e.has(x)), extra = [...e].filter((x) => !t.has(x))
  if (!missing.length && !extra.length) continue
  bad++
  console.log(`${id} ${c.name}: ${missing.length ? `falta ${missing.join(', ')}` : ''}${missing.length && extra.length ? ' | ' : ''}${extra.length ? `sobra ${extra.join(', ')}` : ''}`)
}
console.log(`${ids.length} cartas comparadas, ${bad} con alguna diferencia`)
