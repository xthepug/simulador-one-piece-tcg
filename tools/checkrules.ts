// Segunda comparacion texto/efecto, regla a regla, sobre todas las cartas jugables. Complementa a crosscheck.ts. Uso: node tools/checkrules.ts
import { unsupported } from '../engine/engine.ts'
import { db } from '../engine/load.ts'
import type { Card, Step, Target } from '../engine/types.ts'

type P = Record<string, any>
const COLORS = ['red', 'green', 'blue', 'purple', 'black', 'yellow'], STRIKES = ['Strike', 'Slash', 'Ranged', 'Special', 'Wisdom']
const out: Record<string, string[]> = {}
const say = (rule: string, c: Card, detail = '') => (out[rule] ??= []).push(`${c.id}${detail && ` (${detail})`}`)
/** Condiciones que no salen de un "si ..." del texto. */
const NOT_IF = /^(Active|Rested|DonX|AvailableDon|HandXOrMore|TopDeckCountOrMore|HasPreviousTargets|YourTurn|OpponentTurn|PowerXOr|LifeXOrMore)$/
const COND = /^(Life|Opp.*Or(Less|More)|OppRested|Combined|Less|Leader|Hand|Trash|Don.OrM|Don.OrL|Characters|Ally|Board|CostZeroExists|CostXOr|Another|FieldIs|CharacterPower|SelfAny|SelfRested|SelfAttached|TwoChar|Name|TopDeckHas|TopDeckMatches|MyHand|PreviousTargetNow|FirstTurn|Has(Battled)|AnyFace|Face|Facedown|OnlyOpp|Pre|PowerXOr)/

for (const c of Object.values(db)) {
  if (unsupported(c).length || c.text === undefined) continue
  const raw = `${c.text} ${c.trigger ?? ''}`.replace(/[−–－]/g, '-').replace(/\([^)]*\)/g, ' ').replace(/Under the rules[^.]*\./g, '')
  const acts = c.effects?.actionV3s ?? [], steps: Step[] = acts.flatMap((a) => a.steps ?? []), procs: P[] = acts.map((a) => a.proc ?? {}), dets: P[] = steps.map((s) => s.details ?? {}), effs: P[] = steps.map((s) => s.effect ?? {})
  const targets: Target[] = steps.flatMap((s) => [...(s.target ?? []), ...(s.targetOverrides ?? [])]), conds = [...procs, ...dets]
  const again = /Activate this card.s/.test(raw) // el Trigger repite otro efecto: hay de mas, no de menos
  const missing = (rule: string, text: Set<string>, eff: Set<string>) => { const m = [...text].filter((x) => !eff.has(x)); if (m.length) say(rule, c, m.join(' ')) }
  const grab = (re: RegExp, f: (m: RegExpMatchArray) => string) => new Set([...raw.matchAll(re)].map(f))
  const from = (list: P[], keys: string[], sign: string) => list.flatMap((d) => keys.filter((k) => d[k] !== undefined).map((k) => `${sign}${d[k]}`))

  missing('cartas en mano', grab(/(\d+) or (less|more) cards in (?:your|their) hand/g, (m) => `${m[2] === 'less' ? '<=' : '>='}${m[1]}`),
    new Set([...from(conds, ['HandXOrLess'], '<='), ...from(conds, ['HandXOrMore', 'OppHandXOrMore'], '>=')]))
  missing('cartas en descarte', grab(/(\d+) or more cards in your trash/g, (m) => `>=${m[1]}`), new Set(from(conds, ['TrashXOrMore'], '>=')))
  missing('color', grab(/\b(red|green|blue|purple|black|yellow) (?:Char|Event|Stage|card|\{)/g, (m) => m[1]),
    new Set([...targets.flatMap((t) => [...(t.OnlyColors ?? []), ...(t.ColoredEventOverrides ?? [])]), ...conds.flatMap((d) => d.ACOCColorReq ?? [])].map((x) => COLORS[x])))
  missing('atributo', grab(/<(\w+)>/g, (m) => m[1]), new Set([...targets.flatMap((t) => [...(t.OnlyStrikeTypes ?? []), ...(t.StrikeTypeOverrides ?? [])]), ...conds.flatMap((d) => [d.LeaderStrikeTypeRequired, d.PreAllyStrikeType, d.BattlingStrikeType].flat().filter((x) => x !== undefined))].map((x) => STRIKES[x])))
  missing('poder en combate', grab(/([+-]\d+) power during this battle/g, (m) => String(+m[1])), new Set(effs.flatMap((e) => [e.BuffCombatPower, e.BuffCombatXPerPrevTargets].filter(Boolean).map(String))))
  missing('poder en turno', grab(/([+-]\d+) power during this turn/g, (m) => String(+m[1])), new Set(effs.flatMap((e) => [e.BuffPower, e.BuffXPerPrevTargets].filter(Boolean).map(String))))
  const has = (rule: string, re: RegExp, ...keys: string[]) => { const t = re.test(raw), e = [...effs, ...conds].some((x) => keys.some((k) => x[k] !== undefined && x[k] !== false)); if (t !== e) say(rule, c, t ? 'falta' : 'sobra') }
  has('lider multicolor', /Leader is multicolored/, 'LeaderColorCountOrMore')
  has('juega girada', /\b[Pp]lay (?!this turn)[^.]*?\brested\b(?! DON| Char)/, 'DeploysRested')
  has('anula efectos', /[Nn]egate/, 'Silence')
  has('no puede atacar', /cannot attack/, 'CantAttack', 'PassiveCantAttack', 'FieldCantAttack', 'CantAttackOrigCostOrLess')
  has('congela', /will not become active|not become active/, 'Freeze')
  has('imbloqueable', /\[Unblockable\]|opponent cannot activate (?:a )?\[Blocker\]|cannot activate a?\s?\[Blocker\] (?:Character|when)/, 'Unblockable', 'GainUnblockable', 'BlockerMustBeXOrLess')
  has('inmune', /cannot be K\.O\.'d/, 'ImmuneToBattle', 'ImmuneToLeaderStrikes', 'ImmuneToNoncombat', 'OtherCharsImmuneToNoncombatKO', 'GainImmune', 'PreKOEffectOnly')
  has('poder base', /base power (?:becomes|of .{0,90}becomes)/, 'SetBasePower', 'SetBasePowerToOppEnd', 'SetBasePowerToZero')
  has('baraja', /shuffle/, 'ShuffleDeck')
  has('descarta del mazo', /[Tt]rash \d+ cards? from the top of your deck|[Tt]rash the top/, 'MillDeck')
  has('endereza', /\bas active/, 'Activate', 'GainActiveDon')
  has('gana vida', /deck to the top of your Life/, 'Heal', 'TopDeckToLife', 'SendToTopLife', 'SendToBottomLife')

  // Lideres: tantas acciones condicionadas como frases.
  const lead = (raw.match(/if (?:your Leader|the only|you only)\b|\bif your Leader/gi) ?? []).length, leadE = acts.filter((a) => [a.proc ?? {}, ...(a.steps ?? []).map((s) => s.details ?? {})].some((d: P) => Object.keys(d).some((k) => /^Leader|FieldIsOnly/.test(k)))).length
  if (leadE < lead) say('condicion de lider', c, `${leadE} de ${lead}`)
  const ifs = (raw.match(/\b[Ii]f (?!you do\b|they do|this (?:Character|card) would|your .{0,60}would|one of your|that (?:card|Character))[^,:.]*(?:,|:)/g) ?? []), n = conds.reduce((a, d) => a + (Object.keys(d).some((k) => COND.test(k) && !NOT_IF.test(k)) ? 1 : 0), 0) + conds.filter((d) => d.LifeXOrMore > 1).length + conds.filter((d) => d.PowerXOrMore).length
  if (n < ifs.length && !again) say('condiciones "si..."', c, `${n} de ${ifs.length}: ${ifs.join(' / ').slice(0, 150)}`)
  if (leadE > lead && !again && !/of your .{0,60}Leader|Your .{0,40}Leader/.test(raw)) say('lider de sobra', c)

  // DON!! que se dan.
  const give = [...raw.matchAll(/[Gg]ive (?:up to )?(\d+) rested DON!!|up to (\d+) rested DON!! cards? each/g)].reduce((a, m) => Math.max(a, +(m[1] ?? m[2])), 0), gives = Math.max(0, ...acts.map((a) => (a.steps ?? []).filter((s) => s.effect?.AttachRestedDon).length))
  if (give > gives) say('DON!! que da', c, `${gives} de ${give}`)

  for (const a of acts) {
    let opp = false, drew = false
    for (const [i, s] of (a.steps ?? []).entries()) {
      const d: P = s.details ?? {}, e: P = s.effect ?? {}, t = s.target?.[0]
      if (e.ForceOpponent) opp = !opp
      if (a.proc?.Passive && Object.keys(d).some((k) => COND.test(k))) say('pasivo con condicion en el paso', c)
      if ((e.StartTopDeckFromTrash || t?.TrashCard) && t?.EnemyOnly) say('descarte del rival', c, opp ? 'decide el rival' : 'decido yo')
      if (s.targetOverrides?.some((x) => x.DonAreaCard)) say('DON!! en targetOverrides', c)
      // Opcional u obligatorio.
      if (opp && d.FullTargetsRequired && !d.NoCancel) say('obligacion del rival cancelable', c, `paso ${i}`)
      if (!opp && t?.HandCard && (e.TrashCard || e.SendToDeckBottom) && t.TargetCount !== 999) {
        const may = /you may (?:rest [^.:]*and |DON!! -\d+,? ?|return [^.:]*and )?(?:trash|reveal|place)[^.:]*hand/i.test(raw)
        if (!may && !d.NoCancel) say('descarte obligatorio cancelable', c, `paso ${i}`)
        if (d.NoCancel && d.FullTargetsRequired && !drew && !/(?:^|[.\]] )\s*(?:Then, )?[Tt]rash/.test(raw)) say('descarte opcional forzado', c, `paso ${i}`)
        if (may && !d.NoCancel && drew) say('descarte tras robar cancelable', c, `paso ${i}`)
        if (!d.FullTargetsRequired) say('descarte sin exigir el total', c, `paso ${i}`)
      }
      if (e.DrawCards) drew = true
      // De quien es el objetivo.
      if (t && (t.DeployedCharacter || t.StageCard) && !t.FriendlyOnly && !t.EnemyOnly && !t.RequirePreviousTargets && !e.Choices && !/(?:up to \d+|\d+|[Aa]ll|other) (?:\w+ )?(?:Characters?|Stages?|\{[^}]+\} type Characters?)\b(?! cards? from)(?! on your)/.test(raw.replace(/of your( opponent.s)? [^.]*/g, ''))) say('objetivo sin dueño', c, `paso ${i}`)
      if (e.Choices?.some((x: P) => /TopDeckTo/.test(x.ButtonText)) && /at the top or bottom of (?:your|the) deck in any order/.test(raw)) say('arriba o abajo en bloque', c)
      const until = /until the (?:end of your opponent.s next|start of your next)/.test(raw)
      if (e.CantAttack && t?.EnemyOnly && !until && !/cannot attack during this turn/.test(raw)) say('duracion de no atacar', c)
    }
  }
}
for (const [rule, l] of Object.entries(out)) console.log(`\n## ${rule}: ${l.length}\n${l.join(rule.startsWith('condiciones') ? '\n' : ' · ')}`)
