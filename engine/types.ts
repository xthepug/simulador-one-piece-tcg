export type PlayerId = 0 | 1
export type CardType = 'Leader' | 'Character' | 'Event' | 'Stage'

type Flags<K extends string, V> = { [P in K]?: V }
export interface Target extends
  Flags<'DeployedCharacter' | 'Leader' | 'StageCard' | 'HandCard' | 'TopDeckCard' | 'DeckCard' | 'TrashCard' | 'LifeCard' | 'DonAreaCard' | 'AttachedDon'
    | 'FriendlyOnly' | 'EnemyOnly' | 'ActiveOnly' | 'RestedOnly' | 'NotSelf' | 'HasBlocker' | 'HasTrigger' | 'HasNoEffects' | 'CostZero' | 'PowerZero'
    | 'AutoSelf' | 'AutoAllMatchingTargets' | 'AutoCopyPreviousTargets' | 'AutoMainTarget' | 'RequirePreviousTargets' | 'NoUsingPreviousTargets' | 'NoDuplicateNames'
    | 'OnlySelf' | 'FaceUp' | 'NotBlocker' | 'HasNoOnPlay' | 'HasNoOnAttack' | 'HasActivateMain' | 'BasePowerZero' | 'StageOverrides' | 'CostEqualGivenDon' | 'CostDonOrLess' | 'CostMyLifeOrLess'
    | 'NameMatchesSaved' | 'TargetCountSavedCount' | 'DifferentColorFromPrevTarget' | 'SecondCostOrLessCheckPrevTarget' | 'WillBeRemoved'
    | 'RequireAllCategories' | 'CostOppLifeOrLess' | 'CostOppDonOrLess' | 'CostCombinedLifeOrLess', boolean>,
  Flags<'GivenDon' | 'SecondCostOrLess' | 'SecondOriginalCostOrLess' | 'SecondOriginalPowerXOrLess' | 'CombinedPowerXOrLess' | 'CombinedCostXOrLess' | 'CostOrLessOverride' | 'CostOverrideMyCostXOrMoreExists' | 'TargetCount' | 'OverrideUITargetCount' | 'TargetCountHandOverflow' | 'CostOrLess' | 'CostOrMore' | 'OriginalCostOrLess' | 'OriginalCostOrMore'
    | 'PowerXOrLess' | 'PowerXOrMore' | 'OriginalPowerXOrLess' | 'OriginalPowerXOrMore', number>,
  Flags<'OnlyTypes' | 'OnlyCategories' | 'OnlyColors' | 'OnlyStrikeTypes' | 'StrikeTypeOverrides' | 'ColoredEventOverrides', number[]>,
  Flags<'OnlyNames' | 'NotNames' | 'NameOverrides', string[]> { NotColors?: string }

/** Condiciones y disparadores: el valor depende de cada clave (ver CONDS en engine.ts). */
export type Params = Record<string, any>
export type StepDetails = Params & { NoCancel?: boolean; Required?: boolean; FullTargetsRequired?: number[]; ConfirmAction?: boolean; EndAfterStep?: boolean }
export type Effect = Params & { Choices?: { ButtonText: string; JumpToStep: number }[] }
export interface Step { details?: StepDetails; target?: Target[]; targetOverrides?: Target[]; effect?: Effect }
export interface CardAction { proc?: Params; steps?: Step[] }
export interface Card {
  id: string
  name: string
  type: CardType
  rarity?: string
  colors: string[]
  cost?: number
  life?: number
  power: number
  counter: number
  attributes?: string[]
  types?: string[]
  simCategories?: number[]
  text?: string
  trigger?: string
  status: string
  effects?: { actionV3s?: CardAction[]; cardActions?: unknown[]; refs?: unknown }
}
export type CardDb = Record<string, Card>
/** Los codigos pueden llevar el arte elegido: "OP01-016_p1". Solo cambia la imagen. */
export type Deck = { leader: string; main: string[] }
/** El codigo de la carta, sin el arte. */
export const baseId = (key: string) => key.split('_')[0]

export type Zone = 'deck' | 'hand' | 'life' | 'trash' | 'field' | 'resolving'
/** Cambio temporal. "until" es el ultimo turno en que vale, o 'battle' si acaba con el combate. */
export interface Mod { k: string; v: number; until: number | 'battle' }
export interface Inst {
  uid: number
  id: string
  art?: string // codigo con el arte elegido, si no es el normal
  owner: PlayerId
  zone: Zone
  rested: boolean
  faceUp: boolean // solo en la vida
  don: number
  playedTurn: number
  mods: Mod[]
  used: Record<number, number> // accion -> turno en que se uso
}
export interface Player {
  leader: number
  chars: number[]
  stage: number | null
  deck: number[] // [0] = carta superior
  hand: number[]
  life: number[] // [0] = carta superior
  trash: number[]
  don: { deck: number; active: number; rested: number }
  handTrashed: number // ultimo turno en que un efecto le descarto de la mano
  lifeLost: number // ultimo turno en que perdio una vida
  koTurn: number // ultimo turno en que le dejaron K.O. un personaje
  event: { turn: number; cost: number } // el evento de mayor coste base que ha activado ese turno
  frozenDon: number // DON!! girados que no se enderezan en su proximo Refresh
  discounts: { turn: number; v: number; t: Target }[] // "la proxima carta que juegues este turno cuesta menos"
}
export interface Battle { attacker: number; target: number }

export interface EffectTask {
  t: 'effect'
  src: number
  idx: number
  step: number
  me: PlayerId // quien decide: cambia cuando la carta obliga al rival
  prev: number[] // objetivos del paso anterior
  all: number[] // todos los elegidos por este efecto
  main?: number // la otra carta del combate
  did?: boolean // ya ha pasado algo: cancelar no devuelve el uso
  confirmed?: number
  cost?: number // coste declarado
  don?: number // DON!! ya devueltos en este paso
  look?: number[] // lo que se estaba mirando cuando empezo este "en su lugar"
  mix?: number // de "gira X cartas o DON!!", cuantos seran DON!!
  n?: number // cantidad guardada por un paso anterior
  saved?: number // carta cuyo nombre se recuerda
  free?: 'main' | 'trigger' // la activa otra carta: no se paga; con 'trigger' ni siquiera sale de la mano
  rep?: boolean // es un "en su lugar" de la salida que hay debajo en la pila
}
export type Leave = 'ko' | 'hand' | 'deckBottom' | 'deckTop' | 'lifeTop' | 'lifeBottom' | 'trash'
export type Task =
  | EffectTask
  | { t: 'battle'; stage: 'block' | 'clash' | 'counter' | 'damage' | 'after' }
  | { t: 'damage'; p: PlayerId; n: number; first: boolean; banish: boolean; own?: boolean; atk?: number; tried?: string[]; saved?: boolean }
  /** "by": la carta cuyo efecto la juega; sin ella, se juega pagando. */
  | { t: 'deploy'; uid: number; rested: boolean; by?: number }
  /** Un efecto rival va a girar esta carta y algo puede evitarlo. */
  | { t: 'restBy'; uid: number; by: PlayerId; src?: number; saved?: boolean }
  /** Una carta va a salir del campo. "by": jugador del efecto; sin el, es por combate. */
  | { t: 'leave'; uid: number; how: Leave; by?: PlayerId; src?: number; tried: string[]; saved?: boolean }
  | { t: 'cleanup'; uid: number }
  | { t: 'endTurn' }
  | { t: 'draw' }
  | { t: 'setup' }

export type DonSource = 'rested' | 'active' | number
export type Prompt =
  | { kind: 'mulligan'; player: PlayerId }
  | { kind: 'main'; player: PlayerId }
  | { kind: 'choose'; player: PlayerId; src: number; from: number[]; min: number; max: number; cancel: boolean; cap?: { max: number; w: number[] }; strict?: number[] }
  | { kind: 'option'; player: PlayerId; src: number; what: 'confirm' | 'choice' | 'cost' | 'restDon'; labels: string[]; cancel: boolean }
  | { kind: 'don'; player: PlayerId; src: number; from: DonSource[]; left: number; cancel: boolean }
  | { kind: 'replace'; player: PlayerId; uid: number }
  | { kind: 'order'; player: PlayerId; to: 'bottom' | 'top' | 'life' | 'either'; placed: number }
  | { kind: 'block'; player: PlayerId }
  | { kind: 'counter'; player: PlayerId }
  | { kind: 'trigger'; player: PlayerId; uid: number }
  | { kind: 'over'; player: PlayerId }

export type Action =
  | { type: 'mulligan'; redraw: boolean }
  | { type: 'play'; uid: number }
  | { type: 'activate'; uid: number; idx: number }
  | { type: 'attachDon'; uid: number }
  | { type: 'attack'; uid: number; target: number }
  | { type: 'endTurn' }
  | { type: 'choose'; uids: number[] }
  | { type: 'option'; i: number } // -1 = cancelar
  | { type: 'don'; from: DonSource | null } // null = cancelar o parar
  | { type: 'replace'; uid: number }
  | { type: 'order'; uid: number; top?: boolean }
  | { type: 'orderAny' }
  | { type: 'block'; uid: number | null }
  | { type: 'counter'; uid: number }
  | { type: 'pass' }
  | { type: 'trigger'; use: boolean }

/** En "Destroyed" y "LeaderHit", b = 1 si se lo hizo su propio dueno. */
export interface LogEntry { turn: number; e: string; p: PlayerId; src?: string; tgt?: string; a?: number; b?: number }

/** Estado completo y serializable: se puede clonar, guardar o enviar tal cual. */
export interface State {
  rng: number
  turn: number
  first: PlayerId
  active: PlayerId
  cards: Inst[] // indice = uid
  players: [Player, Player]
  battle: Battle | null
  look: number[] // cartas que se estan mirando; siguen en su zona hasta que se mueven
  delayed: { src: number; idx: number; main?: PlayerId }[] // "al final de este turno"; con "main", al empezar la Main Phase de ese jugador
  extra?: boolean // el jugador del turno juega otro despues
  stack: Task[]
  prompt: Prompt
  winner: PlayerId | null
  reason: string | null
  log: LogEntry[]
}
