// Motor de reglas: sin pantalla ni red. Misma semilla + mismas acciones = misma partida.
import { type Action, type Card, type CardAction, type CardDb, type Deck, type DonSource, type EffectTask, type Inst, type Leave, type Mod, type Params, type Player, type PlayerId, type State, type Step, type Target, type Task, baseId } from './types.ts'

const CARD_TYPES = ['Leader', 'Character', 'Event', 'Stage']
const COLORS = ['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow']
const STRIKES = ['Strike', 'Slash', 'Ranged', 'Special', 'Wisdom']
export const MAX_CHARS = 5
const END = 999 // paso que no existe: el efecto termina
export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0)

/** Los datos escriben algunos nombres de otra forma ("Monkey D. Luffy", "Izou"). */
const ALIAS: Record<string, string> = {
  izou: 'izo', buenafiesta: 'buenafesta', sangoro: 'sangorou', nefertarivivi: 'nefeltarivivi', lulusiakingdom: 'luluciakingdom', doctorhogback: 'drhogback', kozukimomonosuke: 'kouzukimomonosuke',
  themanwiththeworldsgreatestbrain: 'hepossessestheworldsmostbrilliantmind', crackersoldier: 'biscuitwarrior', thisismyage: 'myerabegins', icanneverforgiveanyonewholaughsatmyfamily: 'idonotforgivethosewholaughatmyfamily',
  iamthemanwhowillbecomeanavyofficer: 'imgonnabeanavyofficer', captainsassemble: 'captainsassembled', stshalria: 'saintshalria', mr2bonclaybentham: 'mr2bonkureibentham', noahsark: 'thearknoah', montblancnorland: 'montblancnoland', divinesoldier: 'heavenlywarriors', kungfudugong: 'kungfujugon',
}
export const nameKey = (n: string) => { const k = n.toLowerCase().replace(/[^a-z0-9]/g, ''); return ALIAS[k] ?? k }
const nameCache = new WeakMap<Card, string[]>()
/** Su nombre y los que dice "also treat this card's name as [X] and [Y]". */
const names = (c: Card) => {
  let l = nameCache.get(c)
  if (!l) nameCache.set(c, l = [nameKey(c.name), ...[.../treat this card.s name as ((?:\[[^\]]+\](?: and )?)+)/i.exec(c.text ?? '')?.[1].matchAll(/\[([^\]]+)\]/g) ?? []].map((m) => nameKey(m[1]))])
  return l
}
/** "Se trata como una carta con todos los nombres, tipos y atributos". */
const ANY = 'P-999'
const named = (c: Card, list: string[]) => c.id === ANY || list.some((n) => names(c).includes(nameKey(n)))
const inCats = (c: Card, cats: number[]) => c.id === ANY || cats.some((x) => c.simCategories?.includes(x))
const inColors = (c: Card, colors: number[]) => colors.some((x) => c.colors.includes(COLORS[x]))
const strikes = (c: Card, list: number[]) => c.id === ANY || list.some((x) => c.attributes?.includes(STRIKES[x]))

// ---------- Condiciones ----------

interface Ctx { me: PlayerId; src: number; d: Params; prev: number[]; cost?: number }
const chars = (g: Game, x: Ctx) => g.s.players[x.me].chars
const life = (g: Game, p: PlayerId) => g.s.players[p].life
const baseCount = (g: Game, x: Ctx, list: { sString: string; iCount: number }[], exact: boolean) => {
  const ok = (e: { sString: string; iCount: number }) => chars(g, x).some((u) => named(g.card(u), [e.sString]) && (exact ? g.basePower(u) === e.iCount : g.basePower(u) >= e.iCount))
  return x.d.RequireAll ? list.every(ok) : list.some(ok)
}
const face = (g: Game, x: Ctx, n: number, up: boolean, bottom = false) => {
  const l = life(g, x.me); return l.length >= n && (bottom ? l.slice(-n) : l.slice(0, n)).every((u) => g.inst(u).faceUp === up)
}
const foes = (g: Game, x: Ctx) => g.s.players[other(x.me)].chars
const both = (g: Game) => [...g.s.players[0].chars, ...g.s.players[1].chars]
const leader = (g: Game, x: Ctx, p = x.me) => g.s.players[p].leader
const events = (g: Game, x: Ctx) => g.s.players[x.me].trash.filter((u) => g.card(u).type === 'Event').length
const zeroOr = (g: Game, list: number[], v: number) => list.some((u) => g.cost(u) === 0 || g.cost(u) >= v)
const CONDS: Record<string, (g: Game, v: any, x: Ctx) => boolean> = {
  /** [objetivo, minimo, maximo]: cuantas cartas del campo cumplen. Para las cartas escritas a mano. */
  Count: (g, [t, min, max = 99], x) => { const n = [...g.field(0), ...g.field(1)].filter((u) => g.matches(u, t, x.src, x.me)).length; return n >= min && n <= max },
  Look: (g, t, x) => g.s.look.some((u) => g.matches(u, t, x.src, x.me)),
  // la propia carta
  DonX: (g, v, x) => g.inst(x.src).don >= v,
  Active: (g, _, x) => !g.inst(x.src).rested,
  Rested: (g, _, x) => g.inst(x.src).rested,
  PowerXOrMore: (g, v, x) => g.power(x.src) >= v,
  FirstTurnOnly: (g, _, x) => g.inst(x.src).playedTurn === g.s.turn,
  HasBattledCharacter: (g, _, x) => g.has(x.src, 'Battled'),
  MyCostXOrMore: (g, v, x) => g.cost(x.src) >= v,
  OnBoard: (g, _, x) => g.inst(x.src).zone === 'field',
  CanUseOnPlays: (g, _, x) => !g.has(leader(g, x), 'NoOnPlays'),
  AttackerHasStrikeTypes: (g, v) => !!g.s.battle && g.attribute(g.s.battle.attacker, v),
  AttackerHasCardTypes: (g, v) => !!g.s.battle && v.includes(CARD_TYPES.indexOf(g.card(g.s.battle.attacker).type)),
  // turno
  YourTurn: (g, _, x) => g.s.active === x.me,
  OpponentTurn: (g, _, x) => g.s.active !== x.me,
  TurnXOrLater: (g, v) => Math.ceil(g.s.turn / 2) >= v,
  // DON!!
  AvailableDon: (g, v, x) => g.s.players[x.me].don.active >= v,
  DonXOrMore: (g, v, x) => g.donTotal(x.me) >= v || (x.d.OrDonIsZero && g.donTotal(x.me) === 0),
  DonXOrLess: (g, v, x) => g.donTotal(x.me) <= v,
  OppDonXOrMore: (g, v, x) => g.donTotal(other(x.me)) >= v,
  OppDonXOrLess: (g, v, x) => g.donTotal(other(x.me)) <= v,
  EitherDonXOrMore: (g, v) => g.donTotal(0) >= v || g.donTotal(1) >= v,
  DonXLessThanOpp: (g, v, x) => g.donTotal(x.me) + v <= g.donTotal(other(x.me)),
  LessThanXAvailableDon: (g, v, x) => g.s.players[x.me].don.active <= v,
  AllDonRested: (g, _, x) => !g.s.players[x.me].don.active,
  OppRestedDon: (g, v, x) => g.s.players[other(x.me)].don.rested >= v,
  OppAttachedDon: (g, v, x) => g.field(other(x.me)).reduce((a, u) => a + g.inst(u).don, 0) >= v,
  SelfLeaderAttachedDon: (g, v, x) => g.inst(leader(g, x)).don >= v,
  LessDon: (g, _, x) => g.donTotal(x.me) < g.donTotal(other(x.me)),
  LessOrEqDon: (g, _, x) => g.donTotal(x.me) <= g.donTotal(other(x.me)),
  SelfRestedDon: (g, v, x) => g.s.players[x.me].don.rested >= v,
  SelfAttachedDon: (g, v, x) => g.field(x.me).reduce((a, u) => a + g.inst(u).don, 0) >= v,
  // vida
  LifeXOrLess: (g, v, x) => life(g, x.me).length <= v,
  LifeXOrMore: (g, v, x) => life(g, x.me).length >= v,
  LifeIsZero: (g, _, x) => !life(g, x.me).length,
  ZeroLife: (g, _, x) => !life(g, x.me).length,
  EitherPlayerZeroLife: (g) => !life(g, 0).length || !life(g, 1).length,
  OppLostLife: (g, _, x) => g.s.players[other(x.me)].lifeLost === g.s.turn,
  LifePlusHandXOrLess: (g, v, x) => life(g, x.me).length + g.s.players[x.me].hand.length <= v,
  LessLife: (g, _, x) => life(g, x.me).length < life(g, other(x.me)).length,
  CombinedLifeXOrMore: (g, v) => life(g, 0).length + life(g, 1).length >= v,
  LifeLess: (g, _, x) => life(g, x.me).length < life(g, other(x.me)).length,
  LifeLessOrEqual: (g, _, x) => life(g, x.me).length <= life(g, other(x.me)).length,
  LessOrEqLife: (g, _, x) => life(g, x.me).length <= life(g, other(x.me)).length,
  OppLifeXOrLess: (g, v, x) => life(g, other(x.me)).length <= v,
  OppLifeXOrMore: (g, v, x) => life(g, other(x.me)).length >= v,
  CombinedLifeXOrLess: (g, v) => life(g, 0).length + life(g, 1).length <= v,
  FacedownLife: (g, v, x) => face(g, x, v, false),
  FaceupLife: (g, v, x) => face(g, x, v, true),
  FacedownBotLife: (g, v, x) => face(g, x, v, false, true),
  FaceupBotLife: (g, v, x) => face(g, x, v, true, true),
  AnyFacedownLife: (g, _, x) => life(g, x.me).some((u) => !g.inst(u).faceUp),
  AnyFaceupLife: (g, _, x) => life(g, x.me).some((u) => g.inst(u).faceUp),
  // mano y descarte
  HandXOrLess: (g, v, x) => g.s.players[x.me].hand.length <= v,
  HandXOrMore: (g, v, x) => g.s.players[x.me].hand.length >= v,
  OppHandXOrMore: (g, v, x) => g.s.players[other(x.me)].hand.length >= v,
  MyHandTrashed: (g, _, x) => g.s.players[x.me].handTrashed === g.s.turn,
  TrashXOrMore: (g, v, x) => g.s.players[x.me].trash.length >= v,
  TrashXOrLess: (g, v, x) => g.s.players[x.me].trash.length <= v,
  DeckXOrMore: (g, v, x) => g.s.players[x.me].deck.length >= v,
  DeckXOrLess: (g, v, x) => g.s.players[x.me].deck.length <= v,
  DeckOut: (g, _, x) => !g.s.players[x.me].deck.length,
  HandEmpty: (g, _, x) => !g.s.players[x.me].hand.length,
  HandDiffXOrMore: (g, v, x) => g.s.players[x.me].hand.length + v <= g.s.players[other(x.me)].hand.length,
  TrashEventsXOrMore: (g, v, x) => events(g, x) >= v,
  LastTrashedCostXOrMore: (g, v, x) => { const u = g.s.players[x.me].trash[0]; return u !== undefined && (g.card(u).cost ?? 0) >= v },
  NamesInYourTrash: (g, v, x) => v.every((n: string) => g.s.players[x.me].trash.some((u) => named(g.card(u), [n]))),
  ActivatedEventXOrMore: (g, v, x) => g.s.players[x.me].event.turn === g.s.turn && g.s.players[x.me].event.cost >= v,
  // lider
  LeaderCategoryRequired: (g, v, x) => { const c = g.card(g.s.players[x.me].leader); return inCats(c, v) || (x.d.OverrideLeaderCategoryName && named(c, x.d.OverrideLeaderCategoryName)) || (x.d.OverrideLeaderStrikeType && strikes(c, x.d.OverrideLeaderStrikeType)) },
  LeaderActive: (g, _, x) => !g.inst(leader(g, x)).rested,
  LeaderPowerXOrMore: (g, v, x) => g.power(leader(g, x)) >= v,
  LeaderPowerXOrLess: (g, v, x) => g.power(leader(g, x)) <= v,
  LeaderPowerZero: (g, _, x) => g.power(leader(g, x)) <= 0,
  LeaderNameIncludes: (g, v, x) => v.some((n: string) => g.card(leader(g, x)).name.toLowerCase().includes(n.toLowerCase())),
  LeaderHasColors: (g, v, x) => inColors(g.card(leader(g, x)), v),
  LeaderColorCountOrLess: (g, v, x) => g.card(leader(g, x)).colors.length <= v,
  OppLeaderPowerXOrMore: (g, v, x) => g.power(leader(g, x, other(x.me))) >= v,
  OpponentLeaderStrikeTypeRequired: (g, v, x) => strikes(g.card(leader(g, x, other(x.me))), v),
  LeaderNameRequired: (g, v, x) => named(g.card(g.s.players[x.me].leader), v),
  LeaderStrikeTypeRequired: (g, v, x) => strikes(g.card(g.s.players[x.me].leader), v),
  LeaderColorCountOrMore: (g, v, x) => { const c = g.card(leader(g, x)); return c.colors.length >= v || (x.d.OverrideLeaderColorCountName && named(c, x.d.OverrideLeaderColorCountName)) },
  // campo
  CharactersOrMore: (g, v, x) => chars(g, x).length >= v,
  CharactersOrLess: (g, v, x) => chars(g, x).length <= v,
  AllyCostOrMore: (g, v, x) => chars(g, x).filter((u) => g.cost(u) >= v).length >= (x.d.AllyCostCount ?? 1),
  NoAllyCostOrMore: (g, v, x) => !chars(g, x).some((u) => g.cost(u) >= v),
  AllyTotalCostOrMore: (g, v, x) => chars(g, x).reduce((n, u) => n + g.cost(u), 0) >= v,
  CharacterCostXOrMore: (g, v) => both(g).some((u) => g.cost(u) >= v),
  CostXOrMoreExists: (g, v) => both(g).some((u) => g.cost(u) >= v),
  CostXOrLessExists: (g, v) => both(g).some((u) => g.cost(u) <= v),
  CostZeroOrXOrMoreExists: (g, v) => zeroOr(g, both(g), v),
  OppCostZeroOrXOrMoreExists: (g, v, x) => zeroOr(g, foes(g, x), v),
  OppCostZeroExists: (g, _, x) => foes(g, x).some((u) => g.cost(u) === 0),
  CharacterCategoryXCostOrMore: (g, v, x) => chars(g, x).some((u) => inCats(g.card(u), [v.eCategory]) && g.cost(u) >= v.iCount),
  NotCharacterCategoryXCostOrMore: (g, v, x) => !chars(g, x).some((u) => v.some((e: any) => inCats(g.card(u), [e.eCategory]) && g.cost(u) >= e.iCount)),
  CharacterCategoryXPowerOrMore: (g, v, x) => chars(g, x).some((u) => inCats(g.card(u), [v.eCategory, ...(x.d.AddlCharacterCategoryXPowerOrMore ?? [])]) && g.power(u) >= v.iCount),
  CategoryInPlayRequired: (g, v, x) => chars(g, x).filter((u) => inCats(g.card(u), v)).length >= (x.d.CategoryInPlayCount ?? 1),
  SelfCharacterCategory: (g, v, x) => chars(g, x).filter((u) => inCats(g.card(u), [v.eCategory])).length >= v.iCount,
  SelfRestedCharacterCategory: (g, v, x) => chars(g, x).filter((u) => g.inst(u).rested && inCats(g.card(u), [v.eCategory])).length >= v.iCount,
  AllyStageCostOrMore: (g, v, x) => { const u = g.s.players[x.me].stage; return u !== null && g.cost(u) >= v },
  AllyVanilla: (g, _, x) => chars(g, x).some((u) => vanilla(g.card(u))),
  NumTriggersInPlay: (g, v, x) => chars(g, x).filter((u) => g.card(u).trigger).length >= v,
  FieldIsOnlyCostXOrMore: (g, v, x) => chars(g, x).length > 0 && chars(g, x).every((u) => g.cost(u) >= v),
  FieldIsOnlyCounterless: (g, _, x) => chars(g, x).length > 0 && chars(g, x).every((u) => !g.card(u).counter),
  FieldIsFullAndUnique: (g, _, x) => new Set(chars(g, x).map((u) => nameKey(g.card(u).name))).size >= MAX_CHARS,
  OppCharactersOrMore: (g, v, x) => foes(g, x).length >= v,
  OppCharactersOrLess: (g, v, x) => foes(g, x).length <= v,
  OppXMoreOrMoreCharacters: (g, v, x) => chars(g, x).length + v <= foes(g, x).length,
  OppRestedCards: (g, v, x) => g.field(other(x.me)).filter((u) => g.inst(u).rested).length + g.s.players[other(x.me)].don.rested >= v,
  AnyOppCharacterKOd: (g, _, x) => g.s.players[other(x.me)].koTurn === g.s.turn,
  NameNotInYourDeploy: (g, v, x) => !chars(g, x).some((u) => named(g.card(u), v)),
  NameNotInAnyDeploy: (g, v) => !both(g).some((u) => named(g.card(u), v)),
  NameOwned: (g, v, x) => g.field(x.me).some((u) => named(g.card(u), v)),
  NamesWithPowerOnYourSide: (g, v, x) => v.some((e: any) => chars(g, x).some((u) => named(g.card(u), [e.sString]) && g.power(u) >= e.iCount)),
  NoOtherNameWithBaseCostInYourDeploy: (g, v, x) => !chars(g, x).some((u) => u !== x.src && v.some((e: any) => named(g.card(u), [e.sString]) && g.card(u).cost === e.iCount)),
  AllyBaseCostOrMore: (g, v, x) => chars(g, x).filter((u) => g.card(u).cost! >= v).length >= (x.d.AllyCostCount ?? 1),
  OppBaseCostOrMoreX2: (g, v, x) => g.s.players[other(x.me)].chars.filter((u) => g.card(u).cost! >= v).length >= 2,
  BoardLessThanCostX: (g, v, x) => chars(g, x).filter((u) => g.cost(u) >= v).length < 5,
  CostXOrHigherCharacterCategory: (g, v, x) => chars(g, x).some((u) => inCats(g.card(u), [v.eCategory]) && g.cost(u) >= v.iCount),
  CostZeroExists: (g) => [...g.s.players[0].chars, ...g.s.players[1].chars].some((u) => g.cost(u) === 0),
  AnotherCharacterOfCategory: (g, v, x) => chars(g, x).some((u) => u !== x.src && (x.d.AnotherCharacterAllowSameCard || nameKey(g.card(u).name) !== nameKey(g.card(x.src).name)) && inCats(g.card(u), v) && (!x.d.ACOCColorReq || inColors(g.card(u), x.d.ACOCColorReq))),
  // shortcut: sin personajes no se cumple "si solo tienes personajes X"; no hay fallo oficial localizado.
  FieldIsOnlyCategory: (g, v, x) => chars(g, x).length > 0 && chars(g, x).every((u) => inCats(g.card(u), v)),
  OtherAllyPowerXOrMore: (g, v, x) => chars(g, x).some((u) => u !== x.src && g.power(u) >= v),
  AnyPowerXOrMore: (g, v) => both(g).some((u) => g.power(u) >= v),
  NoBaseXOrMore: (g, v) => !both(g).some((u) => g.basePower(u) >= v),
  SelfNoCharBaseXOrMore: (g, v, x) => !chars(g, x).some((u) => g.basePower(u) >= v),
  NoAllyBasePowerXOrMore: (g, v, x) => !chars(g, x).some((u) => g.basePower(u) >= v),
  SelfNo2CharsPowXOrMore: (g, v, x) => chars(g, x).filter((u) => g.power(u) >= v).length < 2,
  CharacterBasePowerXOrMore: (g, v, x) => chars(g, x).some((u) => g.basePower(u) >= v),
  TwoCharacterBasePowerXOrMore: (g, v, x) => chars(g, x).filter((u) => g.basePower(u) >= v).length >= 2,
  OppCharPowerXOrMore: (g, v, x) => foes(g, x).some((u) => g.power(u) >= v),
  OppBasePowerXOrMore: (g, v, x) => foes(g, x).some((u) => g.basePower(u) >= v),
  OppAnyBaseXOrMore: (g, v, x) => [leader(g, x, other(x.me)), ...foes(g, x)].some((u) => g.basePower(u) >= v),
  Opp2CharsBaseXOrMore: (g, v, x) => foes(g, x).filter((u) => g.basePower(u) >= v).length >= 2,
  OppNo2CharsBaseXOrMore: (g, v, x) => foes(g, x).filter((u) => g.basePower(u) >= v).length < 2,
  CharacterPowerXOrMore: (g, v, x) => chars(g, x).some((u) => g.power(u) >= v),
  SelfAnyBaseXOrMore: (g, v, x) => chars(g, x).some((u) => g.basePower(u) >= v),
  TwoCharacterBasePowerX: (g, v, x) => chars(g, x).filter((u) => g.basePower(u) === v).length >= 2,
  OppPowerXOrMore: (g, v, x) => g.s.players[other(x.me)].chars.some((u) => g.power(u) >= v),
  OppCharBaseXOrMore: (g, v, x) => g.s.players[other(x.me)].chars.some((u) => g.basePower(u) >= v),
  OppRestedCharacters: (g, v, x) => g.s.players[other(x.me)].chars.filter((u) => g.inst(u).rested).length >= v,
  AllyNameNotInPlay: (g, v, x) => !chars(g, x).some((u) => u !== x.src && named(g.card(u), v)),
  AllyNameInPlay: (g, v, x) => v.every((n: string) => g.field(x.me).filter((u) => named(g.card(u), [n])).length >= (x.d.AllyNameInPlayCount ?? 1)),
  NameInYourDeploy: (g, v, x) => chars(g, x).some((u) => named(g.card(u), v) && !(x.d.NotThisCard && u === x.src)),
  NameIsRested: (g, v, x) => g.field(x.me).some((u) => g.inst(u).rested && named(g.card(u), v)),
  NamesWithBasePowerInYourDeploy: (g, v, x) => baseCount(g, x, v, false),
  NamesWithExactBasePowerInYourDeploy: (g, v, x) => baseCount(g, x, v, true),
  SelfRestedCharacters: (g, v, x) => chars(g, x).filter((u) => g.inst(u).rested).length >= v,
  SelfRestedCards: (g, v, x) => g.field(x.me).filter((u) => g.inst(u).rested).length + g.s.players[x.me].don.rested >= v,
  // cartas miradas y objetivos anteriores
  TopDeckCountOrMore: (g, v) => g.s.look.length >= v,
  TopDeckHasCategory: (g, v) => g.s.look.some((u) => inCats(g.card(u), v)),
  TopDeckMatchesSavedCost: (g, _, x) => g.s.look.some((u) => g.card(u).cost === x.cost),
  TopDeckCostOrMore: (g, v) => g.s.look.length > 0 && (g.card(g.s.look[0]).cost ?? 0) >= v,
  TopDeckCostOrLess: (g, v) => g.s.look.length > 0 && (g.card(g.s.look[0]).cost ?? 0) <= v,
  HasPreviousTargets: (_, __, x) => x.prev.length > 0,
  NoPreviousTargets: (_, __, x) => !x.prev.length,
  PreviousTargetNowInHand: (g, _, x) => x.prev.some((u) => g.inst(u).zone === 'hand'),
  PreviousTargetNowInLife: (g, _, x) => x.prev.some((u) => g.inst(u).zone === 'life'),
  PreviousTargetNowInTrash: (g, _, x) => x.prev.some((u) => g.inst(u).zone === 'trash'),
}

/** "Sin efecto base". */
const vanilla = (c: Card) => !c.text && !c.trigger

// ---------- Que efectos entiende el motor ----------

const LEAVE_KEYS: Record<Leave, string[]> = {
  ko: ['KOEffectOnly', 'CharacterKOEffectOnly', 'KO'], hand: ['Bounce'], deckBottom: ['DeckBottom'], deckTop: ['DeckBottom'], lifeTop: ['SendToTopLife'], lifeBottom: ['SendToBottomLife'], trash: ['Trash'],
}
const PASSIVE = ['Rush', 'RushCharacters', 'Blocker', 'Banish', 'DoubleAttack', 'Unblockable', 'BlockerMustBeXOrLess', 'CanAttackActive', 'ImmuneToBattle', 'ImmuneToLeaderStrikes', 'ImmuneToNoncombat',
  'OtherCharsImmuneToNoncombatKO', 'PassivePowerChange', 'Passive1KPerXTrash', 'PassiveCostChange', 'Passive1CostPerXTrash', 'AllyFieldCostChange', 'HandCostChange', 'FieldPowerBuff', 'FieldRush',
  'PassiveCantAttack', 'FieldCantAttack', 'NoOnPlays', 'FaceUpLifeGoesToDeck', 'FieldRushCharacters', 'FieldBlocker', 'FieldUnblockable', 'FieldDoubleAttack', 'FieldImmuneToBattle', 'FieldImmuneToNoncombat', 'FieldImmuneToRemoval', 'FieldPowerDebuff', 'FieldBasePowerChange',
  'OpponentFieldCostChange', 'AllyHandPlayCostReduce', 'Passive1KPerXRestedDon', 'Passive1KPerXEventTrash', 'Passive1KPerHandCard', 'Passive1KPerNameInDeploy', 'PassivePowerPerUniqueDeploy', 'Passive2CostPerXTrash', 'PassiveBasePowerMatchLeader',
  'ImmuneToStrikes', 'VulnerableToStrikes', 'VulnerableToNoncombat', 'ImmuneToRemoval', 'ImmuneToRemovalFromCharactersXBasePowerOrLess', 'OpponentFieldImmuneToRemoval', 'ImmuneToRest', 'ImmuneToRestFromLeaderOrChar',
  'OpponentCanOnlyAttackMyName', 'CantAttackLeader', 'AllDeployRested', 'CantBeDeployedViaEffect', 'FreezeAllCostOrLess', 'RogerSilence', 'WinsByDeckout', 'LosesAtDeckoutEnd',
  'HandCounterChange', 'CharacterTypeHas1KCounter', 'CharactersWithPowerHas2KCounter', 'CharactersWithNoCounterHaveXCounter', 'ValidTargetsHaveXCounter']
const COND_KEYS = Object.keys(CONDS)
const SUPPORTED = {
  proc: ['DonGiven', 'BattleKO', 'IHitLeader', 'AnyHitLeader', 'MyLeaderHit', 'OnOpponentAttackThis', 'MyLeaderAttacks', 'MyLeaderAttacked', 'OnAttackLeader', 'OnRestByOpponent', 'OnRestByOpponentCharacter', 'PreRestCharacterOnly', 'PreTakeDamage',
    'YouActivateEvent', 'OppPlaysEvent', 'YouActivateTrigger', 'OppActivatesTrigger', 'YouRemovedCharacter', 'YouBouncedOppCharacter', 'YourCharacterRemoved', 'YourCharacterMatchingTargetKOd', 'YourCharacterOriginalPowerXOrMoreKOd', 'OpponentCharacterKOd',
    'MyDonIsReturnedMyEffects', 'CardDrawn', 'HandSentToTrashMyEffect', 'HandSentToTrashMyLeaderEffect', 'YourLifeSentToHand', 'LifeSentToHand', 'LifeSentToTrash', 'LifeSentToDeck', 'LifeSentToField', 'OppLosesLife', 'LifeBecameZero',
    'YouDeployed', 'OppDeployed', 'YouDeployedTriggerCharacter', 'YouDeployedVanillaFromHand', 'YouDeployedFromTrash', 'DeployedAnyFromTrash', 'OppDeploysOriginalCostXOrMore', 'OppDeploysThroughCharacter',
    'DrewDonForTurn', 'StartOfTurn', 'StartOfGame', 'QueuedStartOfMainPhase', 'AttackTax', 'Tenacity', 'PreKOCombatOnly', 'PreAllyKO', 'PreAllyColor', 'PreAllyOriginalCostOrMore', 'PreAllyOriginalCostOrLower', 'PreAllyPowerOrMore', 'PreAllyRested',
    'PreAllyNotNamed', 'PreAllyNamed', 'OverrideLeaderStrikeType', 'OverrideLeaderColorCountName', 'AnotherCharacterAllowSameCard', 'AddlCharacterCategoryXPowerOrMore', 'CategoryInPlayCount', 'AllyNameInPlayCount', 'NotThisCard', 'Description', 'OncePerTurn', 'Passive', 'ActivateMain', 'OnPlay', 'Trigger', 'Counter', 'OnAttack', 'OnOpponentAttack', 'OnBlock', 'OnKO', 'OnKOEffectOnly', 'OnRest', 'EndOfTurn', 'QueuedEndOfTurn',
    'AfterBattleCharacter', 'AfterFailedKO', 'BattlingStrikeType', 'OppActivatesEvent', 'OpponentActivatesBlocker', 'YouRestedCharacter', 'CardTrashedFromMyCategory', 'MyDonIsReturned', 'XMyDonIsReturned',
    'AnyCharacterKOd', 'YourCharacterKOd', 'OnlyOppActions', 'PreKO', 'PreKOEffectOnly', 'PreTrash', 'PreBounce', 'PreDeckBottom', 'PreSendToTopLife', 'PreSendToBottomLife', 'PreCharacterKOEffectOnly',
    'PreAllyKOEffectOnly', 'PreAllyTrash', 'PreAllyBounce', 'PreAllyDeckBottom', 'PreAllySendToTopLife', 'PreAllySendToBottomLife', 'PreAllyCategory', 'PreAllyStrikeType', 'PreAllyCostOrLower', 'PreAllyNotSelf',
    'PreAllyOriginalPowerOrLower', 'PreAllyOriginalPowerOrMore', 'ACOCColorReq', 'AllyCostCount', 'OrDonIsZero', 'OverrideLeaderCategoryName', ...COND_KEYS],
  details: ['NoCancel', 'Required', 'FullTargetsRequired', 'ConfirmAction', 'EndAfterStep', 'SearchingDeck', 'RequireAll', 'OrDonIsZero', 'AllyCostCount', 'CategoryInPlayCount', 'AllyNameInPlayCount', 'NotThisCard', ...COND_KEYS],
  target: ['TargetCount', 'OverrideUITargetCount', 'TargetCountHandOverflow', 'DeployedCharacter', 'Leader', 'StageCard', 'HandCard', 'TopDeckCard', 'DeckCard', 'TrashCard', 'LifeCard', 'DonAreaCard', 'AttachedDon',
    'FriendlyOnly', 'EnemyOnly', 'ActiveOnly', 'RestedOnly', 'NotSelf', 'HasBlocker', 'HasTrigger', 'HasNoEffects', 'CostZero', 'PowerZero', 'AutoSelf', 'AutoAllMatchingTargets', 'AutoCopyPreviousTargets',
    'AutoMainTarget', 'RequirePreviousTargets', 'NoUsingPreviousTargets', 'NoDuplicateNames', 'RequireAllCategories', 'CostOppLifeOrLess', 'CostOppDonOrLess', 'CostCombinedLifeOrLess', 'CostOrLess', 'CostOrMore',
    'OriginalCostOrLess', 'OriginalCostOrMore', 'PowerXOrLess', 'PowerXOrMore', 'OriginalPowerXOrLess', 'OriginalPowerXOrMore', 'OnlyTypes', 'OnlyCategories', 'OnlyColors', 'OnlyStrikeTypes', 'StrikeTypeOverrides',
    'ColoredEventOverrides', 'OnlyNames', 'NotNames', 'NameOverrides', 'StageOverrides', 'OnlySelf', 'FaceUp', 'NotBlocker', 'HasNoOnPlay', 'HasNoOnAttack', 'HasActivateMain', 'BasePowerZero', 'GivenDon', 'CostEqualGivenDon', 'CostDonOrLess', 'CostMyLifeOrLess',
    'NameMatchesSaved', 'TargetCountSavedCount', 'DifferentColorFromPrevTarget', 'SecondCostOrLess', 'SecondCostOrLessCheckPrevTarget', 'CombinedPowerXOrLess', 'CombinedCostXOrLess', 'CostOrLessOverride', 'CostOverrideMyCostXOrMoreExists', 'WillBeRemoved'],
  effect: [...PASSIVE, 'NoBlockerPower', 'NoBlockerCost', 'OppNoBlockerThisTurn', 'BuffPowerToMyStart', 'GainBlocker', 'GainRushCharacters', 'GainCanAttackActive', 'GainImmuneBattle', 'GainCombatImmune', 'GainCombatImmuneToStart', 'GainCombatImmuneToOppEnd', 'EffectImmune',
    'AllCharsEffectImmune', 'GainStrikeTypes', 'GainConfusion', 'FieldGainsTenacity', 'SilenceToOwnersEnd', 'CantAttackThisTurn', 'FieldCantAttackLeader', 'SetPowerToZero', 'SetCostZero', 'MatchOpponentPowerUntilTurnEnd', 'MatchLeaderToBasePowerUntilTurnEnd',
    'MatchLeaderToBasePowerUntilTurnStart', 'MatchAttackerPower', 'SwapBasePower', 'SwapBasePowerWithLeader', 'BuffSelf1KPerXTargets', 'BuffXPerGivenDon', 'BuffXPerTopDeckCost', 'BuffXPerSaved', 'BuffPreAlly', 'SendPreAllyToTopLife', 'KOIfCostXOrLess',
    'AttachActiveDon', 'RestAnyDon', 'DonMinusToOppCount', 'TurnEndActivateDon', 'CantActivateDonToTurnEnd', 'HealEndOfTurn', 'GainEphemeral', 'AtEndTrash', 'AtEndHand', 'AfterBattleToDeck', 'NextPlayDiscount', 'ExtraTurn', 'WinTheGame',
    'CantPlayAnyCharactersToField', 'CantPlayOriginalCostOrMore', 'CantPlayAnyCardsFromHand', 'CantDrawFromEffects', 'DrawTo', 'SaveTargetCount', 'DrawSavedCount', 'SaveHandSize', 'SaveTargetName', 'MillForXPreviousTargets', 'ShuffleHandIntoDeck',
    'DealDamage', 'TakeDamage', 'EndCombat', 'OppTakeLife', 'TakeAllLife', 'TrashAllLife', 'TrashLifeTo', 'FlipLifeDown', 'OppLifeToDeckBottom', 'OppRevealRandom', 'RevealOppHand', 'HideOppHand', 'StartTopDeckFromOppTrash', 'StartTopDeckFromOppLifeAll',
    'StartTopDeckFromHand', 'StartTopDeckFromDeckAndTrash', 'TopDeckToOppLife', 'ClearPrevTargets', 'HighlightTopDeckFromDeck', 'DrawIsHidden', 'NoLog', 'QueueUpOppMainPhaseAction', 'ActivateMainOfCard', 'ActivateTriggerOfCard', 'AttachRestedDon', 'TrashSelf', 'DeploySelf', 'DeploysRested', 'BuffPower', 'BuffCombatPower', 'BuffPowerToOppEnd', 'BuffPowerToOwnersEnd', 'BuffPowerToOwnersStart', 'BuffXPerPrevTargets',
    'BuffCombatXPerPrevTargets', 'DonTap', 'DonMinus', 'OptionalReturnDon', 'DetachDon', 'GainActiveDon', 'GainRestedDon', 'KOCard', 'GainUnblockable', 'GainRush', 'GainBanish', 'GainDoubleAttack', 'GainImmune',
    'GainBlockerToOppEnd', 'LoseBlocker', 'Silence', 'Freeze', 'CantAttack', 'CantRest', 'CantAttackOrigCostOrLess', 'SetBasePower', 'SetBasePowerToOppEnd', 'SetBasePowerToZero', 'ChangeCost', 'ChangeCostToOppEnd',
    'RestSelf', 'TrashCard', 'Activate', 'Rest', 'DeployCharacter', 'SendToHand', 'SendToDeckTop', 'SendToDeckBottom', 'SendToTopLife', 'SendToBottomLife', 'ForcedFaceUp', 'AddToLifeIsHidden', 'RevealCard',
    'StartTopDeck', 'StartTopDeckOpp', 'StartTopDeckFromLife', 'StartTopDeckFromLifeAll', 'StartTopDeckFromTrash', 'StartTopDeckFromDeck', 'TopDeckToDeckBottom', 'TopDeckToDeckTop', 'TopDeckToEither', 'TopDeckToLife',
    'TrashTopDeck', 'CleanUpTopDeck', 'RevealTopDeckToOpponent', 'ShuffleDeck', 'DrawCards', 'MillDeck', 'Heal', 'TakeTopLife', 'TakeBottomLife', 'TrashTopLife', 'TrashBottomLife', 'TrashOppLife', 'TrashAllFaceUpLife',
    'PeekSelfLife', 'PeekOppLife', 'LeaveLifeInPosition', 'SendTopLifeToBot', 'SendOppTopLifeToBot', 'FlipTopLifeUp', 'FlipTopLifeDown', 'FlipBotLifeUp', 'FlipBotLifeDown', 'NoTakeLifeToTurnStart', 'OppNoOnPlayToTurnEnd',
    'OppTrashRandom', 'BecomeDefenderCharacter', 'Choices', 'DeclareCost', 'ForceOpponent', 'QueueUpEndOfTurnAction', 'CopyTargetsAtEnd'],
}

/** Notas de quien escribio los datos: no hacen nada. */
const NOTES = ['temp', 'InternalDesc', 'InternalDescription', 'actionDescEng']

/** Mecanicas de la carta que el motor no conoce. Vacio = se puede jugar. */
export function unsupported(card: Card): string[] {
  if (['revisar', 'manual', 'sin_datos_de_efecto', 'sin_simulador'].includes(card.status) && !REVIEWED.has(card.id)) return [`estado:${card.status}`]
  const out = new Set<string>()
  // Reglas de la partida que cambian por la carta: solo se conocen las de construir el mazo.
  for (const [, rule] of (card.text ?? '').matchAll(/Under the rules of this game, ([^.]*)/g)) if (rule.replace(/you may have any number of this card in your deck|you (can only|cannot) include .*? in your deck|(at the start of the game, )?play up to 1 \{[^}]+\} type Stage card from your deck|your DON!! deck consists of \d+ cards|you do not lose when your deck has 0 cards|when your deck is reduced to 0, you win the game instead of losing|also treat this card's name as.*|at the start of the game,/g, '').replace(/ and /g, '').trim()) out.add('regla especial de la carta')
  if (card.effects?.cardActions) out.add('formato antiguo')
  if (card.effects?.refs) out.add('efecto concedido')
  const scan = (kind: keyof typeof SUPPORTED, o?: object) => { for (const k of Object.keys(o ?? {})) if (!SUPPORTED[kind].includes(k)) out.add(`${kind}.${k}`) }
  for (const a of card.effects?.actionV3s ?? []) {
    for (const k of Object.keys(a)) if (!['proc', 'steps', ...NOTES].includes(k)) out.add(`accion.${k}`)
    scan('proc', a.proc)
    for (const s of a.steps ?? []) {
      for (const k of Object.keys(s)) if (!['details', 'target', 'targetOverrides', 'effect', ...NOTES].includes(k)) out.add(`paso.${k}`)
      if ((s.target?.length ?? 0) > 1) out.add('varios objetivos')
      if (s.targetOverrides?.some((t) => t.DonAreaCard)) out.add('efecto sobre DON!!')
      if (s.target?.[0].DonAreaCard && !['Rest', 'Activate', 'Freeze', 'RestAnyDon', 'DonMinus', 'DonMinusToOppCount', 'OptionalReturnDon', 'DetachDon'].some((k) => s.effect?.[k])) out.add('efecto sobre DON!!')
      scan('details', s.details); scan('effect', s.effect); [...(s.target ?? []), ...(s.targetOverrides ?? [])].forEach((t) => scan('target', t))
    }
  }
  return [...out]
}
/** Diferencias con el texto oficial revisadas a mano: mismo resultado en juego. */
const REVIEWED = new Set(['ST01-002', 'ST01-012'])

/** "leader" elige cuando la lista trae varios (ST10 y ST13 traen 3). */
export function parseDeck(text: string, db: CardDb, leader = ''): Deck {
  const main: string[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue
    const m = /^(\d+)x(\S+)$/.exec(line.trim())
    if (!m) throw new Error(`Linea no valida: ${line}`)
    const card = db[m[2]]
    if (!card) throw new Error(`No existe la carta ${m[2]}`)
    if (card.type === 'Leader') leader ||= card.id
    else for (let i = 0; i < +m[1]; i++) main.push(card.id)
  }
  return { leader, main }
}

/** Un archivo de mazo da una entrada por cada lider que trae. */
export function expandDeck(name: string, text: string, db: CardDb): { name: string; deck: Deck }[] {
  const leaders = [...new Set(text.split(/\r?\n/).map((l) => l.trim().split('x')[1]).filter((id) => id && db[id]?.type === 'Leader'))]
  return leaders.map((leader) => ({ name: leaders.length > 1 ? `${name} ${leader}` : name, deck: parseDeck(text, db, leader) }))
}

export function deckErrors({ leader: lead, main }: Deck, db: CardDb): string[] {
  const deck = { leader: baseId(lead), main: main.map(baseId) }
  const e: string[] = []
  const leader = db[deck.leader]
  if (!leader) return ['Falta el líder']
  if (deck.main.length !== 50) e.push(`Tiene ${deck.main.length} cartas en vez de 50`)
  const count: Record<string, number> = {}
  for (const id of deck.main) count[id] = (count[id] ?? 0) + 1
  const only = /you can only include \{(.+?)\} type cards in your deck/.exec(leader.text ?? '')?.[1]
  const cap = /you cannot include (cards|Events) with a cost of (\d+) or more in your deck/.exec(leader.text ?? '')
  for (const [id, n] of Object.entries(count)) {
    if (n > 4 && !/you may have any number of this card in your deck/.test(db[id].text ?? '')) e.push(`${id}: más de 4 copias`)
    if (db[id].colors.length && !db[id].colors.some((c) => leader.colors.includes(c))) e.push(`${id}: color distinto al del líder`)
    if (only && !db[id].types?.includes(only)) e.push(`${id}: el líder solo admite cartas ${only}`)
    if (cap && db[id].cost! >= +cap[2] && (cap[1] === 'cards' || db[id].type === 'Event')) e.push(`${id}: el líder no admite ${cap[1] === 'cards' ? 'cartas' : 'eventos'} de coste ${cap[2]} o más`)
  }
  for (const id of [deck.leader, ...Object.keys(count)]) {
    const u = unsupported(db[id])
    if (u.length) e.push(`${id}: aún no automatizada (${u.join(', ')})`)
  }
  return e
}

/** Pasos pasivos de cada carta por clave, para no recorrerlos en cada consulta. */
const passiveIndex = new WeakMap<Card, Map<string, [CardAction, Step][]>>()
function passives(c: Card, key: string): [CardAction, Step][] {
  let m = passiveIndex.get(c)
  if (!m) {
    m = new Map()
    for (const a of c.effects?.actionV3s ?? []) if (a.proc?.Passive) for (const st of a.steps ?? []) { const all = st.details ? { ...a, proc: { ...a.proc, ...st.details } } as CardAction : a; for (const k of Object.keys(st.effect ?? {})) m.set(k, [...(m.get(k) ?? []), [all, st]]) } // la condicion puede estar en el paso
    passiveIndex.set(c, m)
  }
  return m.get(key) ?? []
}
/** Valor numerico de un efecto: las palabras clave y las listas cuentan 1. */
const amount = (v: unknown) => (typeof v === 'number' ? v : v ? 1 : 0)
/** Efectos que no cambian nada por si solos: cancelar despues de ellos devuelve el uso. */
const NEUTRAL = ['OnlyFilter', 'StartTopDeckFromTrash', 'StartTopDeckFromDeck', 'ForceOpponent', 'Choices', 'CleanUpTopDeck']

/** Filtro sobre cartas de la mano que mira el coste impreso: asi una rebaja no depende de si misma. */
const printed = ({ CostOrMore, CostOrLess, ...t }: Target): Target => ({ ...t, ...(CostOrMore === undefined ? {} : { OriginalCostOrMore: CostOrMore }), ...(CostOrLess === undefined ? {} : { OriginalCostOrLess: CostOrLess }) })
type Test = (v: number[], proc: Params, key: string) => boolean
const ROGER = [136, 115]

// ---------- Consultas ----------

/** Copia profunda de datos simples; mucho mas rapida que structuredClone. */
const copy = <T>(x: T): T => {
  if (typeof x !== 'object' || x === null) return x
  if (Array.isArray(x)) { const out = new Array(x.length); for (let i = 0; i < x.length; i++) out[i] = copy(x[i]); return out as T }
  const out = {} as T
  for (const k in x) out[k] = copy(x[k])
  return out
}
/** Las lineas del registro no cambian una vez escritas: se comparten. */
/** Jugada que se hace sola porque no merece una pregunta: el orden de lo que va al fondo, o no tener counters. */
export function autoAction(g: Game): Action | undefined {
  const pr = g.s.prompt
  if (pr.kind === 'order' && pr.to === 'bottom') return { type: 'orderAny' }
  if (pr.kind === 'counter' && g.legal().length === 1) return { type: 'pass' }
}

export const copyState = (s: State): State => ({ ...copy({ ...s, log: [] }), log: [...s.log] })

export class Game {
  s: State
  db: CardDb
  constructor(db: CardDb, s: State) { this.db = db; this.s = s }

  static create(db: CardDb, decks: [Deck, Deck], seed: number, first: PlayerId = 0): Game {
    for (const d of decks) { const e = deckErrors(d, db); if (e.length) throw new Error(e.join('\n')) }
    const cards: Inst[] = []
    const add = (key: string, owner: PlayerId, zone: Inst['zone']) => {
      const id = baseId(key)
      cards.push({ uid: cards.length, id, ...(key !== id && { art: key }), owner, zone, rested: false, faceUp: false, don: 0, playedTurn: 0, mods: [], used: {} })
      return cards.length - 1
    }
    const mk = (p: PlayerId): Player => ({
      leader: add(decks[p].leader, p, 'field'), chars: [], stage: null,
      deck: decks[p].main.map((id) => add(id, p, 'deck')), hand: [], life: [], trash: [],
      don: { deck: Number(/your DON!! deck consists of (\d+) cards/.exec(db[baseId(decks[p].leader)].text ?? '')?.[1] ?? 10), active: 0, rested: 0 }, handTrashed: 0, lifeLost: 0, koTurn: 0, event: { turn: 0, cost: 0 }, frozenDon: 0, discounts: [],
    })
    const g = new Game(db, {
      rng: seed >>> 0, turn: 0, first, active: first, cards, players: [mk(0), mk(1)], battle: null, look: [], delayed: [],
      stack: [{ t: 'setup' }], prompt: { kind: 'main', player: first }, winner: null, reason: null, log: [],
    })
    for (const p of [0, 1] as PlayerId[]) g.shuffle(p)
    g.fire('StartOfGame', [g.s.players[first].leader, g.s.players[other(first)].leader]); g.run()
    return g
  }

  clone() { return new Game(this.db, copyState(this.s)) }
  inst(uid: number) { return this.s.cards[uid] }
  card(uid: number): Card { return this.db[this.s.cards[uid].id] }
  /** Acciones de la carta tal como estan escritas. */
  private raw(uid: number): CardAction[] { return this.card(uid).effects?.actionV3s ?? [] }
  /** Acciones en vigor: ninguna si sus efectos estan anulados. */
  actions(uid: number): CardAction[] { return this.silenced(uid) ? [] : this.raw(uid) }
  private silenced(uid: number): boolean {
    if (this.mod(uid, 'Silence')) return true
    const i = this.inst(uid)
    return i.zone === 'field' && this.card(uid).type !== 'Stage' && this.s.players[i.owner].chars.some((u) => passives(this.card(u), 'RogerSilence').length > 0 && !this.mod(u, 'Silence')) && !inCats(this.card(uid), ROGER)
  }
  attribute(uid: number, list: number[]) { return strikes(this.card(uid), list) || list.some((x) => this.mod(uid, `Strike${x}`) > 0) }
  /** Pasivos en vigor de las cartas de un jugador: [carta, objetivo, valor]. */
  private passivesOf(p: PlayerId, key: string): [number, Target | undefined, any][] {
    return this.field(p).flatMap((src) => { const l = passives(this.card(src), key); return !l.length || this.silenced(src) ? [] : l.filter(([a]) => this.condition(src, a)).map(([, st]): [number, Target | undefined, any] => [src, st.target?.[0], st.effect![key]]) })
  }
  field(p: PlayerId) { const x = this.s.players[p]; return [x.leader, ...x.chars, ...(x.stage === null ? [] : [x.stage])] }
  donTotal(p: PlayerId) { const d = this.s.players[p].don; return d.active + d.rested + this.field(p).reduce((a, u) => a + this.inst(u).don, 0) }

  private mod(uid: number, k: string): number { return this.inst(uid).mods.reduce((a, m) => (m.k === k ? a + m.v : a), 0) }
  private addMod(uid: number, k: string, v: number, until: Mod['until']) { this.inst(uid).mods.push({ k, v, until }) }

  basePower(uid: number): number {
    const i = this.inst(uid), set = i.mods.findLast((m) => m.k === 'base'), own = this.card(uid).power
    if (set || i.zone !== 'field') return set?.v ?? own
    if (this.passive(uid, 'PassiveBasePowerMatchLeader')) return this.basePower(this.s.players[i.owner].leader)
    for (const [src, t, v] of this.passivesOf(i.owner, 'FieldBasePowerChange')) { // el filtro por poder base mira el impreso
      const { OriginalPowerXOrLess: max = Infinity, OriginalPowerXOrMore: min = -Infinity, ...rest } = t!
      if (own <= max && own >= min && this.matches(uid, rest, src, i.owner)) return v
    }
    return own
  }
  power(uid: number): number {
    const i = this.inst(uid)
    let n = this.basePower(uid) + this.mod(uid, 'power')
    if (i.zone !== 'field') return n
    if (i.owner === this.s.active) n += i.don * 1000
    n += this.passive(uid, 'PassivePowerChange') + this.perTrash(uid, 'Passive1KPerXTrash') * 1000 + this.fromField(uid, 'FieldPowerBuff') + this.fromField(uid, 'FieldPowerDebuff')
    const pl = this.s.players[i.owner], per = (key: string, count: () => number) => { const x = this.passive(uid, key); return x ? Math.floor(count() / x) * 1000 : 0 }
    n += per('Passive1KPerXRestedDon', () => pl.don.rested) + per('Passive1KPerXEventTrash', () => pl.trash.filter((u) => this.card(u).type === 'Event').length) + per('Passive1KPerHandCard', () => pl.hand.length)
    n += this.passive(uid, 'PassivePowerPerUniqueDeploy') && this.passive(uid, 'PassivePowerPerUniqueDeploy') * new Set(pl.chars.map((u) => nameKey(this.card(u).name))).size
    for (const v of this.values(uid, 'Passive1KPerNameInDeploy')) n += 1000 * pl.chars.filter((u) => named(this.card(u), v)).length
    return n
  }
  /** Valores en vigor de un pasivo propio que no es un numero. */
  private values(uid: number, key: string): any[] { const l = passives(this.card(uid), key); return !l.length || this.silenced(uid) ? [] : l.filter(([a]) => this.condition(uid, a)).map(([, st]) => st.effect![key]) }
  /** Counter que da desde la mano. */
  counter(uid: number): number {
    const c = this.card(uid), p = this.inst(uid).owner, of = (key: string) => this.passivesOf(p, key)
    let n = c.counter + this.passive(uid, 'HandCounterChange')
    if (c.type === 'Character') {
      if (!n && of('CharacterTypeHas1KCounter').some(([, , v]) => inCats(c, v))) n = 1000
      if (!n) n = of('CharactersWithNoCounterHaveXCounter')[0]?.[2] ?? 0
      if (of('CharactersWithPowerHas2KCounter').some(([, , v]) => c.power === v)) n = 2000
    }
    for (const [src, t, v] of of('ValidTargetsHaveXCounter')) if (this.matches(uid, t!, src, p)) n = v
    return n
  }
  cost(uid: number): number {
    const i = this.inst(uid)
    let n = this.card(uid).cost ?? 0
    if (i.zone === 'hand') {
      n += this.passive(uid, 'HandCostChange')
      for (const [src, t, v] of this.passivesOf(i.owner, 'AllyHandPlayCostReduce')) if (this.matches(uid, printed(t!), src, i.owner)) n -= v
      const pl = this.s.players[i.owner]
      for (const x of pl.discounts) if (x.turn === this.s.turn && this.matches(uid, x.t, pl.leader, i.owner)) n -= x.v
    }
    if (i.zone === 'field') {
      n += this.mod(uid, 'cost') + this.passive(uid, 'PassiveCostChange') + this.perTrash(uid, 'Passive1CostPerXTrash') + 2 * this.perTrash(uid, 'Passive2CostPerXTrash') + this.fromField(uid, 'OpponentFieldCostChange')
      let more = 0 // el filtro "coste X o mas" mira el coste sin estas subidas
      for (const [src, t = { DeployedCharacter: true }, v] of this.passivesOf(i.owner, 'AllyFieldCostChange')) { const { CostOrMore: min = 0, ...rest } = t; if (n >= min && this.matches(uid, rest, src, i.owner)) more += v }
      n += more
    }
    return Math.max(0, n)
  }
  /** Suma de un efecto pasivo propio (los booleanos cuentan 1). */
  passive(uid: number, key: string): number {
    const list = passives(this.card(uid), key)
    if (!list.length || this.silenced(uid)) return 0
    return list.reduce((n, [a, st]) => n + (this.condition(uid, a) ? amount(st.effect![key]) : 0), 0)
  }
  private perTrash(uid: number, key: string): number { const x = this.passive(uid, key); return x ? Math.floor(this.s.players[this.inst(uid).owner].trash.length / x) : 0 }
  /** Suma de lo que otras cartas del campo dan a esta. */
  private fromField(uid: number, key: string): number {
    let n = 0
    for (const src of [...this.field(0), ...this.field(1)]) {
      const list = passives(this.card(src), key)
      if (!list.length || this.silenced(src)) continue
      const usual: Target = key === 'OpponentFieldCostChange' || key === 'FieldPowerDebuff' ? { DeployedCharacter: true, EnemyOnly: true } : { DeployedCharacter: true, FriendlyOnly: true }
      for (const [a, st] of list) if (this.condition(src, a) && this.matches(uid, st.target?.[0] ?? usual, src, this.inst(src).owner)) n += amount(st.effect![key])
    }
    return n
  }
  /** Tiene la palabra clave: impresa, ganada este turno o dada por otra carta. */
  has(uid: number, k: string): boolean { return !(k === 'Blocker' && this.mod(uid, 'NoBlocker')) && (this.mod(uid, k) > 0 || this.passive(uid, k) > 0 || this.fromField(uid, `Field${k}`) > 0) }

  private check(d: Params, ctx: Omit<Ctx, 'd'>): boolean { return Object.entries(d).every(([k, v]) => !CONDS[k] || CONDS[k](this, v, { ...ctx, d })) }
  condition(uid: number, a: CardAction): boolean { return this.check(a.proc ?? {}, { me: this.inst(uid).owner, src: uid, prev: [] }) }

  matches(uid: number, t: Target, src: number, me: PlayerId): boolean {
    const i = this.inst(uid), c = this.card(uid), foe = this.s.players[other(me)]
    if ((t.FriendlyOnly && i.owner !== me) || (t.EnemyOnly && i.owner === me)) return false
    if (i.zone === 'field') {
      if (c.type === 'Leader' ? !t.Leader : c.type === 'Character' ? !t.DeployedCharacter : !t.StageCard) return false
      if ((t.ActiveOnly && i.rested) || (t.RestedOnly && !i.rested)) return false
      if (t.HasBlocker && !this.has(uid, 'Blocker')) return false
      if (t.NotBlocker && this.has(uid, 'Blocker')) return false
      if (t.GivenDon && i.don < t.GivenDon) return false
      if (t.CostEqualGivenDon && this.cost(uid) !== i.don) return false
    }
    if (t.OnlySelf && uid !== src) return false
    if (t.FaceUp && !i.faceUp) return false
    if (t.HasNoOnPlay && this.raw(uid).some((a) => a.proc?.OnPlay)) return false
    if (t.HasNoOnAttack && this.raw(uid).some((a) => a.proc?.OnAttack)) return false
    if (t.HasActivateMain && !this.raw(uid).some((a) => a.proc?.ActivateMain && this.condition(uid, a))) return false
    if (t.BasePowerZero && this.basePower(uid) !== 0) return false
    if (t.NotColors !== undefined && c.colors.join() === t.NotColors) return false
    if (t.CostDonOrLess && this.cost(uid) > this.donTotal(me)) return false
    if (t.CostMyLifeOrLess && this.cost(uid) > this.s.players[me].life.length) return false
    if (t.ColoredEventOverrides && c.type === 'Event' && inColors(c, t.ColoredEventOverrides)) return true
    if (t.NotSelf && uid === src) return false
    if (t.HasTrigger && !c.trigger) return false
    if (t.HasNoEffects && !vanilla(c)) return false
    const num = (min: number | undefined, max: number | undefined, n: () => number) => (min === undefined || n() >= min) && (max === undefined || n() <= max)
    if (!num(t.PowerXOrMore, t.PowerZero ? 0 : t.PowerXOrLess, () => this.power(uid)) || !num(t.OriginalPowerXOrMore, t.OriginalPowerXOrLess, () => this.basePower(uid))) return false
    if (!num(t.CostOrMore, t.CostZero ? 0 : t.CostOverrideMyCostXOrMoreExists !== undefined && this.s.players[me].chars.some((u) => this.cost(u) >= t.CostOverrideMyCostXOrMoreExists!) ? t.CostOrLessOverride : t.CostOrLess, () => this.cost(uid)) || !num(t.OriginalCostOrMore, t.OriginalCostOrLess, () => c.cost ?? 0)) return false
    if (t.CostOppLifeOrLess && this.cost(uid) > foe.life.length) return false
    if (t.CostOppDonOrLess && this.cost(uid) > this.donTotal(other(me))) return false
    if (t.CostCombinedLifeOrLess && this.cost(uid) > this.s.players[0].life.length + this.s.players[1].life.length) return false
    if ((t.NameOverrides && named(c, t.NameOverrides)) || (t.StageOverrides && c.type === 'Stage')) return true // "... o [Nombre]"
    if (t.OnlyTypes && !t.OnlyTypes.some((x) => CARD_TYPES[x] === c.type)) return false
    if (t.OnlyColors && !inColors(c, t.OnlyColors)) return false
    if (t.OnlyNames && !named(c, t.OnlyNames)) return false
    if (t.NotNames && named(c, t.NotNames)) return false
    if (t.OnlyCategories && !(t.RequireAllCategories ? t.OnlyCategories.every((x) => c.simCategories?.includes(x)) : inCats(c, t.OnlyCategories)) && !(t.StrikeTypeOverrides && strikes(c, t.StrikeTypeOverrides))) return false
    if (t.OnlyStrikeTypes && !this.attribute(uid, t.OnlyStrikeTypes)) return false
    return true
  }

  private candidates(st: Step, x: { src: number; me: PlayerId; prev: number[]; all: number[] }): number[] {
    const out = new Set<number>()
    for (const t of [st.target![0], ...(st.targetOverrides ?? [])]) {
      const pl = this.s.players[x.me], cards = t.HandCard || t.TopDeckCard || t.TrashCard || t.LifeCard
      const pool = t.RequirePreviousTargets ? x.prev : cards
        ? [...(t.TopDeckCard ? this.s.look : []), ...(t.HandCard ? pl.hand : []), ...(t.HandCard && t.StageCard && pl.stage !== null ? [pl.stage] : []), ...(t.TrashCard ? pl.trash : []), ...(t.LifeCard ? pl.life : [])]
        : [...this.field(x.me), ...this.field(other(x.me))]
      for (const u of pool) {
        if (!cards && this.inst(u).zone !== 'field') continue
        if (st.effect?.DeployCharacter && (this.banned(u) || (this.inst(u).zone === 'hand' && this.passive(u, 'CantBeDeployedViaEffect')))) continue
        if ((t.NoUsingPreviousTargets && x.all.includes(u)) || (t.NoDuplicateNames && x.all.some((o) => nameKey(this.card(o).name) === nameKey(this.card(u).name)))) continue
        if (this.matches(u, t, x.src, x.me)) out.add(u)
      }
    }
    return [...out]
  }

  // ---------- Acciones legales ----------

  legal(): Action[] {
    const { s } = this, pr = s.prompt, me = s.players[pr.player]
    switch (pr.kind) {
      case 'over': return []
      case 'mulligan': return [{ type: 'mulligan', redraw: false }, { type: 'mulligan', redraw: true }]
      case 'trigger': return [{ type: 'trigger', use: true }, { type: 'trigger', use: false }]
      case 'replace': return me.chars.map((uid) => ({ type: 'replace', uid }))
      case 'order': return [{ type: 'orderAny' }, ...s.look.flatMap((uid): Action[] => (pr.to === 'either' ? [{ type: 'order', uid, top: true }, { type: 'order', uid, top: false }] : [{ type: 'order', uid }]))]
      case 'option': return [...pr.labels.map((_, i) => ({ type: 'option' as const, i })), ...(pr.cancel ? [{ type: 'option' as const, i: -1 }] : [])]
      case 'don': return [...pr.from.map((from) => ({ type: 'don' as const, from })), ...(pr.cancel ? [{ type: 'don' as const, from: null }] : [])]
      case 'choose': {
        // "Cualquier numero de cartas" crece sin control: se listan 500 combinaciones, pero apply acepta todas.
        const out: Action[] = pr.cancel && pr.min > 0 ? [{ type: 'choose', uids: [] }] : []
        const rec = (start: number, acc: number[]) => {
          if (out.length >= 500) return
          if (pr.cap && acc.reduce((n, u) => n + pr.cap!.w[pr.from.indexOf(u)], 0) > pr.cap.max) return
          if (acc.length >= pr.min && !(pr.strict && acc.length > 1 && !acc.some((u) => pr.strict!.includes(u)))) out.push({ type: 'choose', uids: acc })
          if (acc.length < pr.max) for (let i = start; i < pr.from.length; i++) rec(i + 1, [...acc, pr.from[i]])
        }
        rec(0, [])
        return out
      }
      case 'block': return [{ type: 'block', uid: null }, ...this.blockers().map((uid) => ({ type: 'block' as const, uid }))]
      case 'counter': return [{ type: 'pass' }, ...me.hand.filter((u) => this.canCounter(u)).map((uid) => ({ type: 'counter' as const, uid }))]
      case 'main': {
        const out: Action[] = [{ type: 'endTurn' }]
        for (const uid of me.hand) if (this.canPlay(uid)) out.push({ type: 'play', uid })
        for (const uid of this.field(pr.player)) {
          this.actions(uid).forEach((_, idx) => { if (this.canActivate(uid, idx)) out.push({ type: 'activate', uid, idx }) })
          if (this.card(uid).type === 'Stage') continue
          if (me.don.active > 0) out.push({ type: 'attachDon', uid })
          for (const target of this.attackTargets(uid)) out.push({ type: 'attack', uid, target })
        }
        return out
      }
    }
  }

  allowed(a: Action): boolean {
    const pr = this.s.prompt
    if (a.type === 'choose') {
      if (pr.kind !== 'choose' || new Set(a.uids).size !== a.uids.length || !a.uids.every((u) => pr.from.includes(u))) return false
      if (pr.cap && a.uids.reduce((n, u) => n + pr.cap!.w[pr.from.indexOf(u)], 0) > pr.cap.max) return false
      if (pr.strict && a.uids.length > 1 && !a.uids.some((u) => pr.strict!.includes(u))) return false
      return (a.uids.length >= pr.min && a.uids.length <= pr.max) || (pr.cancel && !a.uids.length)
    }
    const key = (x: Action) => JSON.stringify(x, Object.keys(x).sort())
    return this.legal().some((x) => key(x) === key(a))
  }

  private canPlay(uid: number): boolean {
    const c = this.card(uid)
    if (this.cost(uid) > this.s.players[this.inst(uid).owner].don.active || this.banned(uid)) return false
    return c.type !== 'Event' || this.actions(uid).some((a) => a.proc?.ActivateMain && this.condition(uid, a))
  }
  /** "No puedes jugar ... durante este turno". */
  private banned(uid: number): boolean {
    const i = this.inst(uid), c = this.card(uid), { mods } = this.inst(this.s.players[i.owner].leader)
    return mods.some((m) => (m.k === 'NoHand' && i.zone === 'hand') || (m.k === 'NoPlayFrom' && c.type === 'Character' && (c.cost ?? 0) + 1 >= m.v))
  }
  private canCounter(uid: number): boolean {
    const c = this.card(uid)
    if (c.type === 'Event') return this.cost(uid) <= this.s.players[this.inst(uid).owner].don.active && this.actions(uid).some((a) => a.proc?.Counter && this.condition(uid, a))
    return this.counter(uid) > 0
  }
  private canActivate(uid: number, idx: number): boolean {
    const a = this.actions(uid)[idx]
    return !!a.proc?.ActivateMain && this.condition(uid, a) && !(a.proc.OncePerTurn && this.inst(uid).used[idx] === this.s.turn) && this.payable(uid, a)
  }
  /** Los costes con los que empieza la accion se pueden pagar. */
  private payable(uid: number, a: CardAction): boolean {
    const steps = a.steps ?? []
    for (let i = 0; i < steps.length; i++) {
      const { effect: e = {}, details: d = {} } = steps[i], pile = e.StartTopDeckFromTrash && steps[i + 1]?.details?.FullTargetsRequired
      if (i && !(e.DonTap || e.RestSelf || e.TrashSelf || pile || (d.FullTargetsRequired && !d.NoCancel))) return true
      if (!this.payStep(uid, a, i)) return false
      if (pile) i++
    }
    return true
  }
  private payStep(uid: number, a: CardAction, i: number): boolean {
    const me = this.inst(uid).owner, x = { src: uid, me, prev: [], all: [] }, st = a.steps![i], next = a.steps![i + 1], d = st.details ?? {}, e = st.effect ?? {}, t = st.target?.[0]
    if (Number(e.DonTap ?? 0) > this.s.players[me].don.active || (e.RestSelf && (this.inst(uid).rested || this.has(uid, 'CantRest')))) return false
    if (!i && d.Required && (!this.check(d, x) || (d.LifeXOrMore && this.lifeLocked(me, a)))) return false
    if (e.StartTopDeckFromTrash && next?.details?.FullTargetsRequired)
      return this.s.players[me].trash.filter((u) => this.matches(u, { ...t, TrashCard: undefined }, uid, me)).length >= (next.target![0].TargetCount ?? 0)
    if (!d.FullTargetsRequired || !t) return true
    if (e.DonMinus) return this.donTotal(me) >= e.DonMinus
    if (e.DetachDon) return this.field(me).reduce((n, u) => n + this.inst(u).don, 0) >= t.TargetCount!
    const { don } = this.s.players[t.EnemyOnly ? other(me) : me]
    let from = this.candidates(st, x)
    if (e.AttachRestedDon || e.AttachActiveDon) from = from.filter((u) => this.s.players[this.inst(u).owner].don[e.AttachActiveDon ? 'active' : 'rested'] > 0)
    return from.length + (t.DonAreaCard ? (t.RestedOnly ? don.rested : don.active) : 0) >= (t.TargetCount ?? 0)
  }
  /** "No puedes anadir vidas a tu mano con tus efectos". */
  private lifeLocked(p: PlayerId, a: CardAction) { return this.mod(this.s.players[p].leader, 'NoTakeLife') > 0 && !!a.steps?.some((s) => s.effect?.TakeTopLife || s.effect?.TakeBottomLife) }

  private attackTargets(uid: number): number[] {
    const i = this.inst(uid), foe = this.s.players[other(i.owner)]
    if (this.s.turn <= 2 || i.rested) return [] // nadie ataca en su primer turno
    if (this.s.players[i.owner].hand.length < this.mod(uid, 'AttackTax')) return []
    if (this.has(uid, 'CantAttack') || this.has(uid, 'PassiveCantAttack') || this.has(uid, 'CantRest')) return []
    const fresh = this.card(uid).type !== 'Leader' && i.playedTurn === this.s.turn && !this.has(uid, 'Rush')
    if (fresh && !this.has(uid, 'RushCharacters')) return []
    const active = this.has(uid, 'CanAttackActive'), limit = this.mod(uid, 'CantAttackCost')
    const noLeader = fresh || this.has(uid, 'CantAttackLeader') || this.mod(this.s.players[i.owner].leader, 'NoLeaderAttack') > 0, only = this.passivesOf(other(i.owner), 'OpponentCanOnlyAttackMyName').map(([src]) => this.card(src).name)
    return [...(noLeader ? [] : [foe.leader]), ...foe.chars.filter((c) => (active || this.inst(c).rested) && !(limit && this.card(c).cost! <= limit))].filter((u) => only.every((n) => this.card(u).type === 'Character' && named(this.card(u), [n])))
  }
  private blockers(): number[] {
    const { attacker, target } = this.s.battle!
    if (this.has(attacker, 'Unblockable') || this.mod(this.s.players[this.inst(attacker).owner].leader, 'NoBlockers')) return []
    const weak = this.mod(attacker, 'NoBlockerPower'), cheap = this.mod(attacker, 'NoBlockerCost') // guardan el limite + 1
    // El texto oficial prohibe los de X "o mas", asi que el limite no se incluye.
    const limit = this.passive(attacker, 'BlockerMustBeXOrLess') || Infinity
    return this.s.players[this.inst(target).owner].chars.filter((u) => u !== target && !this.inst(u).rested && this.has(u, 'Blocker') && !this.has(u, 'CantRest') && this.power(u) < limit && !(weak && this.power(u) < weak) && !(cheap && this.cost(u) < cheap))
  }

  // ---------- Aplicar acciones ----------

  apply(action: Action): this {
    if (!this.allowed(action)) throw new Error(`Accion no permitida: ${JSON.stringify(action)} en ${this.s.prompt.kind}`)
    this.perform(action)
    this.run()
    return this
  }

  private perform(a: Action) {
    const { s } = this, pr = s.prompt, p = pr.player, me = s.players[p]
    s.prompt = { kind: 'main', player: s.active }
    switch (a.type) {
      case 'mulligan':
        if (a.redraw) { for (const u of [...me.hand]) this.move(u, 'deck'); this.shuffle(p); this.draw(p, 5); this.log('Mulligan', p) }
        if (p === s.first) s.prompt = { kind: 'mulligan', player: other(p) }
        else this.beginGame()
        return
      case 'endTurn': {
        this.log('EndTurn', p); s.stack.push({ t: 'endTurn' })
        const later = s.delayed.filter((x) => x.main === undefined).map(({ src, idx }) => this.task(src, idx)); s.delayed = s.delayed.filter((x) => x.main !== undefined)
        s.stack.push(...later.reverse()); this.fire('EndOfTurn', this.field(p)); return
      }
      case 'attachDon':
        me.don.active--; this.inst(a.uid).don++; this.log('AttachDon', p, a.uid, undefined, 1); this.fire('DonGiven', this.field(p)); return
      case 'play': {
        const c = this.card(a.uid)
        if (c.type === 'Event') { this.start(a.uid, 'ActivateMain'); this.eventUsed(a.uid); return }
        this.payDon(p, this.cost(a.uid)); me.discounts = me.discounts.filter((x) => !this.matches(a.uid, x.t, me.leader, p)); s.stack.push({ t: 'deploy', uid: a.uid, rested: false }); return
      }
      case 'activate':
        this.inst(a.uid).used[a.idx] = s.turn; this.log('Activate', p, a.uid)
        s.stack.push(this.task(a.uid, a.idx)); return
      case 'attack': {
        s.battle = { attacker: a.uid, target: a.target }; this.log('Attack', p, a.uid, a.target)
        s.stack.push({ t: 'battle', stage: 'block' })
        const onLeader = this.card(a.target).type === 'Leader'
        this.rest(a.uid)
        if (this.mod(a.uid, 'AttackTax')) { const x = s.cards.find((c) => c.owner !== p && this.raw(c.uid).some((y) => y.proc?.AttackTax))!; s.stack.push(this.task(x.uid, this.raw(x.uid).findIndex((y) => y.proc?.AttackTax))) }
        this.fire('OnAttack', [a.uid]); if (onLeader) this.fire('OnAttackLeader', [a.uid])
        if (a.uid === me.leader) this.fire('MyLeaderAttacks', this.field(p))
        this.fire('OnOpponentAttack', this.field(other(p))); this.fire('OnOpponentAttackThis', [a.target]); if (onLeader) this.fire('MyLeaderAttacked', this.field(other(p)))
        return
      }
      case 'block':
        s.stack.push({ t: 'battle', stage: 'clash' })
        if (a.uid !== null) {
          s.battle!.target = a.uid; this.log('Blocker', p, a.uid)
          this.rest(a.uid); this.fire('OnBlock', [a.uid]); this.fire('OpponentActivatesBlocker', this.field(other(p)))
        }
        return
      case 'counter': {
        const c = this.card(a.uid)
        s.stack.push({ t: 'battle', stage: 'counter' })
        const value = this.counter(a.uid)
        this.log('Counter', p, a.uid, undefined, c.type === 'Event' ? undefined : value)
        if (c.type === 'Event') { this.start(a.uid, 'Counter'); this.eventUsed(a.uid, false) }
        else { this.addMod(s.battle!.target, 'power', value, 'battle'); this.move(a.uid, 'trash') }
        return
      }
      case 'pass': s.stack.push({ t: 'battle', stage: 'damage' }); return
      case 'trigger': {
        const uid = (pr as { uid: number }).uid
        if (!a.use) { this.takeLife(uid); return }
        this.log('UseTrigger', p, uid); this.move(uid, 'resolving'); s.stack.push({ t: 'cleanup', uid }); this.start(uid, 'Trigger')
        this.fire('YouActivateTrigger', this.field(p)); this.fire('OppActivatesTrigger', this.field(other(p))); return
      }
      case 'replace': this.move(a.uid, 'trash'); this.log('TrashCard', p, a.uid); return // la tarea "deploy" sigue pendiente
      case 'order': {
        const o = pr as Extract<typeof pr, { kind: 'order' }>, up = o.to === 'top' || o.to === 'life' || (o.to === 'either' && a.top)
        this.place(a.uid, up ? o.placed : null)
        const next = { ...o, placed: o.placed + (up ? 1 : 0) }
        if (s.look.length > (o.to === 'either' ? 0 : 1)) s.prompt = next
        else this.placeRest(next.to)
        return
      }
      case 'orderAny': this.placeRest((pr as Extract<typeof pr, { kind: 'order' }>).to); return
      case 'option': {
        const t = this.top()
        if (a.i < 0) { this.finish(t, false); return }
        const what = (pr as Extract<typeof pr, { kind: 'option' }>).what
        if (what === 'confirm') t.confirmed = t.step
        else if (what === 'restDon') t.mix = Number((pr as Extract<typeof pr, { kind: 'option' }>).labels[a.i])
        else if (what === 'cost') { t.cost = a.i; t.did = true; t.step++; this.log('DeclareCost', p, t.src, undefined, a.i) }
        else t.step = this.stepOf(t).effect!.Choices![a.i].JumpToStep
        return
      }
      case 'don': {
        const t = this.top(), e = this.stepOf(t).effect!
        if (a.from === null) { if (e.OptionalReturnDon) this.endDon(t); else this.finish(t, false); return }
        this.takeDon(t, a.from, !!e.DetachDon); return
      }
      case 'choose': {
        const t = this.top(), st = this.stepOf(t)
        if (a.uids.length < (pr as Extract<typeof pr, { kind: 'choose' }>).min) { this.finish(t, false); return }
        this.applyStep(t, st, a.uids); return
      }
    }
  }

  private top() { return this.s.stack[this.s.stack.length - 1] as EffectTask }
  /** Paso actual, con los filtros que dependen de lo ya elegido puestos en su sitio. */
  private stepOf(t: EffectTask): Step {
    const st = this.raw(t.src)[t.idx].steps![t.step], tg = st.target?.[0], prev = t.prev.length ? this.card(t.prev[0]) : undefined
    if (!tg || !(tg.NameMatchesSaved || tg.TargetCountSavedCount || tg.DifferentColorFromPrevTarget || tg.SecondCostOrLessCheckPrevTarget)) return st
    const n = { ...tg }
    if (tg.NameMatchesSaved) n.OnlyNames = t.saved === undefined ? [] : [this.card(t.saved).name]
    if (tg.TargetCountSavedCount) n.TargetCount = t.n ?? 0
    if (tg.DifferentColorFromPrevTarget) n.NotColors = prev?.colors.join()
    if (tg.SecondCostOrLessCheckPrevTarget && prev) n.CostOrLess = tg.CombinedCostXOrLess !== undefined ? tg.CombinedCostXOrLess - (prev.cost ?? 0) : (prev.cost ?? 0) <= tg.SecondCostOrLess! ? tg.CostOrLess : tg.SecondCostOrLess
    return { ...st, target: [n] }
  }
  /** Se ha activado un evento: lo ven los dos jugadores. */
  private eventUsed(uid: number, log = true) {
    const p = this.inst(uid).owner, pl = this.s.players[p], cost = this.card(uid).cost ?? 0, { turn } = this.s
    if (log) this.log('ActivateEvent', p, uid)
    pl.event = { turn, cost: pl.event.turn === turn ? Math.max(cost, pl.event.cost) : cost }
    this.fire('YouActivateEvent', this.field(p)); this.fire('OppActivatesEvent', this.field(other(p)))
  }

  /** Coloca una carta mirada: en la posicion n de su zona, o al fondo. */
  private place(uid: number, n: number | null) {
    const i = this.inst(uid), l = this.s.players[i.owner][i.zone as 'deck' | 'life']
    l.splice(l.indexOf(uid), 1); if (n === null) l.push(uid); else l.splice(n, 0, uid)
    this.s.look = this.s.look.filter((u) => u !== uid)
  }
  private placeRest(to: string) { if (to === 'bottom') for (const u of [...this.s.look]) this.place(u, null); this.s.look = [] }

  private beginGame() {
    const { s } = this
    for (const p of [0, 1] as PlayerId[]) {
      const pl = s.players[p]
      // La primera carta del mazo queda en el fondo de la vida.
      for (let i = 0; i < this.card(pl.leader).life!; i++) { const u = pl.deck.shift()!; this.inst(u).zone = 'life'; pl.life.unshift(u) }
    }
    this.startTurn(s.first)
  }

  private startTurn(p: PlayerId) {
    const { s } = this, me = s.players[p]
    s.turn++; s.active = p; this.log('StartTurn', p)
    const kept = Math.min(me.frozenDon, me.don.rested), cage = Math.max(-1, ...([0, 1] as PlayerId[]).flatMap((x) => this.passivesOf(x, 'FreezeAllCostOrLess').map(([, , v]) => v)))
    me.frozenDon = 0
    for (const u of this.field(p)) {
      const i = this.inst(u); me.don.rested += i.don; i.don = 0
      const caged = this.card(u).type === 'Character' && this.cost(u) <= cage
      if (this.mod(u, 'Freeze')) i.mods = i.mods.filter((m) => m.k !== 'Freeze'); else if (!caged) i.rested = false
    }
    me.don.active += me.don.rested - kept; me.don.rested = kept
    s.prompt = { kind: 'main', player: p }
    s.stack.push({ t: 'draw' }); this.fire('StartOfTurn', this.field(p))
  }
  private drawPhase() {
    const { s } = this, p = s.active, me = s.players[p]
    if (s.turn > 1) this.draw(p, 1)
    const n = Math.min(s.turn === 1 ? 1 : 2, me.don.deck)
    me.don.deck -= n; me.don.active += n
    const later = s.delayed.filter((x) => x.main === p); s.delayed = s.delayed.filter((x) => x.main !== p)
    s.stack.push(...later.map(({ src, idx }) => this.task(src, idx)))
    if (n) this.fire('DrewDonForTurn', this.field(p))
  }
  /** "Al final de este turno" sobre cartas sueltas. Devuelve si ha pasado algo. */
  private atEnd(): boolean {
    const { s } = this, me = s.players[s.active], n = s.stack.length, lead = this.inst(me.leader)
    for (const p of [s.active, other(s.active)]) for (const u of this.field(p)) for (const [k, how] of [['AtEndTrash', 'trash'], ['AtEndHand', 'hand'], ['AtEndDeck', 'deckBottom']] as const)
      if (this.mod(u, k)) { this.inst(u).mods = this.inst(u).mods.filter((m) => m.k !== k); s.stack.push({ t: 'leave', uid: u, how, by: p, src: u, tried: [] }) }
    const don = Math.min(this.mod(me.leader, 'DonAtEnd'), me.don.rested), heal = this.mod(me.leader, 'HealAtEnd')
    lead.mods = lead.mods.filter((m) => m.k !== 'DonAtEnd' && m.k !== 'HealAtEnd')
    if (don) { me.don.rested -= don; me.don.active += don; this.log('ActivateDon', s.active, undefined, undefined, don) }
    for (const u of me.deck.slice(0, heal)) { this.move(u, 'life'); this.log('Heal', s.active, undefined, undefined, 1) }
    return s.stack.length > n
  }

  // ---------- Pila de tareas ----------

  private run() {
    const { s } = this
    for (;;) {
      if (this.checkLoss()) return
      if (s.prompt.kind !== 'main' || !s.stack.length) return
      const t = s.stack[s.stack.length - 1]
      switch (t.t) {
        case 'effect': this.runEffect(t); break
        case 'deploy': this.runDeploy(t); break
        case 'leave': this.runLeave(t); break
        case 'cleanup': s.stack.pop(); if (this.inst(t.uid).zone === 'resolving') this.move(t.uid, 'trash'); break
        case 'endTurn':
          if (this.atEnd()) break
          s.stack.pop()
          for (const p of [s.active, other(s.active)]) if (!s.players[p].deck.length && this.deckRule(p, 'LosesAtDeckoutEnd')) { this.win(other(p), 'mazo vacio'); return }
          for (const c of s.cards) c.mods = c.mods.filter((m) => m.until !== 'battle' && m.until > s.turn)
          // shortcut: "hasta tu proximo turno" cuenta un turno, aunque haya uno extra por medio; solo OP05-119 lo da.
          { const next = s.extra ? s.active : other(s.active); s.extra = false; this.startTurn(next) } break
        case 'draw': s.stack.pop(); this.drawPhase(); break
        case 'setup': s.stack.pop(); for (const p of [0, 1] as PlayerId[]) this.draw(p, 5); s.prompt = { kind: 'mulligan', player: s.first }; break
        case 'restBy': s.stack.pop(); if (!t.saved) this.restNow(t.uid, t.by, t.src); break
        case 'damage': this.damage(t); break
        case 'battle': s.stack.pop(); this.runBattle(t.stage)
      }
    }
  }

  private checkLoss(): boolean {
    if (this.s.winner !== null) return true
    for (const p of [this.s.active, other(this.s.active)]) if (this.s.turn > 0 && !this.s.players[p].deck.length && !this.deckRule(p, 'LosesAtDeckoutEnd')) { this.win(this.deckRule(p, 'WinsByDeckout') ? p : other(p), 'mazo vacio'); return true }
    return false
  }
  /** Regla del lider sobre quedarse sin mazo: vale aunque sus efectos esten anulados. */
  private deckRule(p: PlayerId, k: string) { return passives(this.card(this.s.players[p].leader), k).length > 0 }
  private win(p: PlayerId, reason: string) {
    Object.assign(this.s, { winner: p, reason, stack: [], look: [], prompt: { kind: 'over', player: p } }); this.log('Win', p)
  }

  /** El jugador abandona la partida. */
  concede(p: PlayerId): this { this.win(other(p), 'abandono'); return this }

  private runBattle(stage: 'block' | 'clash' | 'counter' | 'damage' | 'after') {
    const { s } = this, b = s.battle!, on = (u: number) => this.inst(u).zone === 'field', isChar = (u: number) => this.card(u).type === 'Character'
    const alive = on(b.attacker) && on(b.target), foe = this.inst(b.target).owner
    if (stage === 'after' || !alive) {
      for (const u of [...this.field(0), ...this.field(1)]) if (this.mod(u, 'AfterBattleDeck')) s.stack.push({ t: 'leave', uid: u, how: 'deckBottom', by: this.inst(u).owner, src: u, tried: [] })
      for (const c of s.cards) c.mods = c.mods.filter((m) => m.until !== 'battle')
      s.battle = null
      if (stage === 'after' && alive && isChar(b.attacker) && isChar(b.target)) { this.fire('AfterFailedKO', [b.attacker], { main: b.target }); this.fire('AfterFailedKO', [b.target], { main: b.attacker }) }
      return
    }
    if (stage === 'block') {
      if (this.blockers().length) s.prompt = { kind: 'block', player: foe }
      else s.stack.push({ t: 'battle', stage: 'clash' })
    } else if (stage === 'clash') {
      s.stack.push({ t: 'battle', stage: 'counter' })
      for (const [me, rival] of [[b.attacker, b.target], [b.target, b.attacker]])
        if (isChar(rival)) this.fire('BattlingStrikeType', [me], { test: (v) => this.attribute(rival, v) })
    } else if (stage === 'counter') s.prompt = { kind: 'counter', player: foe }
    else {
      const atk = this.power(b.attacker), def = this.power(b.target), hit = atk >= def
      this.log('CombatResult', this.inst(b.attacker).owner, b.attacker, b.target, atk, def)
      s.stack.push({ t: 'battle', stage: 'after' })
      if (!isChar(b.target)) { if (hit) s.stack.push({ t: 'damage', p: foe, n: this.has(b.attacker, 'DoubleAttack') ? 2 : 1, first: true, banish: this.has(b.attacker, 'Banish'), atk: b.attacker }) }
      else {
        this.addMod(b.attacker, 'Battled', 1, s.turn)
        const by = (k: string, yes: boolean) => this.values(b.target, k).some((v) => this.attribute(b.attacker, v) === yes)
        const immune = this.has(b.target, 'Immune') || this.has(b.target, 'ImmuneToBattle') || by(isChar(b.attacker) ? 'ImmuneToStrikes' : 'ImmuneToLeaderStrikes', true) || (isChar(b.attacker) && by('VulnerableToStrikes', false))
        if (hit && !immune) s.stack.push({ t: 'leave', uid: b.target, how: 'ko', tried: [] })
        // Se comprueba antes del K.O.: el DON!! y el estado cuentan mientras la carta sigue en juego.
        this.fire('AfterBattleCharacter', hit && !immune ? [b.attacker] : [b.attacker, b.target])
      }
    }
  }

  private damage(t: Extract<Task, { t: 'damage' }>) {
    const { p, n, first, banish } = t, pl = this.s.players[p]
    if (!t.saved) for (const src of pl.chars) for (const [idx, a] of this.actions(src).entries()) {
      const key = `${src}:${idx}`
      if (!a.proc?.PreTakeDamage || t.tried?.includes(key) || !this.condition(src, a)) continue
      t.tried = [...(t.tried ?? []), key]; this.s.stack.push({ ...this.task(src, idx), rep: true }); return
    }
    this.s.stack.pop()
    if (t.saved) { if (n > 1) this.s.stack.push({ ...t, n: n - 1, first: false, tried: [], saved: false }); return }
    // Regla oficial: el segundo dano de Double Attack no derrota a quien tenia 1 vida.
    if (!pl.life.length) { if (first) this.win(other(p), 'sin vidas'); return }
    const uid = pl.life[0]
    this.log('LeaderHit', p, pl.leader, undefined, 1, t.own ? 1 : undefined)
    if (n > 1) this.s.stack.push({ t: 'damage', p, n: n - 1, first: false, banish, atk: t.atk })
    if (t.atk !== undefined && this.inst(t.atk).zone === 'field') this.fire('IHitLeader', [t.atk])
    this.fire('AnyHitLeader', this.field(other(p))); this.fire('MyLeaderHit', this.field(p))
    if (banish) { this.log('TrashLife', p, uid); this.move(uid, 'trash') }
    else if (this.raw(uid).some((a) => a.proc?.Trigger && this.condition(uid, a))) this.s.prompt = { kind: 'trigger', player: p, uid }
    else this.takeLife(uid)
  }
  private takeLife(uid: number) {
    const i = this.inst(uid)
    if (i.faceUp && this.passive(this.s.players[i.owner].leader, 'FaceUpLifeGoesToDeck')) this.move(uid, 'deck')
    else this.move(uid, 'hand')
  }

  private runDeploy(t: Extract<Task, { t: 'deploy' }>) {
    const { s } = this, i = this.inst(t.uid), pl = s.players[i.owner], c = this.card(t.uid)
    if (c.type === 'Character' && pl.chars.length >= MAX_CHARS) { s.prompt = { kind: 'replace', player: i.owner, uid: t.uid }; return }
    s.stack.pop()
    if (c.type === 'Stage' && pl.stage !== null) this.move(pl.stage, 'trash')
    const from = i.zone, isChar = c.type === 'Character', mine = this.field(i.owner), foe = this.field(other(i.owner)), main = t.uid
    this.move(t.uid, 'field'); i.playedTurn = s.turn; i.rested = t.rested || (isChar && this.has(pl.leader, 'AllDeployRested')); this.log('Deploy', i.owner, t.uid)
    if (!this.has(pl.leader, 'NoOnPlays')) this.fire('OnPlay', [t.uid])
    if (!isChar) return
    this.fire('YouDeployed', mine, { main }); this.fire('OppDeployed', foe, { main })
    if (c.trigger) this.fire('YouDeployedTriggerCharacter', mine, { main })
    if (from === 'hand' && vanilla(c)) this.fire('YouDeployedVanillaFromHand', mine, { main })
    if (from === 'trash') { this.fire('YouDeployedFromTrash', mine, { main, test: (v) => inCats(c, v) }); this.fire('DeployedAnyFromTrash', mine, { main }) }
    const byChar = t.by !== undefined && this.card(t.by).type === 'Character' && this.inst(t.by).owner === i.owner
    if (byChar) this.fire('OppDeploysThroughCharacter', foe, { main }); else this.fire('OppDeploysOriginalCostXOrMore', foe, { main, test: (v) => (c.cost ?? 0) >= Number(v) })
  }

  /** Saca una carta del campo por un efecto o un combate, dejando antes que se aplique un "en su lugar". */
  private runLeave(t: Extract<Task, { t: 'leave' }>) {
    const { s } = this, i = this.inst(t.uid), p = i.owner, c = this.card(t.uid)
    if (i.zone !== 'field' || t.saved || (t.by !== undefined && (this.unremovable(t.uid, t.by) || (t.how === 'ko' && this.immuneToKo(t.uid, t.by, t.src))))) { s.stack.pop(); return }
    if (t.how === 'ko' && t.by === undefined && this.mod(t.uid, 'Tenacity') && !t.tried.includes('T')) {
      const x = s.cards.find((e) => e.owner === p && this.raw(e.uid).some((a) => a.proc?.Tenacity))!, idx = this.raw(x.uid).findIndex((a) => a.proc?.Tenacity)
      t.tried.push('T')
      if (this.payable(x.uid, this.raw(x.uid)[idx])) { s.stack.push({ ...this.task(x.uid, idx), rep: true, look: s.look }); s.look = []; return }
    }
    for (const src of this.field(p)) for (const [idx, a] of this.actions(src).entries()) {
      const x = a.proc ?? {}, key = `${src}:${idx}`
      if (t.tried.includes(key) || (x.OncePerTurn && this.inst(src).used[idx] === s.turn) || (x.OnlyOppActions && (t.by === undefined ? !x.PreAllyKO : t.by === p))) continue // "por tu rival" incluye el combate; "por un efecto de tu rival", no
      const kinds = LEAVE_KEYS[t.how].filter((k) => t.by !== undefined || k === 'KO')
      const own = src === t.uid && (kinds.some((k) => x[`Pre${k}`] === true) || (!!x.PreKOCombatOnly && t.how === 'ko' && t.by === undefined))
      const ally = !(src === t.uid && x.PreAllyNotSelf) && c.type === 'Character' && (kinds.some((k) => x[`PreAlly${k}`]) || (kinds.includes('CharacterKOEffectOnly') && x.PreCharacterKOEffectOnly && named(c, x.PreCharacterKOEffectOnly)))
        && (!x.PreAllyCategory || inCats(c, x.PreAllyCategory)) && (!x.PreAllyStrikeType || strikes(c, x.PreAllyStrikeType)) && !(x.PreAllyCostOrLower !== undefined && this.cost(t.uid) > x.PreAllyCostOrLower)
        && !(x.PreAllyOriginalPowerOrLower !== undefined && this.basePower(t.uid) > x.PreAllyOriginalPowerOrLower) && !(x.PreAllyOriginalPowerOrMore !== undefined && this.basePower(t.uid) < x.PreAllyOriginalPowerOrMore)
        && (!x.PreAllyColor || inColors(c, x.PreAllyColor)) && !(x.PreAllyOriginalCostOrMore !== undefined && c.cost! < x.PreAllyOriginalCostOrMore) && !(x.PreAllyOriginalCostOrLower !== undefined && c.cost! > x.PreAllyOriginalCostOrLower)
        && !(x.PreAllyPowerOrMore !== undefined && this.power(t.uid) < x.PreAllyPowerOrMore) && !(x.PreAllyRested && !i.rested) && !(x.PreAllyNotNamed && named(c, x.PreAllyNotNamed)) && !(x.PreAllyNamed && !named(c, x.PreAllyNamed))
      if (!(own || ally) || !this.condition(src, a) || !this.payable(src, a)) continue
      t.tried.push(key)
      if (x.OncePerTurn) this.inst(src).used[idx] = s.turn
      s.stack.push({ ...this.task(src, idx, t.uid), rep: true, look: s.look }); s.look = []; return
    }
    s.stack.pop()
    const isChar = c.type === 'Character', { by } = t, removed = (): EffectTask[] => (by === undefined || !isChar ? [] : [
      ...this.triggers('YouRemovedCharacter', this.field(by)), ...this.triggers('YourCharacterRemoved', this.field(p), { test: (v, x) => inCats(c, v) && !(x.OnlyOppActions && by === p) }),
      ...(t.how === 'hand' && by !== p ? this.triggers('YouBouncedOppCharacter', this.field(by)) : [])])
    if (t.how !== 'ko') {
      const [zone, bottom] = { hand: ['hand', false], deckBottom: ['deck', true], deckTop: ['deck', false], lifeTop: ['life', false], lifeBottom: ['life', true], trash: ['trash', false] }[t.how] as [Inst['zone'], boolean]
      this.log({ hand: 'ToHand', deckBottom: 'ToDeck', deckTop: 'ToDeck', lifeTop: 'ToLife', lifeBottom: 'ToLife', trash: 'TrashCard' }[t.how], p, t.uid)
      this.move(t.uid, zone, { bottom, faceUp: zone === 'life' }); this.queue(removed()); return
    }
    // Las condiciones de [On K.O.] miran la carta antes de salir.
    const tasks = [...this.triggers('OnKO', [t.uid]), ...(t.by === undefined ? [] : this.triggers('OnKOEffectOnly', [t.uid]))]
    const base = this.basePower(t.uid), strong = (min?: number) => min === undefined || base >= min
    // El filtro del primer paso se mira con la carta todavia en juego.
    const matching = !isChar ? [] : this.field(p).flatMap((src) => this.actions(src).flatMap((a, idx) => (a.proc?.YourCharacterMatchingTargetKOd && this.matches(t.uid, a.steps![0].target![0], src, p) ? [`${src}:${idx}`] : [])))
    const rival = s.battle && by === undefined ? (s.battle.attacker === t.uid ? s.battle.target : s.battle.attacker) : undefined
    this.log('Destroyed', p, t.uid, t.src, undefined, t.by === p ? 1 : undefined); this.move(t.uid, 'trash')
    if (isChar) {
      s.players[p].koTurn = s.turn
      if (rival !== undefined && this.card(rival).type === 'Character' && this.inst(rival).zone === 'field') tasks.push(...this.triggers('BattleKO', [rival]))
      tasks.push(...this.triggers('OpponentCharacterKOd', this.field(other(p))), ...this.triggers('YourCharacterMatchingTargetKOd', this.field(p), { test: (_, __, key) => matching.includes(key) }),
        ...this.triggers('YourCharacterOriginalPowerXOrMoreKOd', this.field(p), { test: (v, x) => !x.YourCharacterKOd && strong(Number(v)) }), ...removed())
    }
    this.queue([...tasks, ...this.triggers('YourCharacterKOd', this.field(p), { test: (v, x) => inCats(c, v) && strong(x.YourCharacterOriginalPowerXOrMoreKOd) }), ...this.triggers('AnyCharacterKOd', [...this.field(0), ...this.field(1)])])
  }
  /** "No puede salir del campo por efectos". */
  private unremovable(uid: number, by: PlayerId) { return by !== this.inst(uid).owner && (this.has(uid, 'ImmuneToRemoval') || (this.card(uid).type === 'Character' && this.passivesOf(by, 'OpponentFieldImmuneToRemoval').length > 0)) }
  private immuneToKo(uid: number, by: PlayerId, src?: number): boolean {
    const mine = by === this.inst(uid).owner
    if (this.mod(uid, 'KoProof') || (!mine && this.mod(uid, 'KoProofOpp'))) return true
    if (src !== undefined && this.card(src).type === 'Character' && (this.values(uid, 'VulnerableToNoncombat').some((v) => !this.attribute(src, v)) || (!mine && this.values(uid, 'ImmuneToRemovalFromCharactersXBasePowerOrLess').some((v) => this.basePower(src) <= v)))) return true
    const counts = (src: number) => !(mine && /by your opponent.s effects/i.test(this.card(src).text ?? ''))
    if (this.has(uid, 'Immune') || (this.has(uid, 'ImmuneToNoncombat') && counts(uid))) return true
    return this.field(this.inst(uid).owner).some((src) => counts(src) && !this.silenced(src)
      && passives(this.card(src), 'OtherCharsImmuneToNoncombatKO').some(([a, st]) => this.condition(src, a) && this.matches(uid, st.target![0], src, this.inst(src).owner)))
  }

  // ---------- Efectos ----------

  private task(src: number, idx: number, main?: number): EffectTask { return { t: 'effect', src, idx, step: 0, me: this.inst(src).owner, prev: [], all: [], main } }
  private start(uid: number, kind: string) { this.s.stack.push(this.task(uid, this.raw(uid).findIndex((a) => a.proc?.[kind]))) }
  private triggers(kind: string, uids: number[], o: { main?: number; test?: Test } = {}): EffectTask[] {
    const out: EffectTask[] = []
    for (const uid of uids) this.actions(uid).forEach((a, idx) => {
      if (!a.proc?.[kind] || (o.test && !o.test(a.proc[kind], a.proc, `${uid}:${idx}`)) || !this.condition(uid, a)) return
      const i = this.inst(uid)
      if (a.proc.OncePerTurn) { if (i.used[idx] === this.s.turn) return; i.used[idx] = this.s.turn }
      out.push(this.task(uid, idx, o.main))
    })
    return out.sort((a, b) => +(b.me === this.s.active) - +(a.me === this.s.active)) // primero el jugador del turno
  }
  /** Lo que se dispara durante un efecto espera a que ese efecto termine; se resuelve en el orden en que se disparo. */
  private queue(tasks: EffectTask[]) {
    const { stack } = this.s
    let at = stack.length
    while (at > 0 && ['effect', 'deploy', 'leave'].includes(stack[at - 1].t)) at--
    stack.splice(at, 0, ...tasks.reverse())
  }
  private fire(kind: string, uids: number[], o?: { main?: number; test?: Test }) { this.queue(this.triggers(kind, uids, o)) }

  /** Termina un efecto. "done" falso: se cancelo o no se pudo pagar. */
  private finish(t: EffectTask, done: boolean) {
    const { s } = this
    s.stack.splice(s.stack.lastIndexOf(t), 1)
    s.look = (t.look ?? []).filter((u) => ['deck', 'life', 'trash', 'hand'].includes(this.inst(u).zone))
    if (t.rep && done) { const l = s.stack.findLast((x) => x.t === 'leave' || x.t === 'damage' || x.t === 'restBy'); if (l) l.saved = true }
    if (!done && !t.did && this.inst(t.src).used[t.idx] === s.turn) delete this.inst(t.src).used[t.idx]
  }

  private runEffect(t: EffectTask) {
    const { s } = this, a = this.raw(t.src)[t.idx], steps = a.steps ?? []
    if (t.step >= steps.length) { this.finish(t, true); return }
    const st = this.stepOf(t), d = st.details ?? {}, e = st.effect ?? {}, tg = st.target?.[0], me = s.players[t.me]
    const skip = () => { if (tg) t.prev = []; t.step = d.EndAfterStep ? steps.length : t.step + 1 }
    if (!this.check(d, { me: t.me, src: t.src, prev: t.prev, cost: t.cost }) || (d.LifeXOrMore && this.lifeLocked(t.me, a))) { if (d.Required) this.finish(t, false); else skip(); return }
    if (this.tapCost(t, e) > me.don.active) { this.finish(t, false); return }
    if (d.ConfirmAction && t.confirmed !== t.step) { s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'confirm', labels: ['Confirm'], cancel: true }; return }
    if (e.DeclareCost) { s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'cost', labels: Array.from({ length: 11 }, (_, i) => `${i}`), cancel: false }; return }
    if (tg?.AutoCopyPreviousTargets && !t.prev.length) { skip(); return }
    if (e.Choices) {
      const labels = e.Choices.map((c) => c.ButtonText.replace(/^.*\./, ''))
      if (labels.length === 1 && labels[0] !== 'ConfirmRevealedCard') { t.step = e.Choices[0].JumpToStep; return }
      s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'choice', labels, cancel: !d.NoCancel }; return
    }
    if (e.RestAnyDon && t.mix === undefined) { if (!me.don.active) { t.mix = 0; return } s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'restDon', labels: Array.from({ length: me.don.active + 1 }, (_, i) => String(i)), cancel: false }; return }
    if (!tg || e.RestAnyDon || Object.keys(e).some((k) => k.startsWith('StartTopDeckFrom'))) { this.applyStep(t, st, []); return }
    if (e.DonMinus || e.OptionalReturnDon || e.DetachDon) { this.askDon(t, Number(e.DonMinus ?? tg.TargetCount), d, e); return }
    if (e.DonMinusToOppCount) { this.askDon(t, Math.max(0, this.donTotal(t.me) - this.donTotal(other(t.me))) + (t.don ?? 0), d, e); return }
    if (tg.DonAreaCard && (tg.DeployedCharacter || tg.Leader || tg.StageCard)) { this.restMixed(t, st, tg, d); return }
    if (tg.DonAreaCard && d.FullTargetsRequired) { // es un coste: se paga entero o no se paga
      const { don } = s.players[tg.EnemyOnly ? other(t.me) : t.me]
      if ((e.Activate ? don.rested : don.active) < (tg.TargetCount ?? 0)) { this.finish(t, false); return }
      if (!d.NoCancel && t.confirmed !== t.step && !(a.proc?.ActivateMain && !t.step)) { s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'confirm', labels: ['Confirm'], cancel: true }; return }
    }
    if (tg.DonAreaCard) { this.donStep(tg, e, t); t.did = true; t.step = d.EndAfterStep ? steps.length : t.step + 1; return }
    if (tg.AutoSelf) { this.applyStep(t, st, this.inst(t.src).zone === 'field' || (e.SendToHand && ['trash', 'resolving'].includes(this.inst(t.src).zone)) ? [t.src] : [], false); return }
    if (tg.AutoCopyPreviousTargets) { this.applyStep(t, st, t.prev); return }
    if (tg.AutoMainTarget) { this.applyStep(t, st, this.inst(t.main!).zone === 'field' && (!tg.DeployedCharacter || this.matches(t.main!, tg, t.src, t.me)) ? [t.main!] : []); return }
    const all = this.candidates(st, t)
    // El DON!! que se da es siempre del dueño de la carta que lo recibe.
    const give = e.AttachRestedDon ? 'rested' : e.AttachActiveDon ? 'active' : null, donor = (u: number) => s.players[this.inst(u).owner].don[give!] > 0
    const w = (u: number) => (tg.CombinedPowerXOrLess !== undefined ? this.power(u) : this.cost(u)), limit = tg.CombinedPowerXOrLess ?? (tg.SecondCostOrLessCheckPrevTarget ? undefined : tg.CombinedCostXOrLess)
    const from = (give && all.some(donor) ? all.filter(donor) : all).filter((u) => limit === undefined || w(u) <= limit)
    if (tg.AutoAllMatchingTargets) { this.applyStep(t, st, from); return }
    const max = tg.TargetCountHandOverflow !== undefined ? Math.max(0, me.hand.length - tg.TargetCountHandOverflow) : tg.TargetCount ?? 0
    const full = !!d.FullTargetsRequired
    if (full && !d.NoCancel && max > from.length) { this.finish(t, false); return } // no se puede pagar: el resto no ocurre
    const useless = !from.length || !max || (give && !from.some(donor))
    if (useless && !(tg.TopDeckCard && s.look.length)) { this.applyStep(t, st, []); return }
    // Con cartas miradas se pregunta siempre: el jugador tiene que poder verlas.
    s.prompt = { kind: 'choose', player: t.me, src: t.src, from, min: full ? Math.min(max, from.length) : 0, max: Math.min(max, from.length), cancel: full && !d.NoCancel, ...(limit === undefined ? {} : { cap: { max: limit, w: from.map(w) } }),
      ...(max > 1 && tg.SecondCostOrLess !== undefined ? { strict: from.filter((u) => this.cost(u) <= tg.SecondCostOrLess!) } : {}) } // "1 de coste X y 1 de coste Y"
  }
  /** DON!! que gira el paso: un evento paga su coste actual, y nada si lo activa otra carta. */
  private tapCost(t: EffectTask, e: Params): number {
    if (!e.TrashSelf || this.card(t.src).type !== 'Event') return Number(e.DonTap ?? 0)
    return t.free || this.inst(t.src).zone !== 'hand' ? 0 : this.cost(t.src)
  }

  /** "Gira X cartas" donde tambien valen los DON!!: primero cuantos DON!!, despues que cartas. */
  private restMixed(t: EffectTask, st: Step, tg: Target, d: Params) {
    const { s } = this, e = st.effect!, pool = this.donPool(s.players[tg.EnemyOnly ? other(t.me) : t.me], e, t.src), from = this.candidates(st, t), want = tg.TargetCount ?? 0, full = !!d.FullTargetsRequired, cancel = full && !d.NoCancel
    if (t.mix === undefined) {
      const options = Array.from({ length: Math.min(want, pool) + 1 }, (_, i) => i).filter((k) => !full || want - k <= from.length)
      if (!options.length) this.finish(t, false)
      else if (options.length === 1) t.mix = options[0]
      else s.prompt = { kind: 'option', player: t.me, src: t.src, what: 'restDon', labels: options.map(String), cancel }
      return
    }
    const left = Math.min(want - t.mix, from.length)
    if (left) s.prompt = { kind: 'choose', player: t.me, src: t.src, from, min: full ? left : 0, max: left, cancel }
    else this.applyStep(t, st, [])
  }

  /** shortcut: enderezar o girar DON!! aplica siempre el maximo; el texto dice "hasta X" y nunca conviene menos. */
  private donStep(tg: Target, e: Params, t: EffectTask) {
    const pl = this.s.players[tg.EnemyOnly ? other(t.me) : t.me]
    this.turnDon(pl, e, Math.min(tg.TargetCount ?? 0, this.donPool(pl, e, t.src)), t.me)
  }
  /** Cuantos DON!! puede tocar este efecto. */
  private donPool(pl: Player, e: Params, src: number): number {
    if (e.Rest) return pl.don.active
    if (e.Freeze) return pl.don.rested - pl.frozenDon
    return e.Activate && this.card(src).type === 'Character' && this.mod(this.s.players[this.inst(src).owner].leader, 'NoDonActive') ? 0 : pl.don.rested
  }
  private turnDon(pl: Player, e: Params, n: number, me: PlayerId) {
    if (e.Rest) { pl.don.active -= n; pl.don.rested += n } else if (e.Activate) { pl.don.rested -= n; pl.don.active += n } else if (e.Freeze) pl.frozenDon += n
    if (n) this.log(e.Rest ? 'RestDon' : e.Freeze ? 'FreezeDon' : 'ActivateDon', me, undefined, undefined, n)
  }

  /** Devolver DON!! al mazo de DON!! (o soltarlo de las cartas), de uno en uno para elegir de donde sale. */
  private askDon(t: EffectTask, total: number, d: Params, e: Params) {
    const pl = this.s.players[t.me], left = total - (t.don ?? 0)
    const from: DonSource[] = [...(e.DetachDon ? [] : [...(pl.don.rested ? ['rested' as const] : []), ...(pl.don.active ? ['active' as const] : [])]), ...this.field(t.me).filter((u) => this.inst(u).don > 0)]
    const have = from.reduce<number>((n, f) => n + (typeof f === 'number' ? this.inst(f).don : pl.don[f]), 0)
    if (!left || (e.OptionalReturnDon && !have)) { this.endDon(t); return }
    if (!e.OptionalReturnDon && have < left) { this.finish(t, false); return }
    const cancel = !!e.OptionalReturnDon || (!t.don && !d.NoCancel)
    if (!cancel && from.length === 1) { this.takeDon(t, from[0], !!e.DetachDon); return }
    this.s.prompt = { kind: 'don', player: t.me, src: t.src, from, left, cancel }
  }
  private takeDon(t: EffectTask, from: DonSource, detach: boolean) {
    const { don } = this.s.players[t.me]
    if (typeof from === 'number') this.inst(from).don--; else don[from]--
    don[detach ? 'rested' : 'deck']++; t.don = (t.don ?? 0) + 1; t.did = true
  }
  private endDon(t: EffectTask) {
    const n = t.don ?? 0, d = this.stepOf(t).details, detach = this.stepOf(t).effect!.DetachDon
    t.don = 0; t.step = d?.EndAfterStep ? END : t.step + 1
    if (!n || detach) return
    this.log('ReturnDon', t.me, t.src, undefined, n)
    this.fire('MyDonIsReturned', this.field(t.me))
    if (this.inst(t.src).owner === t.me) this.fire('MyDonIsReturnedMyEffects', this.field(t.me))
    this.fire('XMyDonIsReturned', this.field(t.me), { test: (v) => n >= Number(v) })
  }

  /** Ultimo turno que cubre "hasta el final del siguiente turno / End Phase de tu rival". */
  private oppEnd(t: EffectTask) { const { turn, active } = this.s; return active === t.me ? turn + 1 : /opponent.s next turn/i.test(this.card(t.src).text ?? '') ? turn + 2 : turn }

  private applyStep(t: EffectTask, st: Step, uids: number[], remember = true) {
    const { s } = this, e = st.effect ?? {}, me = t.me, foe = other(me), pl = s.players[me], src = this.inst(t.src), prevCount = t.prev.length, by = src.owner, n = (k: string) => Number(e[k])
    if (Object.keys(e).some((k) => !NEUTRAL.includes(k))) t.did = true
    if (e.RestAnyDon) t.n = t.mix ?? 0
    if (t.mix) this.turnDon(s.players[st.target?.[0].EnemyOnly ? foe : me], e.RestAnyDon ? { Rest: true } : e, t.mix, me)
    t.mix = undefined
    if (st.target && remember) { t.prev = uids; t.all = [...t.all, ...uids] }
    t.step = st.details?.EndAfterStep ? END : t.step + 1

    // Costes y la propia carta
    this.payDon(me, this.tapCost(t, e))
    if (e.TrashSelf && t.free !== 'trigger' && !['deck', 'life', 'trash'].includes(src.zone) && (src.zone !== 'hand' || this.card(t.src).type === 'Event')) this.move(t.src, 'trash')
    if (e.RestSelf) this.rest(t.src)
    if (e.TakeTopLife || e.TakeBottomLife) { const u = e.TakeTopLife ? pl.life[0] : pl.life.at(-1); if (u !== undefined && !this.mod(pl.leader, 'NoTakeLife')) { this.log('TakeLife', me, t.src, undefined, 1); this.takeLife(u) } }
    if (e.DeploySelf && (['trash', 'resolving'].includes(src.zone) || (t.free === 'trigger' && src.zone === 'hand')) && !this.banned(t.src)) s.stack.push({ t: 'deploy', uid: t.src, rested: !!e.DeploysRested, by: t.src })
    if (e.ClearPrevTargets) t.all = []
    if (e.SaveHandSize) t.n = pl.hand.length
    if (e.SaveTargetCount) t.n = uids.length
    if (e.SaveTargetName) t.saved = uids[0]

    // Mazo y cartas miradas
    if (e.ShuffleHandIntoDeck) { t.n = pl.hand.length; for (const u of [...pl.hand]) this.move(u, 'deck'); this.shuffle(me) }
    const draws = Number(e.DrawCards ?? 0) + (e.DrawSavedCount || e.ShuffleHandIntoDeck ? t.n ?? 0 : 0) + (e.DrawTo ? Math.max(0, n('DrawTo') - pl.hand.length) : 0)
    if (draws && !(by === me && this.mod(pl.leader, 'NoDraw'))) { this.draw(me, draws); this.log('Draw', me, t.src, undefined, draws); this.fire('CardDrawn', this.field(me)) }
    const mill = Number(e.MillDeck ?? 0) + (e.MillForXPreviousTargets ? prevCount : 0)
    if (mill) { for (const u of pl.deck.slice(0, mill)) this.move(u, 'trash'); this.log('Mill', me, t.src, undefined, mill) }
    if (e.StartTopDeckFromLife) s.look = pl.life.slice(0, 1)
    else if (e.StartTopDeck) s.look = pl.deck.slice(0, n('StartTopDeck'))
    if (e.StartTopDeckOpp) { s.look = s.players[foe].deck.slice(0, 1); this.log('Reveal', me, s.look[0]) }
    if (e.StartTopDeckFromLifeAll) s.look = [...pl.life]
    if (e.StartTopDeckFromOppLifeAll) s.look = [...s.players[foe].life]
    if (e.StartTopDeckFromOppTrash) s.look = [...s.players[foe].trash]
    if (e.StartTopDeckFromDeckAndTrash) s.look = [...pl.deck, ...pl.trash].filter((u) => this.matches(u, st.target![0], t.src, me))
    if (e.RevealOppHand) { s.look = [...s.players[foe].hand]; for (const u of s.look) this.log('Reveal', me, u) }
    if (e.OppRevealRandom) { const hand = [...s.players[foe].hand]; s.look = Array.from({ length: Math.min(n('OppRevealRandom'), hand.length) }, () => hand.splice(Math.floor(this.random() * hand.length), 1)[0]); for (const u of s.look) this.log('Reveal', me, u) }
    for (const [k, zone] of [['StartTopDeckFromTrash', 'trash'], ['StartTopDeckFromDeck', 'deck'], ['StartTopDeckFromHand', 'hand']] as const)
      if (e[k]) s.look = pl[zone].filter((u) => !st.target || this.matches(u, st.target[0], t.src, me))
    if (e.RevealTopDeckToOpponent && !e.StartTopDeckOpp) for (const u of s.look) this.log('Reveal', me, u)
    if (e.PeekSelfLife) s.look = pl.life.slice(0, 1)
    if (e.PeekOppLife) s.look = s.players[foe].life.slice(0, 1)
    if (e.SendTopLifeToBot && pl.life.length) this.place(pl.life[0], null)
    if (e.SendOppTopLifeToBot && s.players[foe].life.length) this.place(s.players[foe].life[0], null)
    if (e.TrashTopDeck) for (const u of [...s.look]) this.move(u, 'trash')
    if (e.CleanUpTopDeck || e.LeaveLifeInPosition || e.HideOppHand) s.look = []
    if (e.ShuffleDeck) this.shuffle(me)
    for (const [k, to] of [['TopDeckToDeckBottom', 'bottom'], ['TopDeckToDeckTop', 'top'], ['TopDeckToLife', 'life'], ['TopDeckToOppLife', 'life'], ['TopDeckToEither', 'either']] as const)
      if (e[k] && s.look.length) { if (s.look.length === 1 && to !== 'either') this.placeRest(to); else s.prompt = { kind: 'order', player: me, to, placed: 0 } }

    // Vida
    if (e.Heal) for (const u of pl.deck.slice(0, n('Heal'))) { this.move(u, 'life'); this.log('Heal', me, t.src, undefined, 1) }
    const lose = (p: PlayerId, list: (number | undefined)[]) => { for (const u of list) if (u !== undefined) { this.log('TrashLife', p, u); this.move(u, 'trash') } }
    if (e.TrashTopLife) lose(me, [pl.life[0]])
    if (e.TrashBottomLife) lose(me, [pl.life.at(-1)])
    if (e.TrashOppLife) lose(foe, s.players[foe].life.slice(0, n('TrashOppLife')))
    if (e.TrashAllLife) lose(me, [...pl.life])
    if (e.TrashLifeTo !== undefined) lose(me, pl.life.slice(0, Math.max(0, pl.life.length - n('TrashLifeTo'))))
    if (e.TakeAllLife && !this.mod(pl.leader, 'NoTakeLife')) for (const u of [...pl.life]) { this.log('TakeLife', me, t.src, undefined, 1); this.takeLife(u) }
    if (e.OppTakeLife) for (const u of s.players[foe].life.slice(0, n('OppTakeLife'))) { this.log('TakeLife', foe, t.src, undefined, 1); this.takeLife(u) }
    if (e.OppLifeToDeckBottom) for (const u of s.players[foe].life.slice(0, n('OppLifeToDeckBottom'))) { this.log('LifeToDeck', foe); this.move(u, 'deck') }
    if (e.DealDamage) s.stack.push({ t: 'damage', p: foe, n: 1, first: true, banish: false })
    if (e.TakeDamage) s.stack.push({ t: 'damage', p: me, n: 1, first: true, banish: false, own: true })
    if (e.HealEndOfTurn) this.addMod(pl.leader, 'HealAtEnd', n('HealEndOfTurn'), s.turn)
    if (e.TrashAllFaceUpLife) lose(me, pl.life.filter((u) => this.inst(u).faceUp))
    const flip = (u: number | undefined, up: boolean) => { if (u !== undefined) { this.inst(u).faceUp = up; this.log('FlipLife', me, u) } }
    if (e.FlipTopLifeUp) flip(pl.life.find((u) => !this.inst(u).faceUp), true)
    if (e.FlipTopLifeDown) flip(pl.life.find((u) => this.inst(u).faceUp), false)
    if (e.FlipBotLifeUp) flip(pl.life.findLast((u) => !this.inst(u).faceUp), true)
    if (e.FlipBotLifeDown) flip(pl.life.findLast((u) => this.inst(u).faceUp), false)

    // DON!!
    for (const [k, kind] of [['GainActiveDon', 'active'], ['GainRestedDon', 'rested']] as const)
      if (e[k]) { const x = Math.min(n(k), pl.don.deck); pl.don.deck -= x; pl.don[kind] += x; if (x) this.log('GainDon', me, t.src, undefined, x) }

    if (e.TurnEndActivateDon) this.addMod(pl.leader, 'DonAtEnd', n('TurnEndActivateDon'), s.turn)
    if (e.CantActivateDonToTurnEnd) this.addMod(pl.leader, 'NoDonActive', 1, s.turn)

    // Jugadores
    if (e.WinTheGame) { this.win(me, 'efecto de carta'); return }
    if (e.ExtraTurn) s.extra = true
    if (e.OppNoBlockerThisTurn) this.addMod(pl.leader, 'NoBlockers', 1, s.turn)
    if (e.FieldCantAttackLeader) this.addMod(pl.leader, 'NoLeaderAttack', 1, s.turn)
    if (e.CantPlayAnyCharactersToField) this.addMod(pl.leader, 'NoPlayFrom', 1, s.turn)
    if (e.CantPlayOriginalCostOrMore) this.addMod(pl.leader, 'NoPlayFrom', n('CantPlayOriginalCostOrMore') + 1, s.turn)
    if (e.CantPlayAnyCardsFromHand) this.addMod(pl.leader, 'NoHand', 1, s.turn)
    if (e.CantDrawFromEffects) this.addMod(pl.leader, 'NoDraw', 1, s.turn)
    if (e.NextPlayDiscount) pl.discounts = [...pl.discounts.filter((x) => x.turn === s.turn), { turn: s.turn, v: n('NextPlayDiscount'), t: printed(st.target![0]) }]
    if (e.QueueUpOppMainPhaseAction) s.delayed.push({ src: t.src, idx: n('QueueUpOppMainPhaseAction'), main: foe })
    if (e.AllCharsEffectImmune) uids = pl.chars
    if (s.battle) for (const k of ['NoBlockerPower', 'NoBlockerCost']) if (e[k] !== undefined) this.addMod(s.battle.attacker, k, n(k) + 1, 'battle')
    if (e.BuffPreAlly) { this.addMod(t.main!, 'power', n('BuffPreAlly'), s.turn); this.log('ActionBuff', me, t.src, t.main, n('BuffPreAlly')) }
    if (e.SendPreAllyToTopLife) { this.move(t.main!, 'life', { bottom: false }); this.log('ToLife', me) }
    if (e.ForceOpponent) t.me = foe
    if (e.OppTrashRandom) for (let i = 0; i < n('OppTrashRandom') && s.players[foe].hand.length; i++) this.discard(s.players[foe].hand[Math.floor(this.random() * s.players[foe].hand.length)], t.src)
    if (e.NoTakeLifeToTurnStart) this.addMod(pl.leader, 'NoTakeLife', 1, s.turn)
    if (e.OppNoOnPlayToTurnEnd) { this.addMod(s.players[foe].leader, 'NoOnPlays', 1, s.turn + 1); this.log('NoOnPlays', foe, t.src) }
    if (e.QueueUpEndOfTurnAction) s.delayed.push({ src: t.src, idx: n('QueueUpEndOfTurnAction') })

    // Objetivos
    const leave: Task[] = []
    const out = (uid: number, how: Leave) => leave.push({ t: 'leave', uid, how, by, src: t.src, tried: [] })
    const power = (u: number, v: number, until: Mod['until'], ev = 'ActionBuff') => { this.addMod(u, 'power', v, until); this.log(ev, me, t.src, u, v) }
    const myStart = s.active === me ? s.turn + 1 : s.turn // hasta el inicio de mi proximo turno
    if (e.SwapBasePower && uids.length === 2) { const [x, y] = uids.map((u) => this.basePower(u)); this.setBase(t, uids[0], y, s.turn); this.setBase(t, uids[1], x, s.turn) }
    for (const u of uids) {
      const i = this.inst(u), onField = i.zone === 'field', ownerTurn = i.owner === s.active
      for (const [k, from] of [['AttachRestedDon', 'rested'], ['AttachActiveDon', 'active']] as const)
        if (e[k] && s.players[i.owner].don[from] > 0) { s.players[i.owner].don[from]--; i.don++; this.log('AttachRestedDon', me, t.src, u, 1); this.fire('DonGiven', this.field(i.owner)) }
      if (e.BuffPowerToMyStart) power(u, n('BuffPowerToMyStart'), myStart)
      if (e.BuffSelf1KPerXTargets) power(u, 1000 * Math.floor(prevCount / n('BuffSelf1KPerXTargets')), s.turn)
      if (e.BuffXPerGivenDon) power(u, n('BuffXPerGivenDon') * i.don, s.turn)
      if (e.BuffXPerTopDeckCost && s.look.length) power(u, n('BuffXPerTopDeckCost') * (this.card(s.look[0]).cost ?? 0), s.turn)
      if (e.BuffXPerSaved) power(u, n('BuffXPerSaved') * (t.n ?? 0), 'battle', 'CombatBuff')
      if (e.SetPowerToZero) power(u, -Math.max(0, this.power(u)), s.turn)
      if (e.SetCostZero) { const v = -this.cost(u); this.addMod(u, 'cost', v, s.turn); this.log('ChangeCost', me, t.src, u, v) }
      if (e.MatchOpponentPowerUntilTurnEnd) this.setBase(t, t.src, this.power(u), s.turn)
      if (e.MatchLeaderToBasePowerUntilTurnEnd) this.setBase(t, u, this.power(s.players[foe].leader), s.turn)
      if (e.MatchLeaderToBasePowerUntilTurnStart) this.setBase(t, u, this.power(s.players[foe].leader), myStart)
      if (e.MatchAttackerPower && s.battle) this.setBase(t, u, this.power(s.battle.attacker), s.turn)
      if (e.SwapBasePowerWithLeader) { const x = this.basePower(u); this.setBase(t, u, this.basePower(pl.leader), 'battle'); this.setBase(t, pl.leader, x, 'battle') }
      if (e.GainStrikeTypes) for (const x of e.GainStrikeTypes) this.addMod(u, `Strike${x}`, 1, s.turn)
      if (e.GainConfusion) this.addMod(u, 'AttackTax', n('GainConfusion'), this.oppEnd(t))
      if (e.FlipLifeDown) flip(u, false)
      if (e.KOIfCostXOrLess && this.cost(u) <= n('KOIfCostXOrLess')) out(u, 'ko')
      if (e.ActivateMainOfCard || e.ActivateTriggerOfCard) {
        const main = !!e.ActivateMainOfCard
        leave.push({ ...this.task(u, this.raw(u).findIndex((a) => a.proc?.[main ? 'ActivateMain' : 'Trigger'])), free: main ? 'main' : 'trigger' })
        if (main) this.eventUsed(u)
      }
      if (e.BuffPower) power(u, n('BuffPower'), s.turn)
      if (e.BuffXPerPrevTargets) power(u, n('BuffXPerPrevTargets') * prevCount, s.turn)
      if (e.BuffCombatPower) power(u, n('BuffCombatPower'), 'battle', 'CombatBuff')
      if (e.BuffCombatXPerPrevTargets) power(u, n('BuffCombatXPerPrevTargets') * prevCount, 'battle', 'CombatBuff')
      if (e.BuffPowerToOppEnd) power(u, n('BuffPowerToOppEnd'), this.oppEnd(t))
      if (e.BuffPowerToOwnersStart) power(u, n('BuffPowerToOwnersStart'), s.active === i.owner ? s.turn + 1 : s.turn)
      if (e.BuffPowerToOwnersEnd) power(u, n('BuffPowerToOwnersEnd'), ownerTurn ? s.turn + 2 : s.turn + 1)
      for (const [k, v, until] of [['SetBasePower', n('SetBasePower'), s.turn], ['SetBasePowerToZero', 0, s.turn], ['SetBasePowerToOppEnd', n('SetBasePowerToOppEnd'), this.oppEnd(t)]] as const)
        if (e[k]) this.setBase(t, u, v, until)
      if (e.ChangeCost || e.ChangeCostToOppEnd) { const v = n(e.ChangeCost ? 'ChangeCost' : 'ChangeCostToOppEnd'); this.addMod(u, 'cost', v, e.ChangeCost ? s.turn : this.oppEnd(t)); this.log('ChangeCost', me, t.src, u, v) }
      const lasting = e.BuffCombatPower ? 'battle' as const : s.turn
      for (const [k, mod, until] of [['GainUnblockable', 'Unblockable', /\[Blocker\] during this battle/.test(this.card(t.src).text ?? '') ? 'battle' : s.turn], ['GainRush', 'Rush', s.turn], ['GainBanish', 'Banish', lasting], ['GainDoubleAttack', 'DoubleAttack', lasting], ['GainImmune', 'Immune', s.turn],
        ['GainBlockerToOppEnd', 'Blocker', this.oppEnd(t)], ['GainBlocker', 'Blocker', s.turn], ['GainRushCharacters', 'RushCharacters', s.turn], ['GainCanAttackActive', 'CanAttackActive', s.turn], ['CantAttackThisTurn', 'CantAttack', s.turn],
        ['GainImmuneBattle', 'ImmuneToBattle', 'battle'], ['GainCombatImmune', 'ImmuneToBattle', s.turn], ['GainCombatImmuneToStart', 'ImmuneToBattle', myStart], ['GainCombatImmuneToOppEnd', 'ImmuneToBattle', this.oppEnd(t)], ['FieldGainsTenacity', 'Tenacity', s.turn],
        ['EffectImmune', /by your opponent.s effects/.test(this.card(t.src).text ?? '') ? 'KoProofOpp' : 'KoProof', this.oppEnd(t)], ['AllCharsEffectImmune', 'KoProofOpp', this.oppEnd(t)], ['SilenceToOwnersEnd', 'Silence', ownerTurn ? s.turn : s.turn + 1],
        ['GainEphemeral', 'AtEndDeck', s.turn], ['AtEndTrash', 'AtEndTrash', s.turn], ['AtEndHand', 'AtEndHand', s.turn], ['AfterBattleToDeck', 'AfterBattleDeck', 'battle'], ['LoseBlocker', 'NoBlocker', s.turn], ['Silence', 'Silence', s.turn], ['Freeze', 'Freeze', 1e6], ['CantAttack', 'CantAttack', this.oppEnd(t)], ['CantRest', 'CantRest', this.oppEnd(t)]] as const)
        if (e[k] && !(mod === 'Immune' && this.card(u).type === 'Leader')) { this.addMod(u, mod, 1, until); this.log(`Grant${mod}`, me, t.src, u) }
      if (e.CantAttackOrigCostOrLess) this.addMod(u, 'CantAttackCost', n('CantAttackOrigCostOrLess'), s.turn)
      if (e.Rest) this.rest(u, by, t.src)
      if (e.Activate) { i.rested = false; this.log('SetOtherActive', me, t.src, u) }
      if (e.BecomeDefenderCharacter && s.battle) { s.battle.target = u; this.log('Redirect', me, u) }
      if (e.RevealCard) this.log('Reveal', me, u)
      if (e.KOCard) out(u, 'ko')
      if (e.TrashCard) { if (onField) out(u, 'trash'); else this.discard(u, t.src) }
      if (e.SendToHand) { if (onField) out(u, 'hand'); else { this.log('DrawFromTopDeck', me, t.src, e.DrawIsHidden ? undefined : u); this.move(u, 'hand') } }
      if (e.SendToDeckBottom) { if (onField) out(u, 'deckBottom'); else this.move(u, 'deck') }
      if (e.SendToDeckTop) { if (onField) out(u, 'deckTop'); else this.move(u, 'deck', { bottom: false }) }
      if (e.SendToTopLife || e.SendToBottomLife) { if (onField) out(u, e.SendToTopLife ? 'lifeTop' : 'lifeBottom'); else { this.move(u, 'life', { bottom: !e.SendToTopLife, faceUp: !!e.ForcedFaceUp }); this.log('ToLife', me, e.ForcedFaceUp ? u : undefined) } }
      if (e.DeployCharacter) leave.push({ t: 'deploy', uid: u, rested: !!e.DeploysRested, by: t.src })
    }
    s.stack.push(...leave.reverse())
  }

  private setBase(t: EffectTask, u: number, v: number, until: Mod['until']) { this.addMod(u, 'base', v, until); this.log('BasePower', t.me, t.src, u, v) }

  // ---------- Movimientos ----------

  /** Gira una carta. "by" es el jugador del efecto que la gira; sin el, es un coste, un ataque o un bloqueo. */
  private rest(uid: number, by?: PlayerId, src?: number) {
    const i = this.inst(uid), foe = by !== undefined && by !== i.owner, from = src === undefined ? undefined : this.card(src).type
    if (i.rested || i.zone !== 'field' || this.has(uid, 'CantRest')) return
    if (foe && (this.has(uid, 'ImmuneToRest') || (from !== 'Event' && from !== 'Stage' && this.has(uid, 'ImmuneToRestFromLeaderOrChar')))) return
    const idx = foe && from === 'Character' ? this.actions(uid).findIndex((a) => a.proc?.PreRestCharacterOnly && this.condition(uid, a) && this.payable(uid, a)) : -1
    if (idx < 0) { this.restNow(uid, by, src); return }
    this.s.stack.push({ t: 'restBy', uid, by: by!, src }, { ...this.task(uid, idx), rep: true })
  }
  private restNow(uid: number, by?: PlayerId, src?: number) {
    const i = this.inst(uid)
    if (i.zone !== 'field') return
    i.rested = true
    if (by !== undefined && by !== i.owner) { this.fire('OnRestByOpponent', [uid]); if (src !== undefined && this.card(src).type === 'Character') this.fire('OnRestByOpponentCharacter', [uid]) }
    if (by !== undefined) this.log('SetOtherRest', by, src, uid)
    this.fire('OnRest', [uid])
    if (by !== undefined && this.card(uid).type === 'Character') this.fire('YouRestedCharacter', this.field(by))
  }

  /** Descarta de la mano por el efecto de "src". */
  private discard(uid: number, src: number) {
    const p = this.inst(uid).owner, fromHand = this.inst(uid).zone === 'hand'
    this.log('TrashCard', p, uid); this.move(uid, 'trash')
    if (!fromHand) return
    this.s.players[p].handTrashed = this.s.turn
    this.fire('HandSentToTrashMyEffect', this.field(p)); if (src === this.s.players[p].leader) this.fire('HandSentToTrashMyLeaderEffect', this.field(p))
    if (this.inst(src).owner === p) this.fire('CardTrashedFromMyCategory', this.field(p), { test: (v) => inCats(this.card(src), v) })
  }

  private payDon(p: PlayerId, n: number) {
    const d = this.s.players[p].don
    if (d.active < n) throw new Error('DON!! insuficiente')
    d.active -= n; d.rested += n
  }

  private move(uid: number, zone: Inst['zone'], o: { bottom?: boolean; faceUp?: boolean } = {}) {
    const i = this.inst(uid), pl = this.s.players[i.owner], lifeGone = i.zone === 'life' && zone !== 'life'
    if (i.zone === 'field') {
      pl.don.rested += i.don
      pl.chars = pl.chars.filter((u) => u !== uid); if (pl.stage === uid) pl.stage = null
    } else if (i.zone !== 'resolving') pl[i.zone] = pl[i.zone].filter((u) => u !== uid)
    this.s.look = this.s.look.filter((u) => u !== uid)
    // Al cambiar de zona es una carta nueva: pierde DON!!, mejoras y usos.
    Object.assign(i, { zone, rested: false, faceUp: !!o.faceUp, don: 0, playedTurn: 0, mods: [], used: {} })
    if (zone === 'field') { if (this.card(uid).type === 'Stage') pl.stage = uid; else pl.chars.push(uid) }
    else if (zone === 'resolving') { /* fuera de las zonas hasta que termine */ }
    else if (o.bottom ?? (zone === 'deck' || zone === 'hand')) pl[zone].push(uid) // a la mano y al mazo, por defecto al final
    else pl[zone].unshift(uid)
    if (!lifeGone) return
    pl.lifeLost = this.s.turn
    this.fire(`LifeSentTo${({ hand: 'Hand', deck: 'Deck', field: 'Field' } as Record<string, string>)[zone] ?? 'Trash'}`, [...this.field(0), ...this.field(1)])
    if (zone === 'hand') this.fire('YourLifeSentToHand', this.field(i.owner))
    this.fire('OppLosesLife', this.field(other(i.owner)))
    if (!pl.life.length) this.fire('LifeBecameZero', this.field(i.owner))
  }

  private draw(p: PlayerId, n: number) { for (const u of this.s.players[p].deck.slice(0, n)) this.move(u, 'hand') }

  private random(): number { // mulberry32
    let t = (this.s.rng = (this.s.rng + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  private shuffle(p: PlayerId) {
    const d = this.s.players[p].deck
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]] }
  }

  private log(e: string, p: PlayerId, src?: number, tgt?: number, a?: number, b?: number) {
    this.s.log.push({ turn: this.s.turn, e, p, src: src === undefined ? undefined : this.inst(src).id, tgt: tgt === undefined ? undefined : this.inst(tgt).id, a, b })
  }
}
