// Base de datos lista para jugar: datos extraidos + efectos escritos a mano desde el texto oficial.
// Se escriben a mano las cartas que venian en el formato antiguo y las que no coincidian con su texto.
import { Compiler } from './text.ts'
import type { Card, CardAction, CardDb, Effect, Step, StepDetails, Target } from './types.ts'

const CREW = 0, NAVY = 12, WARLORDS = 19, FILM = 31, BIGMOM = 65, WHITEBEARD = [54, 60, 38], SUPERNOVAS = 8
const WANO = 30, EAST = 68, BEASTS = 6, DOFFY = 23, DRESSROSA = 46, ARMY = 24, BAROQUE = [20, 57], CP = [75, 77, 84, 134]

// ---------- Piezas ----------
const fx = (effect: Effect, details?: StepDetails): Step => ({ details, effect })
const pick = (n: number, target: Target, effect: Effect, details?: StepDetails): Step => ({ details, target: [{ TargetCount: n, ...target }], effect })
const self = (effect: Effect, details?: StepDetails): Step => ({ details, target: [{ AutoSelf: true }], effect })
const act = (proc: CardAction['proc'], ...steps: Step[]): CardAction => ({ proc, steps })
const passive = (effect: Effect, proc: CardAction['proc'] = {}): CardAction => act({ Passive: true, ...proc }, fx(effect))

const MY: Target = { DeployedCharacter: true, FriendlyOnly: true }, FOE: Target = { DeployedCharacter: true, EnemyOnly: true }
const MINE: Target = { ...MY, Leader: true }, FOES: Target = { ...FOE, Leader: true }
const HAND: Target = { HandCard: true, FriendlyOnly: true }, HAND_CHAR: Target = { ...HAND, OnlyTypes: [1] }
const DON: Target = { DonAreaCard: true, FriendlyOnly: true }
const COST: StepDetails = { Required: true, FullTargetsRequired: [0] }

const event = (don: number): Step => fx({ TrashSelf: true, ...(don ? { DonTap: don } : {}) })
const trig = (...steps: Step[]) => act({ Trigger: true }, fx({ TrashSelf: true }), ...steps)
const trashCost = (n = 1, t: Target = {}) => pick(n, { ...HAND, ...t }, { TrashCard: true }, COST)
const search = (n: number, t: Target, or?: Target): Step[] => [
  fx({ StartTopDeck: n }),
  { target: [{ TargetCount: 1, TopDeckCard: true, ...t }], targetOverrides: or && [{ TopDeckCard: true, ...or }], effect: { SendToHand: true } },
  fx({ TopDeckToDeckBottom: true })]
const choice = (options: [text: string, jump: number][], details: StepDetails = { NoCancel: true }) => fx({ Choices: options.map(([ButtonText, JumpToStep]) => ({ ButtonText, JumpToStep })) }, details)
const ko = (cost: number) => pick(1, { ...FOE, CostOrLess: cost }, { KOCard: true })
const END: StepDetails = { EndAfterStep: true }
/** Mira 1 vida propia o rival y la deja arriba o abajo; "after" ocurre despues. */
const lookLife = (at: number, after: Step): Step[] => {
  const end = (e: Effect): Step => ({ ...after, details: { ...after.details, EndAfterStep: true }, effect: { ...e, ...after.effect } })
  return [
    choice([['PeekMyLife', at + 1], ['PeekOppLife', at + 5]]),
    fx({ PeekSelfLife: true }), choice([['MoveToTop', at + 3], ['MoveToBottom', at + 4]]), end({ LeaveLifeInPosition: true }), end({ SendTopLifeToBot: true }),
    fx({ PeekOppLife: true }), choice([['MoveToTop', at + 7], ['MoveToBottom', at + 8]]), end({ LeaveLifeInPosition: true }), end({ SendOppTopLifeToBot: true }),
  ]
}
const arrange = (n: number) => [fx({ StartTopDeck: n }), fx({ TopDeckToEither: true })]
/** Pone 1 carta de la mano arriba o abajo del mazo. */
const handToDeck = (at: number): Step[] => [choice([['TopDeckToTop', at + 1], ['TopDeckToBottom', at + 3]]), pick(1, HAND, { SendToDeckTop: true }, { ...COST, NoCancel: true }), choice([['Continue', at + 4]]), pick(1, HAND, { SendToDeckBottom: true }, { ...COST, NoCancel: true })]
const MUST: StepDetails = { ...COST, NoCancel: true }
const donCost = (n: number) => pick(0, DON, { DonMinus: n }, COST)
const again = (effect: Effect, details?: StepDetails): Step => ({ details, target: [{ AutoCopyPreviousTargets: true }], effect })
/** "Puedes descartar X cartas de tu mazo", a partir del paso "at". */
const mayMill = (n: number, at = 0) => [choice([['Mill', at + 1], ['NoMill', at + 2]]), fx({ MillDeck: n })]
/** Coste: devolver "n" cartas del descarte al fondo del mazo. */
const fromTrash = (n: number) => [fx({ StartTopDeckFromTrash: true }), pick(n, { TopDeckCard: true, FriendlyOnly: true }, { SendToDeckBottom: true }, COST), fx({ CleanUpTopDeck: true })]
/** Un personaje rival de coste bajo pasa a la vida del rival, arriba o abajo. */
const toFoeLife = (at: number, cost: number) => [choice([['AddTopLife', at + 1], ['AddBottomLife', at + 2]]), pick(1, { ...FOE, CostOrLess: cost }, { SendToTopLife: true, ForcedFaceUp: true }, END), pick(1, { ...FOE, CostOrLess: cost }, { SendToBottomLife: true, ForcedFaceUp: true })]
const iceOni = [pick(1, { ...HAND, OnlyNames: ['Ice Oni'] }, { TrashCard: true }, { ...COST, Count: [{ DeployedCharacter: true, CostOrLess: 4 }, 1] }), pick(1, { DeployedCharacter: true, CostOrLess: 4 }, { SendToDeckBottom: true }, MUST),
  { target: [{ TrashCard: true, OnlyNames: ['Ice Oni'] }], effect: { StartTopDeckFromTrash: true } }, pick(1, { TopDeckCard: true }, { DeployCharacter: true }, { NoCancel: true, TopDeckCountOrMore: 1 }), fx({ CleanUpTopDeck: true })]
const strawHatSearch = search(3, { OnlyCategories: [CREW, 9, 15] })

// ---------- Efectos completos ----------
const FULL: Record<string, CardAction[]> = {
  'OP01-016': [act({ OnPlay: true }, ...search(5, { OnlyCategories: [CREW], NotNames: ['Nami'] }))],
  'OP01-025': [passive({ Rush: true })],
  'OP01-060': [act({ OnAttack: true, DonX: 2 }, fx({ DonTap: 1 }, { Required: true, ConfirmAction: true, AvailableDon: 1 }), fx({ StartTopDeck: 1, RevealTopDeckToOpponent: true }),
    pick(1, { TopDeckCard: true, OnlyTypes: [1], OnlyCategories: [WARLORDS], CostOrLess: 4 }, { DeployCharacter: true, DeploysRested: true }))],
  'OP01-073': [passive({ Blocker: true }), act({ OnPlay: true }, ...arrange(5))],
  'OP02-001': [act({ EndOfTurn: true }, fx({ TakeTopLife: true }))],
  'OP02-008': [passive({ Rush: true }, { DonX: 1, LifeXOrLess: 2, LeaderCategoryRequired: WHITEBEARD })],
  'OP02-018': [passive({ Blocker: true }), act({ OnKO: true }, trashCost(1, { OnlyCategories: WHITEBEARD }), fx({ DeploySelf: true, DeploysRested: true }, { LifeXOrLess: 2 }))],
  'OP02-019': [act({ Passive: true, DonX: 1, YourTurn: true }, { target: [{ ...MY, OnlyCategories: WHITEBEARD }], effect: { FieldPowerBuff: 1000 } })],
  'OP02-023': [act({ ActivateMain: true }, event(1), fx({ NoTakeLifeToTurnStart: true }, { LifeXOrLess: 3 })), trig(pick(1, { Leader: true, FriendlyOnly: true }, { BuffPower: 1000 }))],
  'OP02-034': [act({ OnAttack: true, DonX: 1 }, pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 2 }, { Rest: true }))],
  'OP02-035': [act({ ActivateMain: true, AvailableDon: 1 }, self({ DonTap: 1, SendToHand: true }), pick(1, { ...HAND_CHAR, CostOrLess: 3, CostOrMore: 3 }, { DeployCharacter: true }))],
  'OP02-037': [act({ OnPlay: true }, pick(1, { ...HAND_CHAR, OnlyCategories: [FILM, CREW], CostOrLess: 2 }, { DeployCharacter: true }))],
  'OP02-040': [act({ OnPlay: true }, pick(1, { ...HAND_CHAR, OnlyCategories: [FILM, CREW], CostOrLess: 3 }, { DeployCharacter: true }))],
  'OP02-041': [passive({ Blocker: true }), act({ OnPlay: true }, pick(1, { ...HAND_CHAR, OnlyCategories: [FILM, CREW], CostOrLess: 4 }, { DeployCharacter: true }))],
  'OP02-045': [act({ Counter: true }, event(3), pick(1, MINE, { BuffCombatPower: 6000 }), pick(1, { ...HAND_CHAR, CostOrLess: 3, HasNoEffects: true }, { DeployCharacter: true })),
    trig(pick(1, { ...FOES, ActiveOnly: true, CostOrLess: 5 }, { Rest: true }))],
  'OP02-057': [act({ OnPlay: true }, fx({ StartTopDeck: 2 }), pick(1, { TopDeckCard: true, OnlyCategories: [WARLORDS] }, { SendToHand: true }), fx({ TopDeckToEither: true }))],
  'OP02-093': [act({ ActivateMain: true, OncePerTurn: true, DonX: 1 }, pick(1, FOE, { ChangeCost: -1 }), self({ BuffPower: 1000 }, { CostZeroExists: true }))],
  'OP02-098': [act({ OnPlay: true }, trashCost(), ko(3))],
  'OP02-106': [act({ OnPlay: true }, pick(1, FOE, { ChangeCost: -2 }))],
  'OP02-108': [passive({ Blocker: true })],
  'OP02-113': [act({ OnAttack: true }, pick(1, FOE, { ChangeCost: -2 }), self({ BuffCombatPower: 2000 }, { CostZeroExists: true })), trig(fx({ DeploySelf: true }))],
  'OP02-117': [act({ ActivateMain: true }, event(1), pick(1, FOE, { ChangeCost: -5 })), trig(ko(3))],
  'OP03-003': [act({ OnPlay: true }, ...search(5, { OnlyCategories: WHITEBEARD, NotNames: ['Izo'] }))],
  'OP03-009': [act({ ActivateMain: true, OncePerTurn: true }, pick(1, MINE, { AttachRestedDon: true }))],
  'OP03-010': [passive({ Blocker: true })],
  'OP03-079': [passive({ ImmuneToBattle: true }, { DonX: 1 })],
  'OP03-099': [act({ OnAttack: true, DonX: 1 }, ...lookLife(0, self({ BuffCombatPower: 1000 })))],
  'OP03-107': [passive({ Blocker: true })],
  'OP03-110': [act({ OnAttack: true }, choice([['TakeTopLife', 1], ['TakeBottomLife', 2]], { Required: true, LifeXOrMore: 1 }),
    self({ TakeTopLife: true, BuffCombatPower: 2000 }, END), self({ TakeBottomLife: true, BuffCombatPower: 2000 }, END)), trig(trashCost(), fx({ DeploySelf: true }))],
  'OP03-112': [act({ OnPlay: true }, ...search(4, { OnlyCategories: [BIGMOM], NotNames: ['Charlotte Pudding'] }, { OnlyNames: ['Sanji'] }))],
  'OP03-115': [act({ OnPlay: true }, trashCost(1, { HasTrigger: true }), ko(1))],
  'OP03-118': [act({ Counter: true }, event(2), pick(1, MINE, { BuffCombatPower: 5000 })), trig(trashCost(2), choice([['Gain1Life', 3], ['Gain0Life', 4]]), fx({ Heal: 1 }))],
  'OP03-121': [act({ ActivateMain: true }, event(2), fx({ TrashTopLife: true }, { Required: true, ConfirmAction: true, LifeXOrMore: 1 }), ko(5)), trig(ko(5))],
  'OP04-016': [act({ Counter: true }, event(0), trashCost(), pick(1, MINE, { BuffCombatPower: 3000 })), trig(pick(1, FOES, { BuffPower: -3000 }))],
  'OP05-060': [act({ ActivateMain: true, OncePerTurn: true }, fx({ TakeTopLife: true }, { Required: true, LifeXOrMore: 1 }), fx({ GainActiveDon: 1 }, { DonXOrMore: 3, OrDonIsZero: true }))],
  'OP05-061': [act({ OnAttack: true, DonX: 1, DonXOrMore: 8 }, pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 4 }, { Rest: true }))],
  'OP05-063': [act({ OnPlay: true, DonXOrMore: 8 }, ko(3))],
  'OP05-066': [passive({ Blocker: true }), passive({ PassivePowerChange: 1000 }, { OpponentTurn: true, DonXOrMore: 10 })],
  'OP05-067': [act({ OnAttack: true, LifeXOrLess: 3 }, fx({ GainActiveDon: 1 }))],
  'OP05-068': [act({ OnPlay: true, DonXOrMore: 8 }, pick(1, { ...MY, RestedOnly: true, OnlyColors: [3], OnlyCategories: [CREW], PowerXOrLess: 6000 }, { Activate: true }))],
  'OP05-070': [passive({ Rush: true }, { DonX: 1, DonXOrMore: 8 })],
  'OP05-072': [act({ OnPlay: true, DonXOrMore: 8 }, pick(2, FOE, { BuffPower: -2000 }))],
  'OP05-076': [act({ ActivateMain: true }, event(1), ...strawHatSearch), trig(...strawHatSearch)],

  // Formato nuevo, pero el simulador ofrecia menos que el texto: cada carta puede ir arriba o abajo.
  'ST03-010': [act({ OnPlay: true }, ...arrange(3)), trig(fx({ DeploySelf: true }))],
  'ST12-014': [passive({ Blocker: true }), act({ OnPlay: true }, ...arrange(3))],
  'ST17-004': [passive({ Blocker: true }), act({ OnPlay: true }, ...arrange(3), pick(1, { ...MINE, OnlyCategories: [WARLORDS] }, { AttachRestedDon: true }))],
  'ST38-005': [passive({ Blocker: true }), ...['OnPlay', 'OnKO'].map((k) => act({ [k]: true }, ...arrange(3), fx({ DrawCards: 1 }), pick(1, HAND, { TrashCard: true }, { ...COST, NoCancel: true })))],

  // Efectos que el simulador resolvia con una orden especial de la carta.
  'OP11-062': [act({ OncePerTurn: true, OnAttack: true, OnOpponentAttack: true }, pick(0, DON, { DonMinus: 1 }, COST), fx({ StartTopDeckOpp: 1 }), choice([['ConfirmRevealedCard', 3]]),
    self({ CleanUpTopDeck: true, BuffCombatPower: 1000 }))],
  'P-058': [act({ ActivateMain: true }, event(2), fx({ QueueUpEndOfTurnAction: 2 }, { Required: true, LeaderNameRequired: ['Uta'] })),
    trig({ target: [{ ...MY, AutoAllMatchingTargets: true, OnlyCategories: [FILM] }], effect: { Activate: true } }),
    act({ QueuedEndOfTurn: true }, { target: [{ ...MY, AutoAllMatchingTargets: true, OnlyCategories: [FILM] }], effect: { Activate: true } })],
  'ST24-005': [act({ OnPlay: true, LeaderCategoryRequired: [SUPERNOVAS] }, pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 5 }, { Rest: true }), fx({ QueueUpEndOfTurnAction: 1 })),
    act({ QueuedEndOfTurn: true }, pick(1, { ...DON, RestedOnly: true }, { Activate: true }))],
  'ST25-001': [passive({ PassiveCostChange: 1 }, { AllyBaseCostOrMore: 5, AllyCostCount: 2 }),
    act({ OnPlay: true, LeaderNameRequired: ['Buggy'] }, fx({ DrawCards: 3 }), pick(2, HAND, { TrashCard: true }, { ...COST, NoCancel: true }))],
  'ST32-001': [act({ OnPlay: true }, choice([['RestLeader', 1], ['Rest1Don', 3]], { Required: true }),
    pick(1, { Leader: true, FriendlyOnly: true, ActiveOnly: true, OnlyStrikeTypes: [1] }, { Rest: true }, { ...COST }), choice([['Continue', 4]]),
    fx({ DonTap: 1 }, { Required: true, AvailableDon: 1 }), fx({ DrawCards: 2 }), pick(1, HAND, { TrashCard: true }, { ...COST, NoCancel: true }))],
  'ST26-002': [passive({ Blocker: true }), act({ OnPlay: true }, pick(0, DON, { DonMinus: 2 }, COST), choice([['Rest1OppDon', 2], ['RestCharacter', 3]], {}),
    pick(1, { DonAreaCard: true, EnemyOnly: true, ActiveOnly: true }, { Rest: true }, END), pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 1 }, { Rest: true }))],

  // ---------- Formato antiguo que el traductor de textos no entiende ----------
  'OP01-002': [act({ ActivateMain: true, OncePerTurn: true, AvailableDon: 2 }, fx({ DonTap: 2 }), fx({}, { Required: true, CharactersOrMore: 5 }), pick(1, MY, { SendToHand: true }, MUST),
    pick(1, { ...HAND_CHAR, CostOrLess: 5, DifferentColorFromPrevTarget: true }, { DeployCharacter: true }, { NoCancel: true, HasPreviousTargets: true }))],
  'OP01-004': [act({ OppActivatesEvent: true, DonX: 1, YourTurn: true, OncePerTurn: true }, fx({ DrawCards: 1 }))],
  'OP01-029': [act({ Counter: true }, event(1), pick(1, MINE, { BuffCombatPower: 2000 }), again({ BuffCombatPower: 2000 }, { LifeXOrLess: 2 })), trig(pick(1, MINE, { BuffPower: 1000 }))],
  // Elegir en una mano que no se ve es elegir al azar.
  'OP01-038': [act({ OnAttack: true, DonX: 1 }, pick(1, { ...FOE, RestedOnly: true, CostOrLess: 2 }, { KOCard: true })), act({ OnKO: true }, fx({ ForceOpponent: true }), fx({ OppTrashRandom: 1 }))],
  'OP01-051': [passive({ OpponentCanOnlyAttackMyName: true }, { DonX: 1, OpponentTurn: true, Rested: true }), act({ ActivateMain: true, OncePerTurn: true, Active: true }, fx({ RestSelf: true }), pick(1, { ...HAND_CHAR, CostOrLess: 3 }, { DeployCharacter: true }))],
  'OP01-061': [act({ OpponentCharacterKOd: true, DonX: 1, YourTurn: true, OncePerTurn: true }, fx({ GainActiveDon: 1 }))],
  'OP01-063': [act({ ActivateMain: true, DonX: 1, Active: true }, fx({ RestSelf: true }), fx({ OppRevealRandom: 1 }), choice([['ConfirmRevealedCard', 3]]), choice([['OppLifeToBottom', 4], ['Nothing', 5]], { NoCancel: true, Look: { OnlyTypes: [2] } }),
    fx({ OppLifeToDeckBottom: 1 }, { Look: { OnlyTypes: [2] } }), fx({ HideOppHand: true }))],
  'OP01-067': [passive({ Banish: true }), act({ Passive: true, DonX: 1 }, { target: [{ ...HAND, OnlyTypes: [2], OnlyColors: [2] }], effect: { AllyHandPlayCostReduce: 1 } })],
  'OP01-072': [passive({ Passive1KPerHandCard: 1 }, { DonX: 1, YourTurn: true })],
  'OP01-083': [passive({ Passive1KPerXEventTrash: 2 }, { DonX: 1, YourTurn: true, LeaderCategoryRequired: BAROQUE })],
  'OP01-085': [act({ OnPlay: true, LeaderCategoryRequired: BAROQUE }, pick(1, { ...FOE, CostOrLess: 4 }, { CantAttack: true }))],
  'OP01-099': [act({ Passive: true }, { target: [{ ...MY, OnlyCategories: [47], NotNames: ['Kurozumi Semimaru'] }], effect: { FieldImmuneToBattle: true } })],
  'OP01-105': [act({ OnPlay: true, OppHandXOrMore: 1 }, fx({ OppRevealRandom: 2 }), choice([['ConfirmRevealedCard', 2]]), fx({ HideOppHand: true }))],
  'OP01-112': [act({ ActivateMain: true, OncePerTurn: true }, donCost(1), self({ GainCanAttackActive: true }))],
  'OP02-002': [act({ DonGiven: true, YourTurn: true }, pick(1, { ...FOE, CostOrLess: 7 }, { ChangeCost: -1 }))],
  'OP02-004': [act({ OnPlay: true }, pick(1, { Leader: true, FriendlyOnly: true }, { BuffPowerToMyStart: 2000 }), fx({ NoTakeLifeToTurnStart: true })), act({ OnAttack: true, DonX: 2 }, pick(1, { ...FOE, PowerXOrLess: 3000 }, { KOCard: true }))],
  'OP02-025': [act({ ActivateMain: true, OncePerTurn: true, CharactersOrLess: 1 }, { target: [{ ...HAND_CHAR, AutoAllMatchingTargets: true, OnlyCategories: [WANO], CostOrMore: 3 }], effect: { NextPlayDiscount: 1 } })],
  'OP02-026': [act({ YouDeployedVanillaFromHand: true, OncePerTurn: true, CharactersOrLess: 3 }, pick(2, { ...DON, RestedOnly: true }, { Activate: true }))],
  'OP02-027': [passive({ ImmuneToRemoval: true }, { AllDonRested: true })],
  'OP02-050': [passive({ PassivePowerChange: 2000 }, { HandXOrLess: 1 }), passive({ Blocker: true })],
  'OP02-051': [act({ OnPlay: true }, fx({ DrawTo: 3 }), pick(1, { ...HAND_CHAR, OnlyColors: [2], OnlyCategories: [55], CostOrLess: 6 }, { DeployCharacter: true }))],
  'OP02-064': [act({ OnAttack: true, DonX: 1 }, trashCost(), pick(1, { DeployedCharacter: true, CostOrLess: 2 }, { SendToDeckBottom: true }), self({ AfterBattleToDeck: true }))],
  'OP02-071': [act({ MyDonIsReturned: true, YourTurn: true, OncePerTurn: true }, self({ BuffPower: 1000 }))],
  'OP02-094': [act({ BattleKO: true, DonX: 1, OncePerTurn: true }, self({ Activate: true }))],
  'OP02-110': [passive({ Blocker: true }), act({ OnBlock: true }, pick(1, { ...FOE, CostOrLess: 6 }, { CantAttackThisTurn: true }))],
  'OP02-114': [passive({ PassivePowerChange: 1000 }, { OpponentTurn: true }), passive({ ImmuneToNoncombat: true }, { OpponentTurn: true }), passive({ Blocker: true })],
  'OP02-118': [act({ Counter: true }, event(1), trashCost(), pick(1, MY, { GainImmuneBattle: true })), trig(pick(1, { StageCard: true, EnemyOnly: true, CostOrLess: 3 }, { KOCard: true }))],
  'OP02-120': [act({ OnPlay: true }, donCost(2), { target: [{ ...MINE, AutoAllMatchingTargets: true }], effect: { BuffPowerToMyStart: 1000 } })],
  'OP03-004': [passive({ CantAttackLeader: true }, { FirstTurnOnly: true }), passive({ Rush: true }, { DonX: 1 })],
  'OP03-005': [act({ ActivateMain: true, OncePerTurn: true }, self({ BuffPower: 2000, AtEndTrash: true }))],
  'OP03-013': [act({ OnPlay: true, YourTurn: true }, pick(1, { ...FOE, PowerXOrLess: 3000 }, { KOCard: true })), act({ OnKO: true }, trashCost(1, { OnlyTypes: [2] }), fx({ DeploySelf: true, DeploysRested: true }))],
  'OP03-015': [passive({ Blocker: true }), act({ OnKO: true, OpponentTurn: true }, pick(1, FOES, { BuffPower: -2000 }))],
  'OP03-027': [act({ OnPlay: true, LeaderCategoryRequired: [EAST] }, pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 2 }, { Rest: true }), pick(1, { ...HAND, OnlyNames: ['Buchi'] }, { DeployCharacter: true }, { NoCancel: true, NameNotInYourDeploy: ['Buchi'] }))],
  'OP03-028': [act({ OnPlay: true }, choice([['ActivateOne', 1], ['RestBoth', 2]]), pick(1, { ...MINE, RestedOnly: true, OnlyCategories: [EAST], CostOrLess: 6 }, { Activate: true }, END), fx({ RestSelf: true }), pick(1, { ...FOE, ActiveOnly: true }, { Rest: true }))],
  'OP03-040': [passive({ WinsByDeckout: true }), act({ IHitLeader: true, DonX: 1 }, ...mayMill(1))],
  'OP03-041': [passive({ Rush: true }), act({ IHitLeader: true, DonX: 1 }, ...mayMill(7))],
  'OP03-047': [act({ IHitLeader: true, DonX: 1 }, ...mayMill(7)), act({ OnPlay: true }, pick(1, { DeployedCharacter: true, CostOrLess: 3 }, { SendToHand: true }), ...mayMill(2, 1))],
  'OP03-051': [act({ IHitLeader: true, DonX: 1 }, ...mayMill(7)), act({ OnKO: true }, ...mayMill(3))],
  'OP03-076': [act({ OpponentCharacterKOd: true, YourTurn: true, OncePerTurn: true }, trashCost(2), self({ Activate: true }))],
  'OP03-078': [passive({ OpponentFieldCostChange: -3 }, { DonX: 1, YourTurn: true }), act({ OnPlay: true, OppHandXOrMore: 6 }, fx({ OppTrashRandom: 2 }))],
  'OP03-083': [act({ OnPlay: true }, fx({ StartTopDeck: 5 }), pick(2, { TopDeckCard: true }, { TrashCard: true }), fx({ TopDeckToDeckBottom: true }))],
  'OP03-088': [passive({ ImmuneToNoncombat: true }), passive({ Blocker: true })],
  'OP03-091': [act({ OnPlay: true }, pick(1, { ...FOE, HasNoEffects: true }, { SetCostZero: true }))],
  'OP03-096': [act({ ActivateMain: true }, event(2), { details: { NoCancel: true }, target: [{ TargetCount: 1, ...FOE, CostZero: true }], targetOverrides: [{ StageCard: true, EnemyOnly: true, CostOrLess: 3 }], effect: { KOCard: true } }), trig(fx({ DrawCards: 2 }))],
  'OP03-104': [passive({ Blocker: true }), act({ OnPlay: true }, ...lookLife(0, fx({})))],
  'OP04-009': [act({ OnAttack: true }, pick(1, { Leader: true, FriendlyOnly: true, ActiveOnly: true }, { BuffPower: -5000 }, COST), self({ AtEndHand: true }))],
  'OP04-011': [act({ OnAttack: true }, fx({ StartTopDeck: 1, RevealTopDeckToOpponent: true }), choice([['ConfirmRevealedCard', 2]]), self({ BuffPower: 3000 }, { Look: { OnlyTypes: [1], OriginalPowerXOrMore: 6000 } }), fx({ TopDeckToDeckBottom: true }))],
  'OP04-024': [act({ OppDeployed: true, OpponentTurn: true, OncePerTurn: true, LeaderCategoryRequired: [DOFFY] }, pick(1, { ...FOE, ActiveOnly: true }, { Rest: true }), fx({ RestSelf: true })), act({ OnPlay: true }, pick(1, { ...FOE, ActiveOnly: true, CostOrLess: 4 }, { Rest: true }))],
  'OP04-031': [act({ OnPlay: true }, pick(3, { ...FOES, RestedOnly: true }, { Freeze: true }))],
  'OP04-040': [act({ OnAttack: true, DonX: 1, LifePlusHandXOrLess: 4 }, choice([['Draw1Card', 1], ['Gain1Life', 2]], { NoCancel: true, AllyCostOrMore: 8 }), fx({ DrawCards: 1 }, END), fx({ Heal: 1 }))],
  'OP04-043': [act({ OnAttack: true, DonX: 1 }, choice([['SendToHand', 1], ['CardToBottom', 2]]), pick(1, { DeployedCharacter: true, CostOrLess: 2 }, { SendToHand: true }, END), pick(1, { DeployedCharacter: true, CostOrLess: 2 }, { SendToDeckBottom: true }))],
  'OP04-046': [act({ OnPlay: true, LeaderCategoryRequired: [BEASTS] }, fx({ StartTopDeck: 7 }), pick(2, { TopDeckCard: true, OnlyNames: ['Plague Rounds', 'Ice Oni'] }, { SendToHand: true }), fx({ TopDeckToDeckBottom: true }))],
  'OP04-047': [act({ AfterFailedKO: true, YourTurn: true }, { target: [{ ...FOE, AutoMainTarget: true, CostOrLess: 5 }], effect: { SendToDeckBottom: true } })],
  'OP04-048': [act({ OnPlay: true }, fx({ ShuffleHandIntoDeck: true }))],
  'OP04-053': [act({ YouActivateEvent: true, DonX: 1, OncePerTurn: true }, fx({ DrawCards: 1 }), pick(1, HAND, { SendToDeckBottom: true }, MUST))],
  'OP04-055': [act({ ActivateMain: true }, event(2), ...iceOni), trig(...iceOni)],
  'OP04-065': [act({ OnPlay: true, LeaderCategoryRequired: BAROQUE }, pick(1, { ...FOE, CostOrLess: 5 }, { CantAttack: true })), trig(donCost(1), fx({ DeploySelf: true }))],
  'OP04-069': [act({ OnOpponentAttack: true }, donCost(1), self({ MatchAttackerPower: true })), trig(donCost(1), fx({ DeploySelf: true }))],
  'OP04-073': [act({ ActivateMain: true }, pick(1, { ...MY, NotSelf: true, OnlyCategories: BAROQUE }, { TrashCard: true }, COST), fx({ TrashSelf: true }), fx({ GainActiveDon: 1 })), trig(fx({ DeploySelf: true }))],
  'OP04-080': [act({ OnPlay: true }, pick(1, { ...MY, OnlyCategories: [DRESSROSA] }, { GainCanAttackActive: true }))],
  'OP04-082': [act({ PreKO: true }, { details: COST, target: [{ TargetCount: 1, Leader: true, FriendlyOnly: true, ActiveOnly: true }], targetOverrides: [{ StageCard: true, FriendlyOnly: true, ActiveOnly: true, OnlyNames: ['Corrida Coliseum'] }], effect: { Rest: true } }),
    act({ OnPlay: true, LeaderNameRequired: ['Rebecca'] }, ko(1), fx({ MillDeck: 1 }))],
  // shortcut: protege a los personajes que hay al jugarla; ampliar si alguna regla oficial dice que tambien a los que entren despues.
  'OP04-083': [passive({ Blocker: true }), act({ OnPlay: true }, { target: [{ ...MY, AutoAllMatchingTargets: true }], effect: { EffectImmune: true } }, fx({ DrawCards: 2 }), pick(2, HAND, { TrashCard: true }, MUST))],
  'OP04-084': [act({ OnPlay: true }, fx({ StartTopDeck: 3 }), pick(1, { TopDeckCard: true, OnlyTypes: [1], OnlyCategories: CP, NotNames: ['Stussy'], CostOrLess: 2 }, { DeployCharacter: true }), fx({ TrashTopDeck: true }))],
  'OP04-086': [act({ BattleKO: true, DonX: 1 }, fx({ DrawCards: 2 }), pick(2, HAND, { TrashCard: true }, MUST))],
  'OP04-090': [passive({ CanAttackActive: true }), act({ ActivateMain: true, OncePerTurn: true }, ...fromTrash(7), self({ Activate: true, Freeze: true }))],
  'OP04-094': [act({ ActivateMain: true }, event(4), pick(1, { ...FOE, CostOrLess: 4 }, { KOCard: true }, { NoCancel: true, TrashXOrLess: 14 }), pick(1, { ...FOE, CostOrLess: 6 }, { KOCard: true }, { NoCancel: true, TrashXOrMore: 15 })),
    trig(pick(1, { Leader: true, FriendlyOnly: true, ActiveOnly: true }, { Rest: true }, COST), ko(5))],
  'OP04-096': [act({ Passive: true, LeaderCategoryRequired: [DRESSROSA] }, { target: [{ ...MY, OnlyCategories: [DRESSROSA] }], effect: { FieldRushCharacters: true } })],
  'OP04-100': [trig(pick(1, FOES, { CantAttackThisTurn: true }))],
  'OP04-117': [act({ ActivateMain: true }, event(1), ...toFoeLife(1, 3)), trig(choice([['TakeTopLife', 2], ['TakeBottomLife', 4]], { Required: true, LifeXOrMore: 1 }), fx({ TakeTopLife: true }), choice([['Continue', 5]]), fx({ TakeBottomLife: true }), pick(1, HAND, { SendToTopLife: true }))],
  'OP04-119': [act({ Passive: true, OpponentTurn: true, Rested: true }, { target: [{ ...MY, ActiveOnly: true, OriginalCostOrLess: 5, OriginalCostOrMore: 5 }], effect: { FieldImmuneToNoncombat: true } }),
    act({ OnPlay: true, Active: true }, fx({ RestSelf: true }, { Required: true, ConfirmAction: true }), pick(1, { ...HAND_CHAR, OnlyColors: [1], CostOrLess: 5, CostOrMore: 5 }, { DeployCharacter: true }))],
  'OP05-002': [act({ ActivateMain: true, OncePerTurn: true }, trashCost(1, { OnlyCategories: [ARMY] }), { details: { NoCancel: true }, target: [{ TargetCount: 3, ...MY, OnlyCategories: [ARMY] }], targetOverrides: [{ ...MY, HasTrigger: true }], effect: { BuffPower: 3000 } })],
  'OP05-007': [act({ OnPlay: true }, pick(2, { ...FOE, CombinedPowerXOrLess: 4000 }, { KOCard: true }))],
  'OP05-032': [act({ EndOfTurn: true }, fx({ DonTap: 1 }, { Required: true, ConfirmAction: true, AvailableDon: 1 }), self({ Activate: true })), act({ PreKO: true, OncePerTurn: true }, pick(1, { ...MY, ActiveOnly: true, CostOrMore: 3, NotNames: ['Pica'] }, { Rest: true }, COST))],
  'OP05-042': [act({ OnPlay: true }, pick(1, { ...FOE, CostOrLess: 7 }, { CantAttack: true }))],
  'OP05-043': [act({ OnPlay: true, LeaderColorCountOrMore: 2 }, fx({ StartTopDeck: 3 }), pick(1, { TopDeckCard: true }, { SendToHand: true, DrawIsHidden: true }), fx({ TopDeckToEither: true }))],
  'OP05-079': [act({ OnPlay: true }, fx({ ForceOpponent: true }), fx({ StartTopDeckFromTrash: true }), pick(3, { TopDeckCard: true }, { SendToDeckBottom: true }, MUST), fx({ CleanUpTopDeck: true }))],
  'OP05-080': [act({ OnAttack: true, OncePerTurn: true }, ...fromTrash(20), fx({ ShuffleDeck: true }), self({ GainDoubleAttack: true, BuffCombatPower: 10000 }))],
  'OP05-094': [act({ ActivateMain: true }, event(1), pick(1, FOE, { ChangeCost: -3 }), pick(1, { ...FOE, CostZero: true }, { Freeze: true })), trig(fx({ DrawCards: 2 }), pick(1, HAND, { TrashCard: true }, MUST))],
  'OP05-096': [act({ ActivateMain: true }, event(3), choice([['KOCard', 2], ['SendToHand', 4], ['AddTopLife', 6], ['AddBottomLife', 8]]), ko(1), choice([['Continue', 9]]), pick(1, { ...FOE, CostOrLess: 1 }, { SendToHand: true }), choice([['Continue', 9]]),
    pick(1, { ...FOE, CostOrLess: 1 }, { SendToTopLife: true, ForcedFaceUp: true }), choice([['Continue', 9]]), pick(1, { ...FOE, CostOrLess: 1 }, { SendToBottomLife: true, ForcedFaceUp: true }), fx({ DrawCards: 1 }, { CategoryInPlayRequired: [86] })),
    trig(choice([['KOCard', 2], ['SendToHand', 3]]), pick(1, { ...FOE, CostOrLess: 6 }, { KOCard: true }, END), pick(1, { ...FOE, CostOrLess: 6 }, { SendToHand: true }))],
  'OP05-098': [act({ LifeBecameZero: true, OpponentTurn: true, OncePerTurn: true }, fx({ Heal: 1 }), pick(1, HAND, { TrashCard: true }, MUST))],
  'OP05-111': [act({ OnPlay: true }, pick(1, { ...HAND, OnlyNames: ['Kotori'] }, { DeployCharacter: true }, COST), ...toFoeLife(1, 3))],
  // shortcut: los personajes van al fondo en el orden del campo; preguntar el orden si alguna vez importa.
  'OP05-119': [act({ OnPlay: true }, donCost(10), { target: [{ ...MY, NotSelf: true, AutoAllMatchingTargets: true }], effect: { SendToDeckBottom: true } }, fx({ ExtraTurn: true })), act({ ActivateMain: true, OncePerTurn: true, AvailableDon: 1 }, fx({ DonTap: 1 }), fx({ GainActiveDon: 1 }))],

  // ---------- Formato nuevo, pero mas claro desde el texto ----------
  'EB02-009': [act({ ActivateMain: true, Active: true }, fx({ RestSelf: true }), pick(1, DON, { DetachDon: true }, COST), pick(1, { ...MY, OnlyCategories: [CREW] }, { AttachRestedDon: true }, MUST))],
  'OP07-001': [act({ ActivateMain: true, OncePerTurn: true, CharactersOrMore: 1 }, pick(1, DON, { DetachDon: true }, COST), pick(1, MY, { AttachRestedDon: true }, MUST), choice([['MoveAnotherDon', 3], ['Nothing', 99]]), pick(1, DON, { DetachDon: true }, MUST), again({ AttachRestedDon: true }))],
  'EB03-021': [act({ OnPlay: true }, trashCost(), pick(1, { ...FOE, OriginalPowerXOrLess: 4000 }, { SendToDeckBottom: true }), pick(1, { DeployedCharacter: true, OriginalCostOrLess: 3, NoUsingPreviousTargets: true }, { SendToDeckBottom: true }))],
  'OP06-043': [passive({ Blocker: true }), act({ ActivateMain: true, OncePerTurn: true }, pick(1, HAND, { TrashCard: true }, { ...COST, Count: [{ DeployedCharacter: true, CostOrLess: 2 }, 1] }), pick(1, { DeployedCharacter: true, CostOrLess: 2 }, { SendToDeckBottom: true }, MUST), self({ BuffPower: 3000 }))],
  'OP07-091': [act({ OnAttack: true }, pick(1, { ...FOE, CostOrLess: 2 }, { TrashCard: true }), { target: [{ TrashCard: true, OnlyTypes: [1], CostOrMore: 4 }], effect: { StartTopDeckFromTrash: true } }, pick(99, { TopDeckCard: true }, { SendToDeckBottom: true }), self({ CleanUpTopDeck: true, BuffSelf1KPerXTargets: 3 }))],
  'OP10-098': [act({ ActivateMain: true, OppXMoreOrMoreCharacters: 2 }, event(6), pick(1, { ...FOE, OriginalCostOrLess: 6 }, { KOCard: true }), pick(1, { ...FOE, OriginalCostOrLess: 4, NoUsingPreviousTargets: true }, { KOCard: true })),
    trig(pick(1, { Leader: true, EnemyOnly: true }, { Silence: true }), pick(1, FOE, { Silence: true }))],
  'OP11-020': [act({ Counter: true }, event(2), pick(1, MINE, { BuffCombatPower: 2000 }), pick(1, MINE, { BuffPower: 1000 }, { NoCancel: true, OppCharPowerXOrMore: 6000 })), trig(pick(1, MINE, { BuffPower: 1000 }))],
  'OP13-077': [act({ ActivateMain: true }, event(1), fx({ DonTap: 3 }, { Required: true, ConfirmAction: true, AvailableDon: 3 }), fx({}, { Required: true, SelfAttachedDon: 1 }), pick(1, { ...FOE, OriginalPowerXOrLess: 4000 }, { KOCard: true }),
    pick(1, { ...FOE, OriginalPowerXOrLess: 3000, NoUsingPreviousTargets: true }, { KOCard: true })), act({ Counter: true }, event(1), pick(1, { Leader: true, FriendlyOnly: true }, { BuffCombatPower: 3000 }))],
  'EB06-005': [act({ OnPlay: true, LeaderNameRequired: ['Portgas.D.Ace'] }, pick(1, { ...HAND_CHAR, OnlyCategories: WHITEBEARD, NameOverrides: ['Monkey.D.Luffy'], PowerXOrLess: 6000 }, { DeployCharacter: true }, { NoCancel: true }), fx({ CantPlayAnyCharactersToField: true }))],
  // shortcut: carta de broma de OPTCGSim. Se sabe que roba 1; el resto de su efecto ("ZoroDon") no consta en ninguna fuente y no se aplica.
  'P-998': [act({ ActivateMain: true }, event(0), fx({ DrawCards: 1 }))],
  'OP15-058': [act({ ActivateMain: true, OncePerTurn: true, TurnXOrLater: 2 }, fx({ GainActiveDon: 1 }), fx({ GainRestedDon: 4 }), pick(1, MY, { AttachRestedDon: true }), ...[1, 2, 3].map(() => pick(1, { ...MY, RequirePreviousTargets: true }, { AttachRestedDon: true }, { NoCancel: true, HasPreviousTargets: true })))],
  'P-071': [act({ OnKO: true }, self({ SendToHand: true }, { ConfirmAction: true }))],
  // Sin efecto impreso (leido en la imagen de la carta). P-999 se trata aparte en el motor.
  ...Object.fromEntries(['P-064', 'P-080', 'P-087', 'P-123', 'P-124', 'P-125', 'P-127', 'P-131', 'P-161', 'P-999'].map((id) => [id, []])),
}

// ---------- Retoques sobre los datos ----------
const at = (a: CardAction[], i: number, j: number) => a[i].steps![j]
const PATCH: Record<string, (a: CardAction[]) => void> = {
  // El texto dice "de tu rival"; el dato no lo limitaba.
  'ST34-005': (a) => { at(a, 0, 1).target![0].EnemyOnly = true },
  'ST07-009': (a) => { at(a, 0, 2).target![0].EnemyOnly = true; at(a, 0, 4).target![0].EnemyOnly = true },
  // Faltaba "si tu rival tiene 2 o mas personajes de coste base 4 o mas".
  'ST38-013': (a) => { a[0].proc!.OppBaseCostOrMoreX2 = 4 },
  // "Coste 1", no "coste 1 o menos".
  'ST31-002': (a) => { at(a, 1, 1).target![0].CostOrMore = 1 },
  // El texto no dice una vez por turno.
  'ST06-006': (a) => { delete a[0].proc!.OncePerTurn },
  // "Then, add this card to your hand".
  'ST20-003': (a) => { a[0].steps = [...lookLife(0, self({ SendToHand: true }))] },
  // Se puede girar cualquier vida boca arriba, no solo la primera.
  'ST13-009': (a) => { delete a[0].proc!.FaceupLife; a[0].proc!.AnyFaceupLife = true },
  // Cada carta puede ir arriba o abajo.
  'ST12-013': (a) => { a[0].steps = arrange(3) },
  'P-109': (a) => { a[1].steps = [...arrange(3), pick(1, MINE, { AttachRestedDon: true })] },
  'OP07-053': (a) => { a[1].steps = [fx({ DrawCards: 2 }), ...handToDeck(1), ...handToDeck(5)] },
  'OP11-054': (a) => { a[1].steps = [fx({ DrawCards: 3 }), ...handToDeck(1), ...handToDeck(5)] },
  'P-103': (a) => { a[0].steps = [fx({ DrawCards: 2 }), ...handToDeck(1), ...handToDeck(5), pick(1, { Leader: true, FriendlyOnly: true }, { AttachRestedDon: true })] },
  // Se puede mirar tambien la vida propia.
  'EB02-053': (a) => { delete a[0].proc!.OppLifeXOrMore; a[0].steps = lookLife(0, fx({})) },
  // Costes que se podian saltar eligiendo cero cartas.
  'OP07-004': (a) => { at(a, 0, 0).details = COST },
  'OP07-006': (a) => { at(a, 0, 0).details = COST; at(a, 0, 2).details!.NoCancel = true },
  'OP07-010': (a) => { at(a, 1, 0).details = COST },
  'P-038': (a) => { at(a, 0, 0).target![0].TargetCount = 1 },
  'EB06-020': (a) => { a[0].steps!.find((s) => s.effect?.Choices)!.effect!.Choices![0].ButtonText = 'KOCard' }, // el boton decia coste 5 y es 4
  'EB06-043': (a) => { a[1].proc!.LeaderCategoryRequired = [21] }, // faltaba la condicion de lider
  'EB06-051': (a) => { at(a, 0, 0).effect = { FieldBasePowerChange: 6000 } }, // su poder base pasa a 6000, no +5000
  'P-151': (a) => { a[0].steps![0].details = MUST }, // el descarte no es opcional
  'EB06-047': (a) => { a[0].steps![0] = fx({ TrashSelf: true }) },
  // Solo hay que girar 1 DON!!, no descartar.
  'OP11-035': (a) => { a[0].steps![0] = fx({ DonTap: 1 }, { Required: true, ConfirmAction: true, AvailableDon: 1 }) },
  // A la mano, no al fondo del mazo.
  'OP10-048': (a) => { at(a, 0, 1).effect = { SendToHand: true } },
  // DON!! o personajes de coste 3 o menos.
  'EB03-012': (a) => { const s = at(a, 0, 1); Object.assign(s.target![0], { DonAreaCard: true, CostOrLess: 3 }); delete s.targetOverrides },
  // Faltaba la condicion de lider.
  'EB03-029': (a) => { at(a, 0, 2).details = { NoCancel: true, LeaderNameRequired: ['Boa Hancock'] } },
  'OP07-042': (a) => { Object.assign(a[0].proc!, { LeaderCategoryRequired: [WARLORDS], OnlyOppActions: true }) },
  'OP08-032': (a) => { at(a, 0, 1).details = { NoCancel: true, LeaderCategoryRequired: [17] } },
  // "Puedes añadir 1 vida": el dato obligaba.
  'EB04-060': (a) => { delete at(a, 0, 1).details!.NoCancel },
  // El texto dice "2 o menos".
  'EB02-022': (a) => { for (const x of a) for (const d of [x.proc, ...(x.steps ?? []).map((s) => s.details)]) if (d?.SelfNo2CharsPowXOrMore) { d.Count = [{ ...MY, PowerXOrMore: d.SelfNo2CharsPowXOrMore }, 0, 2]; delete d.SelfNo2CharsPowXOrMore } },
  // Lo que pasa mas tarde, cuando un personaje iba a caer o un rival marcado ataca.
  'EB02-030': (a) => { a.push(act({ Tenacity: true }, trashCost())) },
  'OP08-043': (a) => { a.push(act({ AttackTax: true }, fx({ ForceOpponent: true }), pick(2, HAND, { TrashCard: true }, MUST))) },
  // "Si tienes un personaje..." es solo tuyo; "si hay..." es de cualquiera.
  'OP16-081': (a) => { for (const s of a[0].steps!) if (s.details?.CharacterCostXOrMore) { delete s.details.CharacterCostXOrMore; s.details.AllyCostOrMore = 8 } },
  'OP17-066': (a) => { for (const d of [a[0].proc, ...a[0].steps!.map((s) => s.details)]) if (d?.CharacterCostXOrMore) { delete d.CharacterCostXOrMore; d.AllyCostOrMore = 10 } },
  'EB04-045': (a) => { for (const d of [a[0].proc, ...a[0].steps!.map((s) => s.details)]) if (d?.AllyCostCount) { delete d.AllyCostCount; delete d.AllyCostOrMore; d.Count = [{ DeployedCharacter: true, CostOrMore: 8 }, 2] } },
  // El dato miraba tambien los personajes del rival.
  'EB06-002': (a) => { delete a[0].proc!.NoBaseXOrMore; a[0].proc!.NoAllyBasePowerXOrMore = 7000 },
  // El dato no miraba que al rival le quede 1 vida.
  'OP06-116': (a) => { at(a, 0, 3).details = { OppLifeXOrLess: 1, OppLifeXOrMore: 1 } },
  'OP10-113': (a) => { at(a, 1, 1).details = COST },
  // Los 2 DON!! van al mismo personaje.
  'OP15-025': (a) => { for (const i of [5, 7]) { const s = at(a, 1, i); s.target![0].RequirePreviousTargets = true; s.details = { ...s.details, NoCancel: true, HasPreviousTargets: true } } },
  'OP18-117': (a) => { at(a, 0, 3).details = { Required: true, LeaderNameRequired: ['Spandam'] } },
  'P-081': (a) => { at(a, 0, 1).details = { Required: true, Count: [{ ...MY, OnlyColors: [2], OnlyCategories: [137] }, 3] } },
  // El resto va al fondo aunque no se haya cogido ninguna.
  'P-134': (a) => { for (const x of a) for (const s of x.steps!) if (s.effect?.TopDeckToDeckBottom) delete s.target },
  'OP10-042': (a) => { a[0].proc = { Passive: true } },
  'OP12-018': (a) => { a[0].steps![2] = fx({ DonTap: 1 }, { Required: true, ConfirmAction: true, AvailableDon: 1 }) },
  'OP12-061': (a) => { a[1].steps![1] = { target: [{ ...HAND_CHAR, AutoAllMatchingTargets: true, OnlyNames: ['Trafalgar Law'], CostOrMore: 4 }], effect: { NextPlayDiscount: 2 } } },
  'OP13-035': (a) => { const s = at(a, 0, 0); delete s.targetOverrides; s.target![0].DonAreaCard = true },
  'OP13-064': (a) => { a[0] = passive({ RogerSilence: true }) },
  // El evento ya paga su coste rebajado.
  'OP15-021': (a) => { a[1].steps!.splice(1, 1); a[2].steps!.splice(1, 1) },
  'OP15-022': (a) => { a.pop(); a[0] = passive({ LosesAtDeckoutEnd: true }) },
  'OP18-064': (a) => { a[0].steps!.splice(1, 1, pick(1, { ...FOE, OriginalPowerXOrLess: 7000 }, { CantAttack: true }), pick(1, { ...FOE, OriginalPowerXOrLess: 5000, NoUsingPreviousTargets: true }, { CantAttack: true })) },
  'P-046': (a) => { a[0].steps![0].details = { Required: true, ConfirmAction: true } },
  'OP12-058': (a) => { at(a, 0, 1).details = { Required: true, LeaderCategoryRequired: WHITEBEARD } },
}

/** Correcciones de un solo dato del objetivo: [carta, accion, paso, cambio]. "undefined" quita el filtro. */
const TARGET: [string, number, number, Target][] = [
  // "Coste N" o "poder N" exactos; el dato aceptaba menos.
  ['EB01-033', 0, 3, { CostOrMore: 5 }], ['EB05-054', 0, 1, { PowerXOrMore: 4000 }], ['EB05-054', 0, 2, { PowerXOrMore: 4000 }], ['EB06-022', 1, 1, { CostOrMore: 1 }], ['OP05-089', 0, 1, { CostOrMore: 1 }],
  ['OP06-102', 0, 0, { CostOrMore: 1 }], ['OP06-111', 0, 0, { CostOrMore: 1 }], ['OP07-009', 0, 0, { CostOrMore: 1 }], ['OP10-026', 0, 4, { CostOrMore: 6, PowerXOrMore: undefined }], ['OP10-027', 0, 4, { CostOrMore: 6, PowerXOrMore: undefined }],
  ['EB06-012', 0, 2, { RestedOnly: true }], ['EB06-015', 1, 2, { FriendlyOnly: undefined }],
  ['EB05-059', 1, 2, { PowerXOrMore: 4000 }], ['OP06-114', 0, 0, { CostOrMore: 1 }], ['OP15-073', 1, 0, { CostOrMore: 1 }], ['OP12-019', 0, 1, { FriendlyOnly: true }],
  ['OP11-056', 1, 0, { OriginalCostOrMore: 1 }], ['OP14-081', 1, 0, { OriginalCostOrMore: 1 }], ['OP14-088', 0, 1, { CostOrMore: 1 }], ['OP17-041', 1, 1, { OriginalCostOrMore: 1 }], ['P-150', 0, 0, { CostOrMore: 1 }],
  // Faltaba el tipo o el color.
  ['EB03-037', 0, 1, { OnlyCategories: [67] }], ['OP06-014', 0, 0, { OnlyCategories: [FILM] }], ['P-115', 1, 1, { OnlyColors: [5] }], ['P-136', 0, 1, { OnlyCategories: [30] }],
  // De quien es la carta.
  ['OP07-088', 0, 0, { FriendlyOnly: true }], ['OP08-041', 0, 1, { EnemyOnly: true }], ['OP10-021', 0, 1, { FriendlyOnly: true }], ['OP11-019', 0, 1, { FriendlyOnly: true }], ['OP14-048', 0, 0, { EnemyOnly: true }], ['P-060', 0, 1, { FriendlyOnly: true }],
  ['OP18-058', 0, 2, { EnemyOnly: undefined }], ['OP18-058', 1, 2, { EnemyOnly: undefined }],
  // Decide el rival: "su descarte" es el suyo.
  ['OP06-092', 0, 3, { EnemyOnly: undefined, FriendlyOnly: true }], ['OP11-072', 0, 2, { EnemyOnly: undefined, FriendlyOnly: true }], ['OP11-091', 0, 2, { EnemyOnly: undefined, FriendlyOnly: true }],
]
for (const [id, i, j, t] of TARGET) { const prev = PATCH[id]; PATCH[id] = (a) => { prev?.(a); const x = at(a, i, j).target![0]; Object.assign(x, t); for (const k of Object.keys(t) as (keyof Target)[]) if (x[k] === undefined) delete x[k] } }
// "Mira X cartas y ponlas arriba o abajo en cualquier orden": cada una va donde se quiera.
for (const id of ['EB02-023', 'OP08-053', 'OP11-040', 'EB03-023', 'OP01-088', 'OP06-059', 'OP07-039', 'OP11-049', 'OP11-104', 'OP15-066', 'P-049', 'P-068', 'P-074'])
  PATCH[id] = (list) => { for (const a of list) { const i = a.steps!.findIndex((s) => s.effect?.Choices?.some((c) => c.ButtonText.endsWith('TopDeckToBottom'))); if (i >= 0) a.steps!.splice(i, Infinity, fx({ TopDeckToEither: true })) } }
// "Por un efecto de tu rival": los efectos propios no cuentan.
for (const id of ['OP09-052', 'OP10-074', 'OP10-118', 'OP16-024']) PATCH[id] = (a) => { a[0].proc!.OnlyOppActions = true }

/** Textos que faltaban en la fuente web, leidos de la imagen de la carta. */
const TEXT: Record<string, Partial<Card>> = {
  'ST07-017': { trigger: '[Trigger] Play this card.' },
  // OPTCGSim traia aqui un "Morgans" provisional; la carta revelada el 30/12/2026 es otra. Texto resumido.
  'EB06-005': { name: 'Portgas.D.Ace', cost: 6, power: 8000, counter: 0, attributes: ['Special'], types: ['Alabasta', 'Whitebeard Pirates'], simCategories: [7, 54],
    text: '[On Play] With a [Portgas.D.Ace] Leader: play one [Monkey.D.Luffy] or "Whitebeard Pirates" Character (6000 power or less) from hand. After that, no more Characters this turn.' },
}

/** Tipos oficiales que a algunas cartas les faltan en los datos (p. ej. ST11-002 es Music). */
const TYPE_CAT: Record<string, number> = { Animal: 4, Supernovas: SUPERNOVAS, 'The Seven Warlords of the Sea': WARLORDS, Music: 92, 'Whitebeard Pirates Allies': 60 }
const withTypes = (c: Card): Card => {
  const more = (c.types ?? []).map((t) => TYPE_CAT[t]).filter((k) => k !== undefined && !c.simCategories?.includes(k))
  return more.length ? { ...c, simCategories: [...(c.simCategories ?? []), ...more] } : c
}

/** Une los datos con los efectos escritos a mano; los del formato antiguo se traducen de su texto. No modifica la lista original. */
export function buildDb(list: Card[]): CardDb {
  const reader = new Compiler(list)
  return Object.fromEntries(list.map((x) => {
    const c = withTypes(TEXT[x.id] ? { ...x, ...TEXT[x.id] } : x)
    const read = !FULL[c.id] && c.effects?.cardActions ? reader.card(c).actions : undefined
    if (!FULL[c.id] && !PATCH[c.id] && !read) return [c.id, c]
    const actionV3s = structuredClone(FULL[c.id] ?? read ?? c.effects!.actionV3s!)
    PATCH[c.id]?.(actionV3s)
    return [c.id, { ...c, status: 'escrita', effects: { actionV3s } }]
  }))
}
export const handWritten = [...Object.keys(FULL), ...Object.keys(PATCH)]
