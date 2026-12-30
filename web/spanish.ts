// Traduce al castellano el texto oficial en ingles de las cartas, que usa muy pocas palabras y siempre las mismas formulas.
// Va de dentro afuera: nombres y tipos (no se traducen), lugares y plazos, grupos de cartas ("up to 1 of your Characters") y verbos.

const KEYS: Record<string, string> = {
  'On Play': 'Al jugarla', 'When Attacking': 'Al atacar', 'Activate: Main': 'Activar: Principal', Main: 'Principal', 'Once Per Turn': 'Una vez por turno', 'Your Turn': 'Tu turno', "Opponent's Turn": 'Turno del rival',
  'End of Your Turn': 'Al final de tu turno', "End of Your Opponent's Turn": 'Al final del turno del rival', 'On K.O.': 'Al quedar K.O.', 'On Block': 'Al bloquear', "On Your Opponent's Attack": 'Cuando ataca el rival', 'Start of Your Turn': 'Al empezar tu turno',
}
const KEYWORD = /^(On |When |Activate|Main$|Counter$|Trigger$|Once Per|Your Turn|Opponent's Turn|End of|Start of|DON!!|Blocker$|Rush|Banish$|Double Attack$|Unblockable$)/

/** Sustantivos: singular, plural y si es femenino. El orden importa: primero los largos. */
const HEADS: [string, string, string, boolean?][] = [
  ['Leader (?:or|and) Character cards?|Leaders? or Characters?|Leaders and Characters', 'líder o personaje', 'líderes o personajes'], ['Leader or Stage cards?', 'líder o escenario', 'líderes o escenarios'], ['Character or Stage cards?', 'personaje o escenario', 'personajes o escenarios'], ['Characters or Stages', 'personaje o escenario', 'personajes o escenarios'],
  ['Character or DON cards?|Characters or DON cards?', 'personaje o DON!!', 'personajes o DON!!'], ['Event or Stage cards?', 'evento o escenario', 'eventos o escenarios'],
  ['Character cards?|Characters?', 'personaje', 'personajes'], ['Leader cards?|Leaders?', 'líder', 'líderes'], ['Event cards?|Events?', 'evento', 'eventos'], ['Stage cards?|Stages?', 'escenario', 'escenarios'],
  ['DON cards? or Characters?', 'DON!! o personaje', 'DON!! o personajes'], ['DON cards?', 'DON!!', 'DON!!'], ['Life cards?', 'carta de vida', 'cartas de vida', true], ['cards?', 'carta', 'cartas', true],
]
const ADJ: Record<string, string> = { rested: 'girado', active: 'activo', red: 'rojo', black: 'negro', yellow: 'amarillo', purple: 'morado', green: 'verde', blue: 'azul', given: 'dado', 'currently given': 'ya dado', selected: 'elegido', chosen: 'elegido', revealed: 'revelado', returned: 'devuelto', trashed: 'descartado', 'face-up': 'boca arriba', monocolored: 'de un solo color', attacking: 'atacante' }
const agree = (es: string, fem: boolean, pl: boolean) => (/o$/.test(es) ? es.replace(/o$/, fem ? 'a' : 'o') + (pl ? 's' : '') : pl && es === 'verde' ? 'verdes' : pl && es === 'azul' ? 'azules' : es)

/** Verbos: ingles, imperativo, infinitivo y tercera persona. */
const VERBS: [string, string, string, string][] = [
  ['look at', 'mira', 'mirar', 'mira'], ['rest', 'gira', 'girar', 'gira'], ['trash', 'descarta', 'descartar', 'descarta'], ['draw', 'roba', 'robar', 'roba'], ['play', 'juega', 'jugar', 'juega'], ['return', 'devuelve', 'devolver', 'devuelve'],
  ['place', 'pon', 'poner', 'pone'], ['add', 'añade', 'añadir', 'añade'], ['reveal', 'revela', 'revelar', 'revela'], ['choose', 'elige', 'elegir', 'elige'], ['select', 'elige', 'elegir', 'elige'], ['activate', 'activa', 'activar', 'activa'],
  ['negate', 'anula', 'anular', 'anula'], ['shuffle', 'baraja', 'barajar', 'baraja'], ['give', 'da', 'dar', 'da'], ['deal', 'haz', 'hacer', 'hace'], ['swap', 'intercambia', 'intercambiar', 'intercambia'], ['change', 'cambia', 'cambiar', 'cambia'],
  ['apply', 'aplica', 'aplicar', 'aplica'], ['attack', 'ataca', 'atacar', 'ataca'], ['take', 'recibe', 'recibir', 'recibe'], ['win', 'gana', 'ganar', 'gana'], ['lose', 'pierde', 'perder', 'pierde'], ['set', 'pon', 'poner', 'pone'], ['KO', 'deja QKO a', 'dejar QKO a', 'deja QKO a'],
  ['READY', 'endereza', 'enderezar', 'endereza'], ['TURN', 'pon', 'poner', 'pone'], ['reorganize', 'reordena', 'reordenar', 'reordena'], ['include', 'incluye', 'incluir', 'incluye'],
]
const VERB = VERBS.map(([en]) => en).join('|'), verb = (en: string) => VERBS.find(([v]) => v.toLowerCase() === en.toLowerCase())!

/** Lugares, plazos y otras formulas fijas. Se aplican en orden. */
const FIXED: [RegExp, string][] = [
  // Frases de una sola carta o de muy pocas
  [/you and your opponent trash cards from your hands? until you each have (\d+) cards in your hands?/gi, 'tú y el rival descartáis cartas de la mano hasta tener $1 cada uno'],
  [/play one (⟦n\d+⟧) or (⟦q\d+⟧) Character \((\d+) power or less\) from hand/gi, 'juega de tu mano un $1 o un personaje $2 ($3 de poder o menos)'], [/no more Characters this turn/gi, 'no más personajes este turno'],
  [/any card other than the Character (⟦n\d+⟧)/gi, 'ninguna carta excepto el personaje $1'], [/up to 1 (?:of )?each of your opponent's Leader and Character cards/gi, 'hasta 1 líder y 1 personaje del rival'], [/the 1 Character played by this effect/gi, 'el personaje jugado con este efecto'],
  [/when the card given these DON cards attacks/gi, 'cuando ataque la carta que ha recibido esos DON!!'], [/for every DON card rested this way/gi, 'por cada DON!! girado de esta forma'], [/1 DON card placed during your DON Phase is given to your Leader/gi, '1 DON!! de los que pones en tu fase de DON!! se da a tu líder'],
  [/for every DON card given to that Character/gi, 'por cada DON!! dado a ese personaje'], [/for every card trashed/gi, 'por cada carta descartada'], [/(?<!with )any DON cards given/gi, 'algún DON!! dado'], [/with each other/gi, 'entre sí'],
  [/each of the following effects based on the number of cards in your trash/gi, 'cada uno de estos efectos según el número de cartas de tu descarte'], [/each of the following effects based on this Character's power/gi, 'cada uno de estos efectos según el poder de este personaje'],
  [/per 1 cost on the revealed card/gi, 'por cada 1 de coste de la carta revelada'], [/your Leader's card name includes/gi, 'el nombre de tu líder incluye'], [/the total cost of your Characters is (\d+) or (more|less)/gi, 'el coste total de tus personajes es $1 o $2'],
  [/also treat this card's name as (⟦n\d+⟧(?: and ⟦n\d+⟧)*)/gi, 'el nombre de esta carta también es $1'], [/less Characters than your opponent/gi, 'menos personajes que el rival'], [/less Life cards than your opponent/gi, 'menos cartas de vida que el rival'], [/more DON cards on their field than you/gi, 'más DON!! en su campo que tú'],
  [/cards equal to/gi, 'tantas cartas como'], [/that is equal to or less than/gi, 'que sea igual o menor que'], [/until you have/gi, 'hasta que tengas'], [/so that you have/gi, 'hasta tener'],
  [/none of the selected Characters can attack unless your opponent trashes (\d+) cards from their hand whenever they attack/gi, 'ninguno de los personajes elegidos puede atacar salvo que el rival descarte $1 cartas de su mano cada vez'],
  [/haven't drawn a card using this Leader's effect/gi, 'no has robado cartas con el efecto de este líder'], [/when this Character battles and KO's your opponent's Character/gi, 'cuando este personaje combate y deja QKO a un personaje del rival'],
  [/up to 1 of your opponent's Characters with a cost of 0 or your opponent's Stages with a cost of 3 or less/gi, 'hasta 1 personaje del rival de coste 0 o escenario del rival de coste 3 o menos'], [/up to 1 each of (⟦n\d+⟧), (⟦n\d+⟧),? and (⟦n\d+⟧) with a cost of (\d+)/gi, 'hasta 1 $1, 1 $2 y 1 $3 de coste $4'],
  [/consists of (\d+) cards/gi, 'tiene $1 cartas'], [/instead of being added to your hand/gi, 'en vez de ir a tu mano'], [/instead of drawing (\d+) card/gi, 'en vez de robar $1 carta'],
  // Recordatorios entre parentesis
  [/you may return the specified number of DON cards from your field to your DON deck/gi, 'puedes devolver a tu mazo de DON!! el número indicado de DON!! de tu campo'],
  [/you may rest the specified number of DON cards in your cost area/gi, 'puedes girar el número indicado de DON!! de tu zona de coste'],
  [/after your opponent declares an attack, you may rest this card to make it the new target of the attack/gi, 'cuando el rival declara un ataque, puedes girar esta carta para que sea el nuevo objetivo'],
  [/when this card deals damage, the target card is trashed without activating its Trigger/gi, 'cuando esta carta hace daño, la carta de vida se descarta sin activar su Trigger'],
  [/this effect can be activated/gi, 'este efecto se puede activar'],
  [/the rest\b/gi, 'el resto'], [/(?<!that )has a (base )?cost of (\d+) or (more|less)/gi, 'tiene un coste $1de $2 o $3'], [/(?<!that )has (\d+) (?:base )?power or (more|less)|(?<!that )has (\d+) or (more|less) power/gi, 'tiene $1$3 o $2$4 de poder'],
  // Cantidades
  [/the number of DON cards on your opponent's field/gi, 'el número de DON!! del campo del rival'], [/the number of DON cards on your field/gi, 'el número de DON!! de tu campo'], [/the number of DON cards given to it/gi, 'el número de DON!! que tiene dados'],
  [/the number on your opponent's field/gi, 'el del campo del rival'], [/the number in your opponent's hand/gi, 'el de la mano del rival'], [/the number of cards in your (hand|trash)/gi, 'el número de cartas de tu $1'],
  [/the number of your opponent's Life cards/gi, 'el número de vidas del rival'], [/the number of your Life cards|your number of Life cards/gi, 'tu número de vidas'], [/the number of your opponent's Characters/gi, 'el número de personajes del rival'], [/the number of your Characters/gi, 'el número de tus personajes'],
  [/the total of your and your opponent's Life cards/gi, 'el total de tus vidas y las del rival'], [/the total cost of your Characters/gi, 'el coste total de tus personajes'], [/the number of cards trashed/gi, 'el número de cartas descartadas'], [/the number you returned to your deck/gi, 'el número que has devuelto al mazo'], [/the number you placed at the bottom of your deck/gi, 'el número que has puesto al fondo de tu mazo'],
  [/the same number of cards from the top of your deck as you did from your hand/gi, 'de arriba de tu mazo tantas cartas como hayas descartado de tu mano'], [/the same number of cards from your hand/gi, 'el mismo número de cartas de tu mano'], [/the same number of DON cards on your field as your opponent/gi, 'el mismo número de DON!! en tu campo que el rival'],
  [/is equal to or less than/gi, 'es igual o menor que'], [/is at least (\d+) less than/gi, 'es al menos $1 menor que'], [/with a cost equal to or less than/gi, 'de coste igual o menor que'], [/has a cost equal to/gi, 'tiene un coste igual que'], [/equal to/gi, 'tantas como'],
  // Plazos
  [/until the end of your opponent's next End Phase/gi, 'hasta el final de la próxima fase final del rival'], [/until the end of your opponent's next turn/gi, 'hasta el final del próximo turno del rival'], [/until the end of your next turn/gi, 'hasta el final de tu próximo turno'], [/until the start of your next turn/gi, 'hasta el principio de tu próximo turno'],
  [/in your opponent's next Refresh Phase/gi, 'en la próxima fase de enderezar del rival'], [/in your next Refresh Phase/gi, 'en tu próxima fase de enderezar'], [/in the next Refresh Phase/gi, 'en la próxima fase de enderezar'], [/in your and your opponent's Refresh Phases/gi, 'en tus fases de enderezar ni en las del rival'],
  [/on the turn in which (?:it is|they are) played/gi, 'en el turno en que se juega'], [/(?:during )?the turn in which a card in your hand is trashed by an effect/gi, 'durante el turno en que un efecto descarte una carta de tu mano'], [/at the end of the turn in which your deck becomes 0 cards/gi, 'al final del turno en que tu mazo se quede sin cartas'], [/during this turn/gi, 'durante este turno'], [/during this battle/gi, 'durante este combate'], [/during your opponent's turn/gi, 'durante el turno del rival'], [/it is your opponent's turn/gi, 'es el turno del rival'], [/it is your second turn or later/gi, 'es tu segundo turno o uno posterior'],
  [/at the end of this turn/gi, 'al final de este turno'], [/at the end of this battle/gi, 'al final de este combate'], [/at the end of a battle in which/gi, 'al final de un combate en el que'], [/at the start of their next Main Phase/gi, 'al empezar su próxima fase principal'], [/at the start of your turn/gi, 'al empezar tu turno'], [/at the start of the game/gi, 'al empezar la partida'], [/outside of your Draw Phase/gi, 'fuera de tu fase de robo'], [/during your DON Phase/gi, 'en tu fase de DON!!'], [/on this turn/gi, 'en este turno'], [/this turn/gi, 'este turno'], [/once per turn/gi, 'una vez por turno'], [/the next time you play/gi, 'la próxima vez que juegues'], [/take an extra turn after this one/gi, 'juega un turno extra después de este'],
  // Vidas
  [/(\d+) cards? from the top of each of your and your opponent's Life cards/gi, '$1 carta de arriba de tus vidas y otra de las del rival'], [/from the top of your or your opponent's Life cards/gi, 'de arriba de tus vidas o de las del rival'], [/from your or your opponent's Life cards/gi, 'de tus vidas o de las del rival'],
  [/(?:from|to|at|of) the top or bottom of the Life cards/gi, 'arriba o abajo de las vidas'], [/from the top or bottom of your Life cards/gi, 'de arriba o de abajo de tus vidas'], [/to the top or bottom of your Life cards/gi, 'arriba o abajo de tus vidas'], [/(?:to|at) the top or bottom of (?:your opponent's|their) Life cards/gi, 'arriba o abajo de las vidas del rival'], [/(?:to|at) the top or bottom of the owner's Life cards/gi, 'arriba o abajo de las vidas de su dueño'],
  [/from the top of your Life cards/gi, 'de arriba de tus vidas'], [/from the top of (?:your opponent's|their) Life cards/gi, 'de arriba de las vidas del rival'], [/to the top of your Life cards/gi, 'arriba de tus vidas'], [/to the top of your opponent's Life cards/gi, 'arriba de las vidas del rival'], [/to the top of the owner's Life cards/gi, 'arriba de las vidas de su dueño'], [/from your opponent's Life cards/gi, 'de las vidas del rival'],
  [/back in (?:your|their) Life area/gi, 'de vuelta en las vidas'], [/(?:in|from) your Life area/gi, 'de tus vidas'], [/from (?:your opponent's|their) Life area/gi, 'de las vidas del rival'], [/from your Life/gi, 'desde tus vidas'], [/to your opponent's Life/gi, 'a las vidas del rival'],
  // Mazo, mano, descarte y campo
  [/at the top or bottom of (?:your|the) deck/gi, 'arriba o al fondo del mazo'], [/to the top or bottom of the deck/gi, 'arriba o al fondo del mazo'], [/(?:at|to) the bottom of the owner's deck/gi, 'al fondo del mazo de su dueño'], [/(?:at|to) the bottom of your deck/gi, 'al fondo de tu mazo'], [/(?:to the owner's hand or )(?:place it )?(?:at )?the bottom of their deck/gi, 'a la mano de su dueño o al fondo de su mazo'], [/at the bottom of their deck/gi, 'al fondo de su mazo'], [/at the top of your deck/gi, 'arriba de tu mazo'],
  [/from the top of your deck/gi, 'de arriba de tu mazo'], [/from the top of your opponent's deck/gi, 'de arriba del mazo del rival'], [/in any order of the owner's choosing/gi, 'en el orden que elija su dueño'], [/in any order/gi, 'en cualquier orden'], [/any order/gi, 'cualquier orden'],
  [/(?:from|in) your hand (or|and) (trash|deck|field)/gi, 'de tu mano $1 tu $2'], [/from your deck or trash/gi, 'de tu mazo o tu descarte'], [/from your DON deck/gi, 'de tu mazo de DON!!'], [/from their DON deck/gi, 'de su mazo de DON!!'], [/to your DON deck/gi, 'a tu mazo de DON!!'], [/to their DON deck/gi, 'a su mazo de DON!!'], [/your DON deck/gi, 'tu mazo de DON!!'],
  [/from their field/gi, 'de su campo'], [/from your field/gi, 'de tu campo'], [/on your field/gi, 'en tu campo'], [/on their field/gi, 'en su campo'], [/on your opponent's field/gi, 'en el campo del rival'], [/on the field/gi, 'en el campo'], [/leave the field/gi, 'salir del campo'], [/from the field/gi, 'del campo'],
  [/from your opponent's hand/gi, 'de la mano del rival'], [/in your opponent's hand/gi, 'en la mano del rival'], [/from your hands?/gi, 'de tu mano'], [/in your hands?/gi, 'en tu mano'], [/from hand/gi, 'de tu mano'], [/from their hands?/gi, 'de su mano'], [/in their hands?/gi, 'en su mano'], [/to your hand/gi, 'a tu mano'], [/to their hand/gi, 'a su mano'], [/to the owner's hand/gi, 'a la mano de su dueño'], [/their hand/gi, 'su mano'],
  [/from your opponent's trash/gi, 'del descarte del rival'], [/from your trash/gi, 'de tu descarte'], [/in your trash/gi, 'en tu descarte'], [/from their trash/gi, 'de su descarte'], [/from (?:your opponent's) cost area/gi, 'de la zona de coste del rival'], [/from its owner's cost area/gi, 'de la zona de coste de su dueño'], [/to your cost area/gi, 'a tu zona de coste'], [/from your deck/gi, 'de tu mazo'], [/in your deck/gi, 'en tu mazo'], [/to your deck/gi, 'a tu mazo'], [/to their deck/gi, 'a su mazo'], [/their deck/gi, 'su mazo'], [/your deck/gi, 'tu mazo'],
  [/at the bottom of/gi, 'al fondo de'],
]

/** Detalles que siguen a un grupo de cartas. */
const LESS = (w: string) => (/less/i.test(w) ? ' o menos' : /more/i.test(w) ? ' o más' : '')
const QUALS: [RegExp, (...m: string[]) => string][] = [
  [/(with|and) (?:a )?(base )?cost of (\d+) or with a cost of (\d+) or more/gi, (_, w, b, n, m) => `${and(w)}de coste ${b ? 'base ' : ''}${n}, o de ${m} o más`],
  [/(with|and) (?:a )?(base )?cost of (\d+) (to|or) (\d+)/gi, (_, w, b, n, o, m) => `${and(w)}de coste ${b ? 'base ' : ''}${n} ${/to/i.test(o) ? 'a' : 'o'} ${m}`],
  [/(with|and) (?:a )?(base |total )?cost (?:of )?(\d+)( or less| or more)?/gi, (_, w, b, n, l) => `${and(w)}de coste ${kind(b)}${n}${LESS(l ?? '')}`],
  [/\((\d+) power or less\)/gi, (_, n) => `(${n} de poder o menos)`],
  [/(with|and) (\d+) to (\d+) power/gi, (_, w, n, m) => `${and(w)}con ${n} a ${m} de poder`],
  [/(with|and|that has|with a) (?:a )?(base |total )?power of (\d+)( or less| or more)?/gi, (_, w, b, n, l) => `${and(w)}con ${n}${LESS(l ?? '')} de poder ${kind(b)}`.trim()],
  [/(with|and|that has) (\d+)( or less| or more)? (base )?power( or less| or more)?/gi, (_, w, n, l, b, k) => `${and(w)}con ${n}${LESS(l ?? k ?? '')} de poder ${kind(b)}`.trim()],
  [/(with|and) a type including (⟦q\d+⟧)/gi, (_, w, t) => `${and(w)}cuyo tipo incluye ${t}`],
  [/with both the (⟦t\d+⟧) and (⟦t\d+⟧) types/gi, (_, a, b) => `con los tipos ${a} y ${b}`],
  [/with (?:both )?(?:the|a) (⟦[tq]\d+⟧) type/gi, (_, t) => `de tipo ${t}`],
  [/(with|without) the ((?:⟦a\d+⟧(?: or )?)+) attribute/gi, (_, w, t) => `${/out/i.test(w) ? 'sin' : 'con'} el atributo ${t.replace(' or ', ' o ')}`],
  [/(with|without|and) (?:an? )?(⟦k\d+⟧(?: or ⟦k\d+⟧)*)( effects?)?/gi, (m, w, t, e) => (/^and/i.test(w) ? (/^and an? /i.test(m) ? `y con ${t}` : m) : `${/out/i.test(w) ? 'sin' : 'con'} ${e ? 'efecto ' : ''}${t.replace(' or ', ' o ')}`)],
  [/(with|and) no base effect/gi, (_, w) => `${and(w)}sin efecto base`], [/without a Counter/gi, () => 'sin Counter'], [/(with|and) different card names/gi, (_, w) => `${and(w)}con nombres distintos`], [/with a different card name/gi, () => 'con nombre distinto'], [/(with|and) the same card name as the trashed card/gi, (_, w) => `${and(w)}con el mismo nombre que la carta descartada`],
  [/(?:with|that has) (?:a|(\d+) or more|any) DON cards? given/gi, (_, n) => (n ? `con ${n} o más DON!! dados` : 'con algún DON!! dado')],
  [/that (?:is|are) a different color than the returned Character/gi, () => 'de un color distinto al del personaje devuelto'],
  [/that do not have a type including (⟦q\d+⟧)/gi, (_, t) => `cuyo tipo no incluye ${t}`],
  [/that is either (⟦n\d+⟧) or has the (⟦a\d+⟧) attribute/gi, (_, n, a) => `que sea ${n} o tenga el atributo ${a}`],
  [/other than (?:your )?((?:⟦n\d+⟧)(?: or ⟦n\d+⟧)*)/gi, (_, n) => `excepto ${n.replace(' or ', ' o ')}`], [/(?:other than|except) this (Character|card)/gi, (_, c) => (/card/i.test(c) ? 'excepto esta carta' : 'excepto este personaje')],
]
const and = (w: string) => (/^and/i.test(w) ? 'y ' : ''), kind = (b?: string) => (/base/i.test(b ?? '') ? 'base ' : /total/i.test(b ?? '') ? 'total ' : '')

/** Frases, ya con los grupos hechos. N: grupo; F: formula fija; K: palabra clave; {a|b}: segun el numero del ultimo grupo leido. */
const RULES: [string, string][] = [
  ['you and your opponent have', 'entre el rival y tú tenéis'], ['N (?:have|has) an? ([+−]\\d+) Counter', '$1 {tiene|tienen} Counter $2'], ['you may deal (\\d+) damage to your opponent', 'puedes hacer $1 de daño al rival'], ['it gains', 'gana'], ['if it F', 'si $1'], ['if you have activated', 'si has activado'], ['N is T', '$1 es $2'], ['you can only include N F', 'solo puedes incluir $1 $2'], ['you may DON', 'puedes hacer DON'],
  ["N' base power and N's base power become (\\d+)", 'el poder base de $1 y de $2 pasa a ser $3'], ["N and N's base power becomes (\\d+)", 'el poder base de $1 y de $2 pasa a ser $3'], ['N and N gain', '$1 y $2 ganan'], ['give N and N N each', 'VDAR a $1 y a $2 $3 a cada uno'],
  // Condiciones
  ['the number of N', 'el número de $1'], ['if you do(?= ?,)', 'si lo haces'], ['if they do not', 'si no lo hace'], ['if you have', 'si tienes'], ['if you only have', 'si solo tienes'], ["if you (?:don't|do not) have", 'si no tienes'], ['if your opponent has', 'si el rival tiene'], ['if either you or your opponent has', 'si tú o el rival tenéis'], ['if there (?:is|are)', 'si hay'], ['there (?:is|are) no', 'no hay'], ['there (?:is|are)', 'hay'],
  ['you have no', 'no tienes'], ['you have', 'tienes'], ['you only have', 'solo tienes'], ["you (?:don't|do not) have", 'no tienes'], ['your opponent has', 'el rival tiene'], ['unless', 'salvo que'],
  ['N has the T types?', '$1 {tiene|tienen} el tipo $2'], ['the T types?', 'el tipo $1'], ['the T attribute', 'el atributo $1'], ['a type including T', 'un tipo que incluye $1'], ["N's types? includes? T", 'el tipo de $1 incluye $2'], ["N's card name includes T", 'el nombre de $1 incluye $2'], ["N's colors include blue", 'entre los colores de $1 está el azul'], ['N is N', '$1 es $2'], ['is N', 'es $1'], ['the only N F are N', 'los únicos $1 $2 son $3'],
  ['N is multicolored', '$1 es multicolor'], ['multicolored', 'multicolor'], ['N was played', '$1 se ha jugado'], ['N has been KOD', '$1 ha quedado QKO'],
  // Combate y salidas del campo
  ['by your opponent\'s N\'s effects?', 'por el efecto de un $1 del rival'], ["by effects of N", 'por efectos de $1'], ["by N's effects?", 'por el efecto de $1'], ["by your opponent's effects?", 'por efectos del rival'], ['by your effects?', 'por tus efectos'], ['by effects', 'por efectos'], ['by an effect', 'por un efecto'], ['by this effect', 'con este efecto'], ['with this effect', 'con este efecto'], ['by your opponent', 'por el rival'], ['by N', 'por $1'], ['in battle', 'en combate'],
  ['N would be KOD', '$1 {fuera|fueran} a quedar QKO'], ['would be KOD', 'fuera a quedar QKO'], ['would be removed', 'fuera a salir'], ['would be rested', 'fuera a girarse'], ['would', 'fuera a'], ['N cannot be KOD', '$1 no {puede|pueden} quedar QKO'], ['cannot be KOD', 'no puede quedar QKO'], ['N can be KOD', '$1 puede quedar QKO'], ['N cannot be rested', '$1 no se {puede|pueden} girar'], ['N cannot be removed', '$1 no {puede|pueden} salir'], ['N cannot be blocked', '$1 no se puede bloquear'], ['N cannot be played', '$1 no se puede jugar'],
  ['N (?:is|are) KOD', '$1 {queda|quedan} QKO'], ['is KOD', 'queda QKO'], ['or KOD', 'o a quedar QKO'], ['KOD or rested', 'quedar QKO ni girarse'], ['KOD', 'QKO'], ['being KOD', 'quedar QKO'], ['being', ''], ['N (?:is|are) removed', '$1 {sale|salen}'], ['is removed', 'sale'], ['removed', 'salir'],
  ['N (?:will|do) not become active', '$1 no se {enderezará|enderezarán}'], ['N becomes rested', '$1 se {gira|giran}'], ['N (?:is|are) (?:played )?rested', '$1 {está|están} en posición girada'], ['is rested', 'se gira'], ['N (?:is|are) active', '$1 {está|están} en posición activa'], ['is active', 'en posición activa'],
  ['N (?:is|are) returned', '$1 {vuelve|vuelven}'], ['N (?:is|are) trashed', 'se {descarta|descartan} $1'], ['N (?:is|are) added', 'se {añade|añaden} $1'], ['N (?:is|are) placed', '$1 se {pone|ponen}'], ['N (?:is|are) played', 'se {juega|juegan} $1'], ['N is given N', '$1 recibe $2'], ['N is given to N', '$1 se da a $2'], ['N placed', '$1 puesto'], ['N played', '$1 jugado'],
  ['N attacks or is attacked', '$1 ataque o sea atacado'], ['N attacks', '$1 {ataca|atacan}'], ['whenever they attack', 'cada vez que ataquen'], ["N's attack deals damage", 'el ataque de $1 hace daño'], ['you deal damage', 'haces daño'], ['N battles N', '$1 {combate|combaten} con $2'], ['N you battled with', '$1 con el que ha combatido'], ['you would take damage', 'fueras a recibir daño'], ['you take damage', 'recibes daño'], ['you take (\\d+) damage', 'recibes $1 de daño'], ['N deals (\\d+) damage', '$1 hace $2 de daño'], ['deal (\\d+) damage to your opponent', 'haz $1 de daño al rival'], ['F deal (\\d+) damage', '$1 haz $2 de daño'],
  ['N can also attack', '$1 también {puede|pueden} atacar a'], ['N can attack N', '$1 {puede|pueden} atacar a $2'], ['cannot attack N unless', 'no puede atacar a $1 salvo que'], ['N cannot attack any N', '$1 no {puede|pueden} atacar a $2'], ['your opponent cannot attack', 'el rival no puede atacar a'], ['N cannot attack N', '$1 no {puede|pueden} atacar a $2'], ['you cannot attack N', 'no puedes atacar a $1'], ['N cannot attack', '$1 no {puede|pueden} atacar'], ['N can attack', '$1 {puede|pueden} atacar'], ['change the (?:attack target|target of (?:the|that) attack) to', 'cambia el objetivo del ataque a'], ['make N the new target of the attack', 'haz que $1 sea el nuevo objetivo del ataque'],
  // Poder y coste
  ["give N ([+−]\\d+ (?:power|cost))", 'VDAR $2 a $1'], ['give ([+−]\\d+ power)(?: F)? to N', 'VDAR $1 $2 a $3'], ['give N F ([+−]\\d+ (?:power|cost))', 'VDAR $3 a $1 $2'], ['to N or N', 'a $1 o a $2'], ['give N up to (\\d+)', 'VDAR a $1 hasta $2'], ['give N N', 'VDAR a $1 $2'], ['give F ([+−]\\d+ (?:power|cost))', 'VDAR $2 a $1'],
  ["N's base power becomes? the same as (?:the power of )?N(?:'s (?:base )?power)?", 'el poder base de $1 pasa a ser el mismo que el de $2'], ["N'?s? base power becomes? (\\d+)", 'el poder base de $1 pasa a ser $2'], ['the base power of N becomes (\\d+)', 'el poder base de $1 pasa a ser $2'], ['the base power of N and (\\d+) base power becomes (\\d+)', 'el poder base de $1 con $2 de poder base pasa a ser $3'], ['the counter of N F becomes', 'el counter de $1 $2 pasa a ser'], ['the base power of', 'el poder base de'], ['set the base power of N to (\\d+)', 'haz que el poder base de $1 sea $2'], ['set the power of N to (\\d+)', 'haz que el poder de $1 sea $2'], ['set the cost of N to (\\d+)', 'haz que el coste de $1 sea $2'],
  ['the cost of playing N F will be reduced by (\\d+)', 'jugar $1 $2 cuesta $3 menos'], ['the cost will be reduced by (\\d+)', 'cuesta $1 menos'], ['becomes (\\d+)', 'pasa a ser $1'], ['is reduced to (\\d+)', 'se queda en $1'],
  ['N gains?', '$1 {gana|ganan}'], ['gains?', 'gana'], ['an additional ([+−]\\d+) power', '$1 de poder más'], ['([+−]\\d+) power', '$1 de poder'], ['([+−]\\d+) cost', '$1 de coste'], ['([+−]\\d+) Counter', 'Counter $1'], ['(\\d+) base power', '$1 de poder base'], ['(\\d+) power', '$1 de poder'], ["effect of N with a DON", 'efecto de $1 con un DON'],
  // Efectos
  ["N's K effects? (?:is|are) negated", 'se anula el efecto $2 de $1'], ["N's effects? (?:is|are) negated", 'se anula el efecto de $1'], ['N have their effects negated', 'se anulan los efectos de $1'], ['this effect is negated', 'este efecto se anula'], ["your opponent's K effects are negated", 'se anulan los efectos $1 del rival'], ['your K effects are negated', 'se anulan tus efectos $1'], ['K effects are negated', 'se anulan los efectos $1'], ["N's K effect", 'el efecto $2 de $1'], ['the K effect of N', 'el efecto $1 de $2'], ['the effects? of each of N', 'el efecto de $1'], ['the effects? of N', 'el efecto de $1'], ['the effects? of F', 'el efecto de $1'], ['no K effect', 'ningún efecto $1'], ['K effects?', 'efecto $1'], ['using your own effects', 'con tus propios efectos'], ['using N effects', 'con efectos de $1'], ["using N's effect", 'con el efecto de $1'], ['to activate this effect', 'para activar este efecto'],
  ['cannot activate(?: an?| the)? K of any N', 'no puede activar $1 de ningún $2'], ['cannot activate(?: an?| the)?', 'no {puede|pueden} activar'], ['activates?(?: an?| the)? K or', 'activa $1 o'], ['activates an?', 'activa un'], ['according to the rules', 'según las reglas'], ['under the rules of this game', 'según las reglas de este juego'],
  // Pronombres
  ['set (it|them) as active', 'VREADY $1'], ['set N as active', 'VREADY $1'], ['turn N(?: F)? face-(up|down)', 'VTURN $1 $2 face-$3'],
  ['choose a cost', 'elige un coste'], ['choose one', 'elige una opción'], ['choose any number', 'elige cualquier número'], ['the chosen cost', 'el coste elegido'], ['place N back', 'pon $1'], ['shuffle it', 'barájalo'],
  ['your opponent chooses one', 'el rival elige una opción'], ['you win the game instead of losing', 'ganas la partida en vez de perderla'], ['you win the game', 'ganas la partida'], ['you do not lose', 'no pierdes'], ['you lose', 'pierdes'],
]
const LATE: [RegExp, string][] = [
  [/\bafter that\b/gi, 'después'], [/\bhas\b/gi, 'tiene'], [/\bhave\b/gi, 'tienen'], [/\bthat\b/gi, 'que'], [/\bon\b/gi, 'en'], [/\bthe rest\b/gi, 'el resto'], [/\bthe other card\b/gi, 'la otra carta'], [/\bthe other\b/gi, 'al otro'], [/\bif\b/gi, 'si'], [/\bwhen(?:ever)?\b/gi, 'cuando'], [/\bthen\b/gi, 'después'], [/\binstead of\b/gi, 'en vez de'], [/\binstead\b/gi, 'en su lugar'], [/\bfor every\b/gi, 'por cada'], [/\bfor(?= «)/gi, 'por'], [/\bfor each of\b/gi, 'por cada'], [/\bfor each\b/gi, 'por cada'], [/\bper\b/gi, 'por'], [/\beach\b/gi, 'a cada uno'],
  [/\bface-up\b/gi, 'boca arriba'], [/\bface-down\b/gi, 'boca abajo'], [/\bas rested\b|\brested\b/gi, 'en posición girada'], [/\bas active\b|\bactive\b/gi, 'en posición activa'], [/\bor\b/gi, 'o'], [/\band\b/gi, 'y'], [/\buntil\b/gi, 'hasta que'], [/\bso that\b/gi, 'hasta que'], [/\ball of your\b/gi, 'todos tus'], [/\byour opponent's\b/gi, 'del rival'], [/\byour opponent\b/gi, 'el rival'], [/\bthey\b/gi, 'el rival'], [/\bthem\b|\bit\b/gi, 'esas cartas'], [/\bwith\b/gi, 'con'], [/\bany number of\b/gi, 'cualquier número de'], [/\bup to\b/gi, 'hasta'], [/\bto\b/gi, 'a'], [/\bin\b/gi, 'en'], [/\bfrom\b/gi, 'de'], [/\bby\b/gi, 'por'], [/\bof\b/gi, 'de'], [/\byour\b/gi, 'tu'], [/\byou\b/gi, ''], [/\ba\b(?= ⟦)/gi, 'un'], [/\ban\b/gi, 'un'], [/\bhand\b/gi, 'mano'], [/\btrash\b(?= )/gi, 'descarte'], [/\bdeck\b/gi, 'mazo'], [/\bfield\b/gi, 'campo'], [/\beffects?\b/gi, 'efecto'], [/\bdamage\b/gi, 'daño'],
]

/** Imperativos con pronombre detras: llevan tilde. */
const CLITIC: Record<string, string> = { añade: 'añáde', gira: 'gíra', descarta: 'descárta', juega: 'juéga', devuelve: 'devuélve', revela: 'revéla', endereza: 'enderéza', baraja: 'barája', activa: 'actíva', reordena: 'reordéna' }

interface Group { es: string; pl: boolean; fem: boolean }

export function toSpanish(text: string): string {
  const names: string[] = [], groups: Group[] = [], fixed: string[] = []
  const hold = (kind: string, s: string) => `⟦${kind}${names.push(s) - 1}⟧`
  const group = (es: string, pl: boolean, fem: boolean) => `«${groups.push({ es, pl, fem }) - 1}»`, fix = (es: string) => `‹${fixed.push(es) - 1}›`
  let t = text.replace(/’/g, "'").replace(/＜/g, '<').replace(/＞/g, '>').replace(/[-–－−](?=\d)/g, '−').replace(/Charactes/g, 'Characters').replace(/hands until you each/g, 'hand until you each')
    .replace(/\[([^\]]+)\]/g, (_, s: string) => hold(KEYWORD.test(s) ? 'k' : 'n', `[${KEYS[s] ?? s}]`)).replace(/\{[^}]+\}/g, (s) => hold('t', s)).replace(/"[^"]+"/g, (s) => hold('q', s)).replace(/<[^>]+>/g, (s) => hold('a', s))
    .replace(/DON!!/g, 'DON').replace(/K\.O\.'d/g, 'KOD').replace(/K\.O\./g, 'KO').replace(/\byour (\d+) (?=active|Leader)/gi, 'your ')
    .replace(/(your opponent's) (\d+) cost Characters/gi, '$1 Characters with a cost of $2').replace(/((?:⟦t\d+⟧(?: or )?)+ type) rested (?=Characters)/gi, 'rested $1 ').replace(/(⟦t\d+⟧) type or (⟦a\d+⟧) attribute Character card/gi, (_, a, b) => `Character card ¤${fix(`de tipo ${a} o atributo ${b}`)}`)
  for (const [re, es] of FIXED) t = t.replace(re, (...m) => fix(es.replace(/\$(\d)/g, (_, i) => ({ more: 'más', less: 'menos', undefined: '', hand: 'mano', trash: 'descarte', deck: 'mazo', field: 'campo', or: 'o', and: 'y' })[String(m[+i]).toLowerCase()] ?? m[+i]).replace(/ and (?=⟦)/g, ' y ')))
  for (const [re, f] of QUALS) t = t.replace(re, (...m) => { const s = f(...(m as string[])); return s === m[0] ? s : `¤${fix(s)}` })

  // Grupos de cartas
  const adjs = Object.keys(ADJ).join('|'), H = HEADS.map(([h]) => h).join('|'), T = '⟦[nta]\\d+⟧(?:(?:,| or|,? and) ⟦[nta]\\d+⟧)*'
  const NP = new RegExp(`(?:\\b(up to a total of|a total of up to|up to|a total of) )?(?:\\b(\\d+ or more|\\d+ or less|\\d+ or \\d+ or more|\\d+|all|any number|any|each|every|one|none|an|a|no other|no|the|this|these|that|those) )?(total )?(of )?(?:\\b(your opponent's|your|their|its owner's|the opponent's) )?((?:(?:additional|other|${adjs}) )*)(?:(${T}) (?:(?:types?|attribute) )?(${H})|(${T})|(${H}))(?![\\w])((?: ¤‹\\d+›)*)`, 'gi')
  t = t.replace(NP, (m: string, upTo = '', num = '', _total, of, poss = '', adj = '', ty1 = '', h1 = '', ty2 = '', h2 = '', quals = '') => {
    const ty = ty1 || ty2, head = h1 || h2
    if (!head && !/⟦n/.test(ty)) return m
    const lead = /^\s*/.exec(m)![0], [, sg, plu, fem = false] = HEADS.find(([h]) => new RegExp(`^(?:${h})$`, 'i').test(head)) ?? ['', '', '']
    if (/^leader/i.test(head) && !/character|stage/i.test(head) && num === '1' && /^your$/i.test(poss)) num = upTo = of = ''
    const n = num.toLowerCase(), digits = /^\d/.test(n), rival = /opponent/i.test(poss), mine = /^(your|their)$/i.test(poss)
    const many = digits ? n !== '1' : /^(all|any number|these|those)$/.test(n) || (/^(|no other|no|the|a)$/.test(n) && /s$/i.test(head) && n !== 'a')
    const words = adj.trim().toLowerCase().replace('currently given', 'currently_given').split(/\s+/).filter(Boolean).map((a: string) => a.replace('_', ' ')), other = words.includes('other') || n === 'no other', extra = words.includes('additional')
    const listed = (many && n !== 'no' && n !== 'no other') || (!!of && mine && !!n), noun = listed ? plu : sg
    const type = ty && (/⟦n/.test(ty) ? ty : `de ${/⟦a/.test(ty) ? 'atributo' : 'tipo'} ${ty}`).replace(/ or /g, ' o ').replace(/,? and /g, ' y ')
    const body = [noun, head ? '' : type, ...words.filter((a: string) => a in ADJ).map((a: string) => agree(ADJ[a], fem, listed)), extra ? (listed ? 'adicionales' : 'adicional') : '', head ? type : '', rival ? 'del rival' : /owner/i.test(poss) ? 'de su dueño' : '', quals.replace(/¤/g, '').trim()].filter(Boolean).join(' ')
    const o = fem ? 'a' : 'o', art = many ? `l${fem ? 'a' : 'o'}s` : fem ? 'la' : 'el', t_ = /^their$/i.test(poss) ? 'su' : 'tu', tu = other ? (listed ? `${t_}s otr${o}s` : `${t_} otr${o}`) : listed ? `${t_}s` : t_
    const count = n.replace(' or more', ' o más').replace(' or less', ' o menos').replace(' or ', ' o ')
    const det = digits ? (mine ? `${count} de ${tu}` : other ? `otr${o}s ${count}` : count)
      : n === 'all' ? `tod${o}s ${mine ? tu : `l${o}s`}` : n === 'none' ? `ningun${o} de ${mine ? tu : 'los'}` : n === 'no other' ? `ningún otr${o}`.replace('ningún otra', 'ninguna otra') : n === 'no' ? (fem ? 'ninguna' : 'ningún') : n === 'any number' ? `cualquier número de ${mine ? tu : ''}`.trim()
      : n === 'any' ? (of ? `cualquiera de ${mine ? tu : art}` : fem ? 'cualquier' : 'cualquier') : n === 'each' || n === 'every' ? (of ? `cada un${o} de ${mine ? tu : art}` : 'cada') : n === 'one' ? (of ? `un${o} de ${mine ? tu : 'los'}` : fem ? 'una' : 'un') : n === 'a' || n === 'an' ? (other ? `otr${o}` : fem ? 'una' : 'un')
      : n === 'this' ? (fem ? 'esta' : 'este') : n === 'these' ? `est${o}s` : n === 'that' ? (fem ? 'esa' : 'ese') : n === 'those' ? `es${o}s` : mine ? tu : n === 'the' || rival || /owner/i.test(poss) ? art : other ? `otr${o}${many ? 's' : ''}` : ''
    const max = /up to/i.test(upTo) ? (/total/i.test(upTo) ? 'hasta un total de ' : 'hasta ') : upTo ? 'un total de ' : ''
    const loose = of && !n ? 'of ' : ''
    const plural = many && !(head === '' && !digits)
    return `${lead}${loose}${group(`${max}${det ? `${det} ` : ''}${body}`, plural, fem || !head)}`
  }).replace(/¤/g, '')

  // Frases y verbos
  const expand = (p: string) => p.replace(/^N(?= )/, '(«\\d+»(?: ‹\\d+›)*)').replace(/\bN(?!\w)/g, '(«\\d+»)').replace(/\bY\b/g, '(«\\d+»|⟦n\\d+⟧)').replace(/\bF\b/g, '(‹\\d+›)').replace(/\bK\b/g, '((?:⟦k\\d+⟧(?:(?:,| or| and) )?)+)').replace(/\bT\b/g, '((?:⟦[tqa]\\d+⟧(?:(?: or| and) )?)+)')
  const plural = (s: string) => groups[Number(/\d+/.exec(s)?.[0])]?.pl
  for (const [p, es] of RULES) t = t.replace(new RegExp(`(?<![\\wáéíóúñ])(?:${expand(p)})(?!\\w)`, 'gi'), (...m) => {
    const at = m.findIndex((x) => typeof x === 'number'), args = m.slice(1, at) as (string | undefined)[], before = /«\d+»[^«]*$/.exec((m[at + 1] as string).slice(0, m[at] as number))?.[0], first = args.find((a) => a?.startsWith('«')) ?? before
    return es.replace(/\$(\d)/g, (_, i) => args[+i - 1] ?? '').replace(/\{([^|]+)\|([^}]+)\}/g, (_, a, b) => (first && plural(first) ? b : a)).replace(/ or (?=⟦|$)/g, ' o ')
  })
  t = t.replace(/\bVDAR\b/g, 'give').replace(/\bVREADY\b/g, 'READY').replace(/\bVADD\b/g, 'add').replace(/\bVTURN\b/g, 'TURN')
  // "You may A and B: C": en el coste, todos los verbos van en infinitivo.
  let before = ''
  t = t.split(/(?<=[:.]) /).map((s) => {
    const cost = /^\W*(?:⟦k\d+⟧[ /]*)*(?:\([^)]*\) ?)?you (?:may|can)\b.*:$/i.test(s)
    s = s.replace(new RegExp(`\\b(your opponent|they|«\\d+»)(?: (may|can|cannot|must))? (${VERB})(?:e?s)?\\b`, 'gi'), (m, who: string, modal = '', v: string) => {
      const [, , inf, third] = verb(v), w = who.startsWith('«') ? who : 'el rival'
      if (!modal && who.startsWith('«')) return m
      const pl = who.startsWith('«') && plural(who)
      return modal ? `${w} ${/cannot/i.test(modal) ? 'no ' : ''}${/must/i.test(modal) ? 'debe' : pl ? 'pueden' : 'puede'} ${inf}` : `${w} ${third}`
    })
    s = s.replace(new RegExp(`(\\byou (?:may|can) [^,]* and) (${VERB})\\b(?! (?:it|them)\\b)`, 'gi'), (_, a: string, v: string) => `${a} ${verb(v)[2]}`)
    s = s.replace(new RegExp(`\\byou (may|can|cannot) (${VERB})\\b`, 'gi'), (_, m: string, v: string) => `${/not/i.test(m) ? 'no ' : ''}puedes ${verb(v)[2]}`)
    s = s.replace(new RegExp(`\\byou (${VERB})\\b`, 'gi'), (_, v: string) => ({ play: 'juegas', draw: 'robas', activate: 'activas' })[v.toLowerCase()] ?? `${verb(v)[3]}s`).replace(/\byou may have\b/gi, 'puedes tener')
    // "It" es lo ultimo nombrado.
    s = s.replace(new RegExp(`(?<!\\w)(${VERB})(s|es)? (it|them)(?!\\w)`, 'gi'), (_, v: string, third: string, o: string, at: number) => {
      const last = groups[Number(/.*«(\d+)»/.exec(before + s.slice(0, at))?.[1])], it = (last && !last.fem ? 'lo' : 'la') + (/them/i.test(o) ? 's' : ''), [, imp, inf] = verb(v)
      return /^KO$/i.test(v) ? `déja${it} QKO` : third ? `${it} ${verb(v)[3]}` : cost ? inf + it : (CLITIC[imp] ?? imp) + it
    })
    before += s
    s = s.replace(new RegExp(`\\b(${VERB})s\\b`, 'g'), (_, v: string) => verb(v)[3])
    return s.replace(new RegExp(`(?<!\\w)(${VERB})(?!\\w)`, 'gi'), (_, v: string) => verb(v)[cost ? 2 : 1])
  }).join(' ')
  for (const [re, es] of LATE) t = t.replace(re, es)

  t = t.replace(/«(\d+)»/g, (_, i) => groups[i].es)
  for (let i = 0; i < 3; i++) t = t.replace(/‹(\d+)›/g, (_, j) => fixed[j])
  t = t.replace(/ {2,}/g, ' ').replace(/ (?=[.,:;)])/g, '').replace(/(?<=[.):])(?=⟦k)/g, ' ').replace(/\ba el\b/g, 'al').replace(/\bde el\b/g, 'del').replace(/\bo (?=hoj|ot)/g, 'u ').replace(/\ba al otro\b/g, 'al otro')
  t = t.replace(/\b(tienes|tiene|hay) (?=ning)/g, 'no $1 ')
  t = t.replace(/((?:^|[.:•)\n(]) ?(?:⟦k\d+⟧[ /]*)*)([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase())
  return t.replace(/⟦\w(\d+)⟧/g, (_, i) => names[i]).replace(/⟦\w(\d+)⟧/g, (_, i) => names[i]).replace(/\bQ?KO\b/g, 'K.O.').replace(/\bDON\b(?!!)/g, 'DON!!').replace(/K\.O\.\./g, 'K.O.')
}
