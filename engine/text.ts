// Traduce el texto oficial de una carta a pasos del motor. Es estricto: si sobra una sola palabra, falla y la carta se escribe a mano.
import type { Card, CardAction, Effect, Params, Step, StepDetails, Target } from './types.ts'

const COLORS = ['red', 'green', 'blue', 'purple', 'black', 'yellow'], STRIKES = ['strike', 'slash', 'ranged', 'special', 'wisdom']
export const COST: StepDetails = { Required: true, FullTargetsRequired: [0] }
const MUST: StepDetails = { ...COST, NoCancel: true }

/** Numero de categoria de cada tipo oficial: el que comparten casi todas sus cartas. */
export function categoryNames(cards: Card[]): Record<number, string> {
  const n: Record<number, number> = {}, by: Record<number, Record<string, number>> = {}, total: Record<string, number> = {}
  for (const c of cards) { for (const t of c.types ?? []) total[t] = (total[t] ?? 0) + 1; for (const k of c.simCategories ?? []) { n[k] = (n[k] ?? 0) + 1; for (const t of c.types ?? []) (by[k] ??= {})[t] = (by[k][t] ?? 0) + 1 } }
  return Object.fromEntries(Object.keys(n).map((k) => [k, Object.entries(by[+k] ?? {}).map(([t, x]) => [t, (2 * x) / (n[+k] + total[t])] as const).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '?']))
}

/** Un trozo de efecto: recibe la posicion en la que empieza, para poder saltar. */
type Piece = (at: number) => Step[]
const no = (what: string): never => { throw new Error(what) }

export class Compiler {
  private cats: Record<number, string>
  constructor(cards: Card[]) { this.cats = categoryNames(cards) }

  private category(name: string, including = false): number[] {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ''), want = norm(name)
    const list = Object.entries(this.cats).filter(([, t]) => (including ? norm(t).includes(want) : norm(t) === want)).map(([k]) => +k)
    return list.length ? list : no(`tipo ${name}`)
  }

  /** "up to 1 of your opponent's rested Characters with a cost of 3 or less". "full": hay que elegirlos todos. */
  target(text: string): { t: Target; full: boolean } {
    const t: Target = {}
    let s = text.trim(), full = true, m: RegExpExecArray | null = null
    const eat = (re: RegExp) => { m = re.exec(s); if (m) s = s.slice(m[0].length).trimStart(); return m }
    const cats = (list: number[]) => { t.OnlyCategories = [...(t.OnlyCategories ?? []), ...list] }
    if (eat(/^up to a total of (\d+)|^a total of up to (\d+)|^up to (\d+)/i)) { t.TargetCount = +(m![1] ?? m![2] ?? m![3]); full = false }
    else if (eat(/^(all|each) (of )?/i)) t.AutoAllMatchingTargets = true
    else if (eat(/^any number of /i)) { t.TargetCount = 99; full = false }
    else if (eat(/^(\d+) (of )?/)) t.TargetCount = +m![1]
    else if (/^your (\[|leader|active leader)/i.test(s)) t.AutoAllMatchingTargets = true
    else no(`cantidad: ${text}`)
    eat(/^of /)
    if (eat(/^your opponent's /i)) t.EnemyOnly = true
    else if (eat(/^your (\d+ )?/i)) t.FriendlyOnly = true
    let hand = false, noun = false
    while (s) {
      if (eat(/^(rested|active)\b/i)) { if (m![1].toLowerCase() === 'rested') t.RestedOnly = true; else t.ActiveOnly = true }
      else if (eat(/^(red|green|blue|purple|black|yellow)\b/i)) t.OnlyColors = [...(t.OnlyColors ?? []), COLORS.indexOf(m![1].toLowerCase())]
      else if (eat(/^(?:or )?\{([^}]+)\}( type\b)?/)) cats(this.category(m![1]))
      else if (eat(/^(?:with )?(?:and )?(?:a )?types? including "([^"]+)"/)) cats(this.category(m![1], true))
      else if (eat(/^(?:with )?(?:the )?<(\w+)> attribute/i)) t.OnlyStrikeTypes = [...(t.OnlyStrikeTypes ?? []), STRIKES.indexOf(m![1].toLowerCase())]
      else if (eat(/^Leaders? (?:or|and) (?:up to \d+ of your |\d+ of your )?Characters?( cards?)?/)) { t.Leader = t.DeployedCharacter = true; noun = true }
      else if (eat(/^Leaders?\b/)) { t.Leader = true; noun = true }
      else if (eat(/^Characters? cards?/)) { t.OnlyTypes = [1]; t.DeployedCharacter = true; noun = true }
      else if (eat(/^Characters?\b/)) { t.DeployedCharacter = true; t.OnlyTypes = [1]; noun = true }
      else if (eat(/^Stages?( cards?)?/)) { t.StageCard = true; t.OnlyTypes = [3]; noun = true }
      else if (eat(/^Events?( cards?)?/)) { t.OnlyTypes = [2]; noun = true }
      else if (eat(/^DON!! cards?/)) { t.DonAreaCard = true; noun = true }
      else if (eat(/^cards?\b/)) noun = true
      else if (eat(/^(?:or )?\[([^\]]+)\]/)) { if (/^Trigger$/.test(m![1])) no('Trigger suelto'); t.OnlyNames = [...(t.OnlyNames ?? []), m![1]]; noun = true }
      else if (eat(/^other than (this Character|this card|\[([^\]]+)\])/)) { if (m![2]) t.NotNames = [...(t.NotNames ?? []), m![2]]; else t.NotSelf = true }
      else if (eat(/^(?:with |and )(?:a )?(base )?cost of (\d+) to (\d+)/)) { t[m![1] ? 'OriginalCostOrMore' : 'CostOrMore'] = +m![2]; t[m![1] ? 'OriginalCostOrLess' : 'CostOrLess'] = +m![3] }
      else if (eat(/^(?:with |and )(?:a )?(base )?cost of (\d+)( or less| or more)?/)) this.range(t, m![1] ? 'OriginalCost' : 'Cost', +m![2], m![3])
      else if (eat(/^(?:with |and )(?:a )?(\d+) (base )?power( or less| or more)?/)) this.range(t, m![2] ? 'OriginalPowerX' : 'PowerX', +m![1], m![3])
      else if (eat(/^(?:with |and )(?:a )?cost equal to or less than the number of your opponent's Life cards/)) t.CostOppLifeOrLess = true
      else if (eat(/^(?:with |and )(?:a )?cost equal to or less than the total of your and your opponent's Life cards/)) t.CostCombinedLifeOrLess = true
      else if (eat(/^(?:with |and )a \[Trigger\]/)) t.HasTrigger = true
      else if (eat(/^(?:with |and )no base effect/)) t.HasNoEffects = true
      else if (eat(/^from your (hand|trash|deck)/)) { hand = true; t[m![1] === 'hand' ? 'HandCard' : m![1] === 'trash' ? 'TrashCard' : 'DeckCard'] = true; t.FriendlyOnly = true }
      else no(`objetivo: ${text} >> ${s}`)
    }
    if (!noun) no(`sin nombre: ${text}`)
    if (hand) { if (t.StageCard) t.OnlyTypes = [3]; delete t.DeployedCharacter; delete t.StageCard }
    else { if (t.OnlyNames && !t.DeployedCharacter) { t.DeployedCharacter = t.Leader = true } delete t.OnlyTypes }
    return { t, full }
  }
  private range(t: Target, k: 'Cost' | 'OriginalCost' | 'PowerX' | 'OriginalPowerX', n: number, how?: string) {
    if (how !== ' or more') t[`${k}OrLess`] = n
    if (how !== ' or less') t[`${k}OrMore`] = n
  }

  condition(s: string): Params {
    let m: RegExpExecArray | null = null
    const is = (re: RegExp) => (m = re.exec(s)), n = () => +m![1], more = (k: string) => ({ [k + (/more/.test(m![0]) ? 'OrMore' : 'OrLess')]: n() })
    if (is(/^your Leader has the \{([^}]+)\} type$/)) return { LeaderCategoryRequired: this.category(m![1]) }
    if (is(/^your Leader's type includes "([^"]+)"$/)) return { LeaderCategoryRequired: this.category(m![1], true) }
    if (is(/^your Leader is \[([^\]]+)\]$/)) return { LeaderNameRequired: [m![1]] }
    if (is(/^your Leader is multicolored$/)) return { LeaderColorCountOrMore: 2 }
    if (is(/^your Leader is active$/)) return { LeaderActive: true }
    if (is(/^your Leader has (\d+) power or less$/)) return { LeaderPowerXOrLess: n() }
    if (is(/^you have (\d+) or (less|more) Life cards$/)) return more('LifeX')
    if (is(/^your opponent has (\d+) or (less|more) Life cards$/)) return more('OppLifeX')
    if (is(/^you have less Life cards than your opponent$/)) return { LifeLess: true }
    if (is(/^you and your opponent have a total of (\d+) or less Life cards$/)) return { CombinedLifeXOrLess: n() }
    if (is(/^you have a total of (\d+) or less cards in your Life area and hand$/)) return { LifePlusHandXOrLess: n() }
    if (is(/^you have (\d+) or (more|less) DON!! cards on your field$/)) return more('DonX')
    if (is(/^you have (\d+) DON!! cards on your field$/)) return { DonXOrMore: n(), DonXOrLess: n() }
    if (is(/^your opponent has (\d+) or more DON!! cards on their field$/)) return { OppDonXOrMore: n() }
    if (is(/^you have (\d+) or more active DON!! cards$/)) return { AvailableDon: n() }
    if (is(/^all of your DON!! cards are rested$/)) return { AllDonRested: true }
    if (is(/^you have (\d+) or (less|more) cards in your (hand|trash|deck)$/)) return more({ hand: 'HandX', trash: 'TrashX', deck: 'DeckX' }[m![3]]!)
    if (is(/^your opponent has (\d+) or more cards in their hand$/)) return { OppHandXOrMore: n() }
    if (is(/^your opponent has (\d+) or more rested Characters$/)) return { OppRestedCharacters: n() }
    if (is(/^you have (\d+) or more rested Characters$/)) return { SelfRestedCharacters: n() }
    if (is(/^you have (\d+) or (more|less) Characters$/)) return more('Characters')
    if (is(/^you have a Character with a cost of (\d+) or more$/)) return { AllyCostOrMore: n() }
    if (is(/^you have a Character with (\d+) power or more$/)) return { CharacterPowerXOrMore: n() }
    if (is(/^you have a Character with (\d+) power or more other than this Character$/)) return { OtherAllyPowerXOrMore: n() }
    if (is(/^there is a Character with a cost of 0$/)) return { CostZeroExists: true }
    if (is(/^you have (?:a )?\[([^\]]+)\](?: Character)?(?: other than this Character)?$/)) return { NameInYourDeploy: [m![1]], ...(/other than/.test(s) ? { NotThisCard: true } : {}) }
    if (is(/^you don't have \[([^\]]+)\]$/)) return { NameNotInYourDeploy: [m![1]] }
    if (is(/^you have a \{([^}]+)\} type Character$/)) return { CategoryInPlayRequired: this.category(m![1]) }
    if (is(/^the only Characters on your field are \{([^}]+)\} type Characters$/)) return { FieldIsOnlyCategory: this.category(m![1]) }
    if (is(/^this Character has (\d+) power or more$/)) return { PowerXOrMore: n() }
    if (is(/^this Character is rested$/)) return { Rested: true }
    return no(`condicion: ${s}`)
  }

  // ---------- Efectos ----------

  private one(details: StepDetails | undefined, effect: Effect, target?: Target, targetOverrides?: Target[]): Piece { return () => [{ details, target: target && [target], targetOverrides, effect }] }
  private on(np: string, effect: Effect, more: Target = {}): Piece {
    const { t, full } = this.target(np)
    return this.one(full && !t.AutoAllMatchingTargets ? MUST : { NoCancel: true }, effect, { ...t, ...more })
  }
  private duration(s: string): 'turn' | 'battle' | 'start' { return s === 'during this turn' ? 'turn' : s === 'during this battle' ? 'battle' : s === 'until the start of your next turn' ? 'start' : no(`duracion: ${s}`) }

  /** Una frase sin su condicion. */
  effect(s: string): Piece[] {
    let m: RegExpExecArray | null = null
    const is = (re: RegExp) => (m = re.exec(s)), n = (i = 1) => +m![i], DUR = '(during this turn|during this battle|until the start of your next turn)'
    const one = (e: Effect, d?: StepDetails) => [this.one(d, e)], buff = { turn: 'BuffPower', battle: 'BuffCombatPower', start: 'BuffPowerToMyStart' }
    const HANDS: Target = { HandCard: true, FriendlyOnly: true, TargetCount: 1 }
    const look = (from: Effect, take: string, then: Effect): Piece[] => { const { t } = this.target(take); delete t.DeployedCharacter; delete t.StageCard; delete t.Leader; return [this.one(undefined, from), this.one({ NoCancel: true }, then, { ...t, OnlyTypes: / Character /.test(` ${take} `) ? [1] : / Event /.test(` ${take} `) ? [2] : t.OnlyTypes, TopDeckCard: true })] }

    if (is(/^draw (\d+) cards?$/i)) return one({ DrawCards: n() })
    if (is(/^draw (\d+) cards? and trash (\d+) cards? from your hand$/i)) return [...one({ DrawCards: n() }), this.one(MUST, { TrashCard: true }, { ...HANDS, TargetCount: n(2) })]
    if (is(/^draw (\d+) cards? and place (\d+) cards? from your hand at the bottom of your deck( in any order)?$/i)) return [...one({ DrawCards: n() }), this.one(MUST, { SendToDeckBottom: true }, { ...HANDS, TargetCount: n(2) })]
    if (is(/^draw (\d+) cards? if (.+)$/i)) return [this.one(this.condition(m![2]), { DrawCards: n() })]
    if (is(/^add up to 1 DON!! card from your DON!! deck and (set it as active|rest it)$/i)) {
      const k = m![1] === 'rest it' ? 'Rested' : 'Active'
      return [(at) => [{ details: { NoCancel: true, Required: true }, effect: { Choices: [{ ButtonText: `1${k}Don`, JumpToStep: at + 1 }, { ButtonText: `0${k}Don`, JumpToStep: at + 2 }] } }, { effect: { [`Gain${k}Don`]: 1 } }]]
    }
    if (is(/^add (up to )?1 card from the top of your deck to the top of your Life cards$/i)) return m![1]
      ? [(at) => [{ details: { NoCancel: true }, effect: { Choices: [{ ButtonText: 'Gain1Life', JumpToStep: at + 1 }, { ButtonText: 'Gain0Life', JumpToStep: at + 2 }] } }, { effect: { Heal: 1 } }]] : one({ Heal: 1 })
    if (is(/^look at (?:up to )?(\d+) cards from the top of your deck; (?:reveal )?(up to \d+ .+) and add (?:it|them) to your hand$/i)) return look({ StartTopDeck: n() }, m![2], { SendToHand: true })
    if (is(/^look at (\d+) cards from the top of your deck; play (up to 1 .+)$/i)) return look({ StartTopDeck: n() }, m![2], { DeployCharacter: true })
    if (is(/^look at (\d+) cards from the top of your deck and place them at the top or bottom of the deck in any order$/i)) return [...one({ StartTopDeck: n() }), ...one({ TopDeckToEither: true })]
    if (is(/^place the rest at the bottom of your deck in any order$/i)) return one({ TopDeckToDeckBottom: true })
    if (is(/^place the rest at the top or bottom of the deck in any order$/i)) return one({ TopDeckToEither: true })
    if (is(/^trash the rest$/i)) return one({ TrashTopDeck: true })
    if (is(/^shuffle your deck$/i)) return one({ ShuffleDeck: true })
    if (is(/^trash (\d+) cards? from the top of your deck$/i)) return one({ MillDeck: n() })
    if (is(/^you may trash (\d+) cards? from the top of your deck$/i)) return [(at) => [{ details: { NoCancel: true }, effect: { Choices: [{ ButtonText: 'Mill', JumpToStep: at + 1 }, { ButtonText: 'NoMill', JumpToStep: at + 2 }] } }, { effect: { MillDeck: n() } }]]
    if (is(/^your opponent trashes (\d+) cards? from their hand$/i)) return [...one({ ForceOpponent: true }), this.one(MUST, { TrashCard: true }, { ...HANDS, TargetCount: n() }), ...one({ ForceOpponent: true })]
    if (is(/^your opponent returns (\d+) DON!! cards? from their field to their DON!! deck$/i)) return [...one({ ForceOpponent: true }), this.one(MUST, { DonMinus: n() }, { DonAreaCard: true, FriendlyOnly: true }), ...one({ ForceOpponent: true })]
    if (is(/^play this card$/i)) return one({ DeploySelf: true })
    if (is(/^(set|rest) this (Character|Leader) as active$/i)) return [this.one(undefined, { Activate: true }, { AutoSelf: true })]
    if (is(/^rest this Character$/i)) return one({ RestSelf: true })
    if (is(/^add 1 card from the top of your Life cards to your hand$/i)) return one({ TakeTopLife: true })
    if (is(/^trash up to (\d+) cards? from the top of your opponent's Life cards$/i)) return [(at) => [{ details: { NoCancel: true }, effect: { Choices: [{ ButtonText: 'Trash1Life', JumpToStep: at + 1 }, { ButtonText: 'Trash0Life', JumpToStep: at + 2 }] } }, { effect: { TrashOppLife: n() } }]]
    if (is(/^your opponent cannot activate (?:a )?\[Blocker\] during this battle$/i)) return [this.one(undefined, { GainUnblockable: true }, { AutoSelf: true })]
    if (is(/^your opponent cannot activate (?:a )?\[Blocker\] Character that has (\d+) or less power during this battle$/i)) return one({ NoBlockerPower: n() })
    if (is(/^your opponent cannot activate the \[Blocker\] of any Character with a cost of (\d+) or less during this battle$/i)) return one({ NoBlockerCost: n() })

    // Dar poder, coste o palabras clave
    if (is(new RegExp(`^(this (?:Character|Leader|card)|its?|that card) gains? (.+?) ${DUR}$`, 'i'))) return [this.one(undefined, this.gains(m![2], this.duration(m![3])), /^(it|that card)$/i.test(m![1]) ? { AutoCopyPreviousTargets: true } : { AutoSelf: true })]
    if (is(new RegExp(`^(.+?) gains? (.+?) ${DUR}$`, 'i'))) return [this.on(m![1], this.gains(m![2], this.duration(m![3])))]
    if (is(new RegExp(`^give (.+?) ([+-]\\d+) (power|cost) ${DUR}$`, 'i'))) return [this.on(m![1], m![3] === 'cost' ? (m![4] === 'during this turn' ? { ChangeCost: n(2) } : no(s)) : { [buff[this.duration(m![4])]]: n(2) })]
    if (is(/^give this Character up to (\d+) rested DON!! cards?$/i)) return Array.from({ length: n() }, () => this.one(undefined, { AttachRestedDon: true }, { AutoSelf: true }))
    if (is(/^give up to (\d+) rested DON!! cards? to (.+)$/i)) {
      const { t } = this.target(m![2].replace(/^your Leader or 1 of your Characters$/, '1 of your Leader or Character cards').replace(/^1 of your Leader or/, '1 of your Leader or')), k = n()
      return Array.from({ length: k }, (_, i) => this.one({ NoCancel: true, ...(i ? { HasPreviousTargets: true } : {}) }, { AttachRestedDon: true }, { ...t, ...(i ? { RequirePreviousTargets: true } : {}) }))
    }

    // Verbos sobre cartas
    if (is(/^KO (.+)$/i)) return this.several(m![1], { KOCard: true })
    if (is(/^rest (.+)$/i)) return this.several(m![1], { Rest: true }, { ActiveOnly: true })
    if (is(/^set (.+) as active( at the end of this turn)?$/i)) return m![2] ? one({ TurnEndActivateDon: +(/^up to (\d+) of your DON!! cards$/.exec(m![1]) ?? no(s))[1] }) : [this.on(m![1], { Activate: true }, /DON!!/.test(m![1]) ? { RestedOnly: true } : {})]
    if (is(/^return (.+) to (?:the owner's|your) hand$/i)) return [this.on(m![1], { SendToHand: true })]
    if (is(/^place (.+) at the bottom of (?:the owner's|your|its owner's) deck(?: in any order)?$/i)) return [this.on(m![1], { SendToDeckBottom: true })]
    if (is(/^trash (.+ from your hand)$/i)) return [this.on(m![1], { TrashCard: true })]
    if (is(/^add (.+ from your trash) to your hand$/i)) return this.fromPile(m![1], { SendToHand: true })
    if (is(/^(?:reveal|add) (.+ from your deck)(?: and add it)? to your hand$/i)) return this.fromPile(m![1], { SendToHand: true })
    if (is(/^play (.+?)( rested)?$/i)) { const e = { DeployCharacter: true, ...(m![2] ? { DeploysRested: true } : {}) }; return /from your (trash|deck)/.test(m![1]) ? this.fromPile(m![1], e) : [this.on(m![1], /from your hand/.test(m![1]) ? e : no(s))] }
    if (is(/^add (.+) to the top or bottom of (?:your opponent's|the owner's) Life cards face-up$/i)) {
      const a = this.on(m![1], { SendToTopLife: true, ForcedFaceUp: true }), b = this.on(m![1], { SendToBottomLife: true, ForcedFaceUp: true })
      return [(at) => [{ details: { NoCancel: true }, effect: { Choices: [{ ButtonText: 'AddTopLife', JumpToStep: at + 1 }, { ButtonText: 'AddBottomLife', JumpToStep: at + 3 }] } }, ...a(0), { effect: { Choices: [{ ButtonText: 'Continue', JumpToStep: at + 4 }] } }, ...b(0)]]
    }
    if (is(/^add (.+) to the top of your opponent's Life cards face-up$/i)) return [this.on(m![1], { SendToTopLife: true, ForcedFaceUp: true })]
    if (is(/^activate this card's \[(Main|Counter)\] effect$/i)) return [() => no('copia')]
    return no(`efecto: ${s}`)
  }
  private several(list: string, e: Effect, more: Target = {}): Piece[] {
    return list.split(/ and (?=up to )/).map((x, i) => { const p = this.on(x, e, more); return i ? (at) => p(at).map((st) => ({ ...st, target: [{ ...st.target![0], NoUsingPreviousTargets: true }] })) : p })
  }
  /** Busca en el descarte o en el mazo enseñando solo las cartas que valen. */
  private fromPile(np: string, e: Effect): Piece[] {
    const { t } = this.target(np), deck = !!t.DeckCard, n = t.TargetCount!
    const filter = { ...t }; delete filter.TargetCount
    return [this.one(undefined, { [deck ? 'StartTopDeckFromDeck' : 'StartTopDeckFromTrash']: true }, filter), this.one({ NoCancel: true, TopDeckCountOrMore: 1 }, e, { TargetCount: n, TopDeckCard: true, FriendlyOnly: true }), this.one(undefined, { CleanUpTopDeck: true, ...(deck ? { ShuffleDeck: true } : {}) })]
  }
  /** "[Double Attack] and +1000 power" */
  private gains(s: string, dur: 'turn' | 'battle' | 'start'): Effect {
    const e: Effect = {}
    for (const x of s.replace(/^an additional /, '').split(' and ')) {
      const p = /^([+-]\d+) power$/.exec(x), k = /^\[(.+)\]$/.exec(x)
      if (p) e[{ turn: 'BuffPower', battle: 'BuffCombatPower', start: 'BuffPowerToMyStart' }[dur]] = +p[1]
      else if (k && dur !== 'start') e[({ Rush: 'GainRush', Banish: 'GainBanish', 'Double Attack': 'GainDoubleAttack', Blocker: 'GainBlocker' } as Record<string, string>)[k[1]] ?? no(x)] = true
      else no(`gana: ${x}`)
    }
    return e
  }

  /** Frases completas, con sus "si..." y "despues...". */
  sentences(text: string): Piece[] {
    const out: Piece[] = [], list = text.replace(/\.\s*$/, '').split(/\.\s+|; (?=then)/)
    for (const [i, raw] of list.entries()) {
      let s = raw.trim().replace(/^then, /i, '').replace(/^then /, ''), cond: Params = {}
      const c = /^if (.+?), (?!you may add)(.+)$/i.exec(s)
      if (c) { cond = this.condition(c[1]); s = c[2] }
      const p = this.clause(s)
      // La condicion de la primera frase vale para todo el efecto; las de despues, solo para la suya.
      if (c && !i) out.push(this.one({ Required: true, ...cond }, {}), ...p)
      else if (c) out.push(...p.map((q): Piece => (at) => q(at).map((st) => ({ ...st, details: { ...st.details, ...cond } }))))
      else out.push(...p)
    }
    return out
  }
  /** Una frase, o varias unidas por "and" / "then". */
  private clause(s: string): Piece[] {
    try { return this.effect(s) } catch (first) {
      for (const m of s.matchAll(/, then |,? and /g)) {
        const a = s.slice(0, m.index), b = s.slice(m.index + m[0].length)
        try { return [...this.clause(a), ...this.clause(b)] } catch { /* prueba el siguiente corte */ }
      }
      throw first
    }
  }

  // ---------- Costes ----------

  private cost(s: string, activate: boolean, proc: Params): Piece[] {
    let m: RegExpExecArray | null = null
    const is = (re: RegExp) => (m = re.exec(s)), ask: StepDetails = activate ? {} : { Required: true, ConfirmAction: true }
    if (is(/^([➀➁➂➃①②③④])$/)) { const n = ('➀➁➂➃'.indexOf(m![1]) + 1) || ('①②③④'.indexOf(m![1]) + 1); return [this.one({ Required: true, AvailableDon: n, ...ask }, { DonTap: n })] }
    if (is(/^DON!! -(\d+)$/)) return [this.one(COST, { DonMinus: +m![1] }, { DonAreaCard: true, FriendlyOnly: true })]
    if (is(/^rest this (Character|Stage|Leader)$/)) { proc.Active = true; return [this.one(ask, { RestSelf: true })] }
    if (is(/^trash this (Character|Stage)$/)) return [this.one(ask, { TrashSelf: true })]
    if (is(/^rest your (?:1 )?Leader$/)) return [this.one(COST, { Rest: true }, { TargetCount: 1, Leader: true, FriendlyOnly: true, ActiveOnly: true })]
    if (is(/^give your 1 active Leader (-\d+) power during this turn$/)) return [this.one(COST, { BuffPower: +m![1] }, { TargetCount: 1, Leader: true, FriendlyOnly: true, ActiveOnly: true })]
    if (is(/^add 1 card from your Life area to your hand$/)) return [this.one({ ...ask, Required: true, LifeXOrMore: 1 }, { TakeTopLife: true })]
    if (is(/^(add|trash) 1 card from the top or bottom of your Life cards( to your hand)?$/)) {
      const k = m![1] === 'add' ? 'Take' : 'Trash'
      return [(at) => [{ details: { Required: true, LifeXOrMore: 1 }, effect: { Choices: [{ ButtonText: `${k}TopLife`, JumpToStep: at + 1 }, { ButtonText: `${k}BottomLife`, JumpToStep: at + 3 }] } }, { effect: { [`${k}TopLife`]: true } }, { effect: { Choices: [{ ButtonText: 'Continue', JumpToStep: at + 4 }] } }, { effect: { [`${k}BottomLife`]: true } }]]
    }
    if (is(/^(?:place|return) (\d+) cards(.*) from your trash (?:at|to) the bottom of your deck in any order$/)) {
      const f = m![2] ? this.target(`1 card${m![2]} from your trash`).t : { TrashCard: true, FriendlyOnly: true } as Target; delete f.TargetCount
      return [this.one(undefined, { StartTopDeckFromTrash: true }, f), this.one(COST, { SendToDeckBottom: true }, { TargetCount: +m![1], TopDeckCard: true, FriendlyOnly: true }), this.one(undefined, { CleanUpTopDeck: true })]
    }
    for (const [re, e, more] of [[/^(?:trash) (\d+ .+ from your hand)$/, { TrashCard: true }, {}], [/^trash (\d+ of your .+)$/, { TrashCard: true }, {}], [/^place (\d+ .+) at the bottom of your deck(?: in any order)?$/, { SendToDeckBottom: true }, {}],
      [/^return (\d+ .+) to (?:your|the owner's) hand$/, { SendToHand: true }, {}], [/^rest (\d+ of your .+)$/, { Rest: true }, { ActiveOnly: true }], [/^KO (\d+ of your .+)$/, { KOCard: true }, {}]] as [RegExp, Effect, Target][])
      if (is(re)) return [this.one(COST, e, { ...this.target(m![1]).t, ...more, FriendlyOnly: true })]
    return no(`coste: ${s}`)
  }

  // ---------- Habilidades ----------

  private passive(s: string): { proc: Params; steps: Step[] } {
    let m: RegExpExecArray | null = null, proc: Params = {}
    const is = (re: RegExp) => (m = re.exec(s))
    if (is(/^if (.+?), (.+)$/i)) { proc = this.condition(m![1]); s = m![2] } else if (is(/^(this .+) if (.+)$/i)) { proc = this.condition(m![2]); s = m![1] }
    const KEY: Record<string, string> = { Rush: 'Rush', Blocker: 'Blocker', Banish: 'Banish', 'Double Attack': 'DoubleAttack' }, st = (effect: Effect, target?: Target) => ({ proc, steps: [{ effect, target: target && [target] }] })
    if (is(/^this (?:Character|Leader) gains (.+)$/i)) {
      const e: Effect = {}
      for (const x of m![1].split(' and ')) { const p = /^([+-]\d+) power$/.exec(x), k = /^\[(.+)\]$/.exec(x); if (p) e.PassivePowerChange = +p[1]; else e[KEY[k?.[1] ?? ''] ?? no(`pasivo: ${x}`)] = true }
      return st(e)
    }
    const group = (np: string) => { const { t } = this.target(np.replace(/^your /i, 'all of your ')); delete t.AutoAllMatchingTargets; return t }
    if (is(/^this Character can also attack (?:your opponent's )?active Characters$/i)) return st({ CanAttackActive: true })
    if (is(/^this Character cannot be KO'd in battle$/i)) return st({ ImmuneToBattle: true })
    if (is(/^this Character cannot be KO'd by effects$/i)) return st({ ImmuneToNoncombat: true })
    if (is(/^this Character cannot be KO'd in battle by <(\w+)> attribute (Characters|cards)$/i)) return st({ ImmuneToStrikes: [STRIKES.indexOf(m![1].toLowerCase())] })
    if (is(/^this Leader cannot attack$/i)) return st({ PassiveCantAttack: true })
    if (is(/^give all of your opponent's Characters ([+-]\d+) cost$/i)) return st({ OpponentFieldCostChange: +m![1] })
    if (is(/^give all of your opponent's Characters ([+-]\d+) power$/i)) return st({ FieldPowerBuff: +m![1] }, { DeployedCharacter: true, EnemyOnly: true })
    if (is(/^(your .+|all of your .+) gains? ([+-]\d+) power$/i)) { const t = group(m![1]); return st({ FieldPowerBuff: +m![2] }, t) }
    if (is(/^(your .+|all of your .+) gains? \[(Rush|Blocker)\]$/i)) { const t = group(m![1]); return st({ [`Field${m![2]}`]: true }, t) }
    return no(`pasivo: ${s}`)
  }

  /** Efecto completo de la carta, o la lista de lo que no se entiende. */
  card(c: Card): { actions?: CardAction[]; why?: string } {
    try {
      const actions: CardAction[] = []
      const norm = (x: string) => x.replace(/[−–]/g, '-').replace(/[’`]/g, "'").replace(/[＜]/g, '<').replace(/[＞]/g, '>').replace(/K\.O\./g, 'KO').replace(/\((?!Galdino|Bentham|Crocodile)[^)]*\)/g, ' ').replace(/Also treat this card's name as \[[^\]]+\] according to the rules\./, ' ').replace(/Under the rules of this game, you may have any number of this card in your deck\./, ' ').replace(/\s+/g, ' ').trim()
      const HEAD: Record<string, Params> = { 'On Play': { OnPlay: true }, 'When Attacking': { OnAttack: true }, 'On KO': { OnKO: true }, 'On Block': { OnBlock: true }, "On Your Opponent's Attack": { OnOpponentAttack: true }, 'End of Your Turn': { EndOfTurn: true }, 'Activate: Main': { ActivateMain: true },
        Main: { ActivateMain: true }, Counter: { Counter: true }, 'Your Turn': { YourTurn: true }, "Opponent's Turn": { OpponentTurn: true }, 'Once Per Turn': { OncePerTurn: true }, Trigger: { Trigger: true } }
      const bodies: Record<string, string> = {}
      const ability = (raw: string) => {
        let s = raw.trim()
        const proc: Params = {}
        for (let m; (m = /^\/?\s*\[([^\]]+)\]\s*/.exec(s)); s = s.slice(m[0].length)) {
          const d = /^DON!! x(\d)$/i.exec(m[1])
          if (d) proc.DonX = +d[1]; else if (HEAD[m[1]]) Object.assign(proc, HEAD[m[1]])
          else if (/^(Rush|Blocker|Banish|Double Attack)$/.test(m[1])) { if (proc.OnPlay || proc.OnAttack) no('palabra clave'); actions.push({ proc: { Passive: true, ...proc }, steps: [{ effect: { [m[1].replace(' ', '')]: true } }] }) }
          else break
        }
        if (!s) return
        const timed = ['OnPlay', 'OnAttack', 'OnKO', 'OnBlock', 'OnOpponentAttack', 'EndOfTurn', 'ActivateMain', 'Counter', 'Trigger'].filter((k) => proc[k])
        if (!timed.length) { for (const x of s.replace(/\.\s*$/, '').split(/\.\s+/)) { const p = this.passive(x); actions.push({ proc: { Passive: true, ...proc, ...p.proc }, steps: p.steps }) } return }
        const again = /^Activate this card's \[(Main|Counter)\] effect\.?$/.exec(s)
        if (again) s = bodies[again[1]] ?? no('sin efecto que copiar')
        for (const k of [['ActivateMain', 'Main'], ['Counter', 'Counter']] as const) if (proc[k[0]]) bodies[k[1]] = s
        const steps: Step[] = [], add = (list: Piece[]) => { for (const p of list) steps.push(...p(steps.length)) }
        if (proc.Trigger) steps.push({ effect: { TrashSelf: true } })
        else if (c.type === 'Event') steps.push({ effect: { TrashSelf: true, ...(c.cost ? { DonTap: c.cost } : {}) } })
        const cost = /^((?:[➀➁➂➃①②③④]|DON!! -\d+|You (?:may|can) )[^:]*?):\s*(.*)$/.exec(s)
        if (cost) {
          const parts = cost[1].trim().split(/(?<=^(?:[➀➁➂➃①②③④]|DON!! -\d+)),?\s*/).filter(Boolean).flatMap((x) => { const y = x.trim().replace(/^You (may|can) /, ''); const joint = (z: string): string[] => { try { this.cost(z, true, {}); return [z] } catch (e) { const i = z.indexOf(' and '); if (i < 0) throw e; return [z.slice(0, i), ...joint(z.slice(i + 5))] } }; return joint(y) })
          const wait = (x: string) => +/^rest this|^trash this/.test(x) // primero lo que se puede cancelar
          for (const x of parts.sort((a, b) => wait(a) - wait(b))) add(this.cost(x, !!proc.ActivateMain, proc))
          s = cost[2]
        }
        add(this.sentences(s)); actions.push({ proc, steps })
      }
      const text = norm(c.text ?? '')
      for (const a of text.split(/(?=(?<=^|[.\]] ?|[.] )\[(?:On Play|When Attacking|On KO|On Block|On Your Opponent's Attack|End of Your Turn|Activate: Main|Main|Counter|Your Turn|Opponent's Turn|DON!! x\d|Trigger|Once Per Turn)\])/).reduce<string[]>((l, x) => { const last = l.at(-1); if (last !== undefined && /^(\/?\s*\[[^\]]+\]\s*\/?\s*)*$/.test(last)) l[l.length - 1] = last + x; else l.push(x); return l }, [])) if (a.trim()) ability(a)
      if (c.trigger && !/\[Trigger\] /.test(text)) ability(norm(c.trigger).replace(/^(?!\[Trigger\])/, '[Trigger] '))
      return { actions }
    } catch (e) { return { why: (e as Error).message } }
  }
}
