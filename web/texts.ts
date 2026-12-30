// Textos en castellano de las opciones y del registro.
import type { CardDb, LogEntry } from '../engine/types.ts'

export const COLOR: Record<string, string> = { Red: 'rojo', Green: 'verde', Blue: 'azul', Purple: 'morado', Black: 'negro', Yellow: 'amarillo' }
export const TYPE: Record<string, string> = { Leader: 'Líderes', Character: 'Personajes', Event: 'Eventos', Stage: 'Escenarios' }

/** Opciones de "elige una", segun la clave que traen los datos. */
export const OPTIONS: Record<string, string> = {
  Confirm: 'Sí, usarlo', Continue: 'Continuar', ConfirmRevealedCard: 'Continuar',
  '0ActiveDon': 'No añadir', '1ActiveDon': 'Añadir 1 DON!! activo', '0RestedDon': 'No añadir', '1RestedDon': 'Añadir 1 DON!! girado', '2RestedDon': 'Añadir 2 DON!! girados',
  TakeTopLife: 'Coger la vida de arriba', TakeBottomLife: 'Coger la vida de abajo', TrashTopLife: 'Descartar la vida de arriba', TrashBottomLife: 'Descartar la vida de abajo',
  Gain0Life: 'No añadir vida', Gain1Life: 'Añadir 1 vida', Trash0Life: 'No descartar', Trash1Life: 'Descartar 1 vida rival',
  AddTopLife: 'Ponerla arriba', AddToTopLife: 'Ponerla arriba', AddBottomLife: 'Ponerla abajo', MoveToTop: 'Dejarla arriba', MoveToBottom: 'Mandarla abajo',
  TopDeckToTop: 'Dejar arriba del mazo', TopDeckToBottom: 'Mandar al fondo del mazo', PeekMyLife: 'Mirar mi vida', PeekOppLife: 'Mirar la vida rival',
  ForcedTrashLife: 'Descartar mi vida de arriba', ForcedGrantLife: 'El rival añade 1 vida', Trash2: 'Descartar 2 cartas de mi mano',
  Rest5: 'Girar uno de coste 5 o menos', KORested5: 'K.O. a uno girado de coste 5 o menos', Rest2: 'Girar uno de coste 2 o menos', KORested2: 'K.O. a uno girado de coste 2 o menos',
  FlipTopLifeUp: 'Vida de arriba, boca arriba', FlipBotLifeUp: 'Vida de abajo, boca arriba', FlipTopLifeDown: 'Vida de arriba, boca abajo', FlipBotLifeDown: 'Vida de abajo, boca abajo',
  PlayFromTrash: 'Jugar uno del descarte', KOCost5: 'K.O. a uno de coste 5 o menos', SendToHand: 'Devolver a la mano', CardToBottom: 'Mandar al fondo del mazo',
  BottomThisFirst: 'Esta carta primero', BottomHandFirst: 'La de la mano primero', Draw1Card: 'Robar 1', Draw2: 'Robar 2', Draw2Cards: 'Robar 2', PeronaTrash: 'El rival descarta 1', TakeNoLife: 'No coger vida',
  KO2Cost: 'K.O. a uno de coste 2 o menos', KO6: 'K.O. a uno de coste 6 o menos', KOCard: 'K.O.', RestCard: 'Girar', KOCost8: 'K.O. a uno de coste 8 o menos', Rest6: 'Girar uno de coste 6 o menos',
  KORested6: 'K.O. a uno girado de coste 6 o menos', KORested6Cost: 'K.O. a uno girado de coste 6 o menos', Minus4Cost: '−4 de coste', Minus2Cost: '−2 de coste', PeronaCost: '−3 de coste', PeronaLeaderCost: '−1 de coste',
  PeronaLeaderRest: 'Girar uno de coste 4 o menos', AnyMinus4: '−4000 de poder', AnyPlus3: '+3000 de poder', Freeze7: 'Que no se enderece uno de coste 7 o menos', Draw3Trash: 'Robar 3 y descartar', Play2Trash: 'Jugar cartas del descarte',
  Mill: 'Descartar del mazo', NoMill: 'No descartar', ForcedAllowNerf: 'Aceptar −2000', Allow2k: 'Aceptar −2000', Return1Active: 'Devolver 1 DON!! activo', MinusDon: 'Devolver DON!!', Bounce4: 'Devolver a la mano uno de coste 4 o menos',
  BrookTrash: 'Descartar uno de coste 4 o menos', BrookReturn: 'El rival devuelve 3 del descarte al mazo', Deploy: 'Jugarla', CardToTop: 'Poner arriba del mazo', Cancel: 'No usarlo',
  GainDouble: 'Gana Double Attack', GainBanish: 'Gana Banish', GainBlocker: 'Gana Blocker', GainRush: 'Gana Rush', GainUnblockable: 'Gana Imbloqueable', CantRest3Cost7: 'Que 3 de coste 7 o menos no se giren',
  ReturnStage: 'Devolver un escenario a la mano', DressrosaChar: 'Robar 2 y jugar un Dressrosa', DressBlocker: 'Dar Blocker a un Dressrosa', '2ActiveDon': 'Añadir 2 DON!! activos', '3RestedDon': 'Añadir 3 DON!! girados',
  Trash1: 'Descartar 1 de mi mano', Trash3: 'Descartar 3', DontTrash: 'No descartar', DonTap1: 'Girar 1 DON!!', OppDraw2Cards: 'El rival roba 2', OppTrashHeal: 'El rival descarta 1 y añade 1 vida', RandomTrash: 'Descartar 1 de mi mano',
  ArrangeOpponentLife: 'Ordenar la vida rival', FlipAllLifeDown: 'Poner mi vida boca abajo', OppTake0Life: 'Que no coja vida', OppTake1Life: 'Que el rival coja 1 vida', Gain2Life: 'Añadir 2 vidas', MaxDon: 'Añadir todos los que se pueda',
  OppMill: 'Descartar del mazo rival', OppLifeToBottom: 'Mandar 1 vida rival al fondo de su mazo', Nothing: 'No hacer nada', ActivateOne: 'Enderezar una East Blue', RestBoth: 'Girar esta y una rival', RejectKO: 'K.O. a un personaje mío', RejectDamage: 'Recibir 1 de daño',
  MoveAnotherDon: 'Mover otro DON!!', '5RestedDon': 'Añadir 5 DON!! girados', LessThan10: 'Enderezar 4 o menos', ActiveAll: 'Enderezar todos', Mill0: 'No descartar', Mill2: 'Descartar 2 del mazo', AttachActiveDon: 'Dar un DON!! activo', AttachRestedDon: 'Dar un DON!! girado',
  RestLeader: 'Girar mi líder', Rest1Don: 'Girar 1 DON!!', Rest1OppDon: 'Girar 1 DON!! rival', RestCharacter: 'Girar un personaje',
}

/** Estados temporales que conviene ver en la carta. */
export const STATUS: Record<string, string> = {
  Silence: 'Sin efectos', Freeze: 'No se endereza', CantAttack: 'No ataca', CantRest: 'No se gira', NoBlocker: 'No bloquea', Immune: 'Sin K.O.',
  AtEndDeck: 'Al fondo al acabar el turno', AtEndTrash: 'Al descarte al acabar el turno', AtEndHand: 'A la mano al acabar el turno', AttackTax: 'Atacar le cuesta cartas', RushCharacters: 'Rush: personajes', ImmuneToBattle: 'Sin K.O. en combate', KoProof: 'Sin K.O. por efectos', KoProofOpp: 'Sin K.O. por efectos',
  Rush: 'Rush', Blocker: 'Blocker', Banish: 'Banish', DoubleAttack: 'Double Attack', Unblockable: 'Imbloqueable',
}
const signed = (n = 0) => (n < 0 ? `−${-n}` : `+${n}`)

/** Linea del registro, o null si no aporta nada. */
export function describe(db: CardDb, l: LogEntry, names: readonly string[]): string | null {
  const n = (id?: string) => (id ? db[id].name : ''), who = names[l.p]
  if (l.e.startsWith('Grant')) { const s = STATUS[l.e.slice(5)]; return s ? `${n(l.tgt)}: ${s.toLowerCase()}` : null }
  switch (l.e) {
    case 'StartTurn': return `— Turno ${l.turn}: ${who} —`
    case 'Mulligan': return `${who} cambia la mano`
    case 'Deploy': return `Juega ${n(l.src)}`
    case 'ActivateEvent': return `Activa ${n(l.src)}`
    case 'Activate': return `Usa el efecto de ${n(l.src)}`
    case 'AttachDon': case 'AttachRestedDon': return `1 DON!! para ${n(l.tgt ?? l.src)}`
    case 'Attack': return `${n(l.src)} ataca a ${n(l.tgt)}`
    case 'Redirect': return `El ataque pasa a ${n(l.src)}`
    case 'Blocker': return `${n(l.src)} bloquea`
    case 'Counter': return `Counter: ${n(l.src)}${l.a ? ` +${l.a}` : ''}`
    case 'CombatResult': return `${l.a} contra ${l.b}: ${l.a! >= l.b! ? 'impacta' : 'no impacta'}`
    case 'LeaderHit': return `${who} recibe 1 de daño`
    case 'UseTrigger': return `Trigger: ${n(l.src)}`
    case 'Destroyed': return `K.O. a ${n(l.src)}`
    case 'TrashCard': return `Descarta ${n(l.src)}`
    case 'ActionBuff': case 'CombatBuff': return `${n(l.tgt)} ${signed(l.a)}`
    case 'BasePower': return `${n(l.tgt)}: poder base ${l.a}`
    case 'ChangeCost': return `${n(l.tgt)}: coste ${signed(l.a)}`
    case 'SetOtherRest': return `${n(l.tgt)} queda girado`
    case 'SetOtherActive': return `${n(l.tgt)} se endereza`
    case 'RestDon': return `Gira ${l.a} DON!!`
    case 'ActivateDon': return `Endereza ${l.a} DON!!`
    case 'FreezeDon': return `${l.a} DON!! no se enderezan`
    case 'LifeToDeck': return `1 vida de ${who} va al fondo del mazo`
    case 'ReturnDon': return `Devuelve ${l.a} DON!!`
    case 'GainDon': return `Añade ${l.a} DON!!`
    case 'Draw': return `Roba ${l.a}`
    case 'Mill': return `Descarta ${l.a} del mazo`
    case 'DrawFromTopDeck': return `Añade ${n(l.tgt)} a la mano`
    case 'Reveal': return `Revela ${n(l.src)}`
    case 'DeclareCost': return `Declara coste ${l.a}`
    case 'Heal': return `${who} añade 1 vida`
    case 'TakeLife': return `${who} coge 1 vida`
    case 'TrashLife': return `${who} pierde la vida ${n(l.src)}`
    case 'FlipLife': return `Da la vuelta a la vida ${n(l.src)}`
    case 'ToHand': return `${n(l.src)} vuelve a la mano`
    case 'ToDeck': return `${n(l.src)} vuelve al mazo`
    case 'ToLife': return `${l.src ? n(l.src) : 'Una carta'} va a la vida`
    case 'NoOnPlays': return `${who} no puede usar [On Play]`
    case 'Win': return `Gana ${who}`
    default: return null
  }
}
