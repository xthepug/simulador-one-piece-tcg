import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MAX_LEVEL, type Profile, adaptiveAction, learn, levelNow } from '../engine/adaptive.ts'
import { botAction } from '../engine/bot.ts'
import { Game, autoAction } from '../engine/engine.ts'
import { type Mode, summarize } from '../engine/stats.ts'
import { type Action, type Inst, type PlayerId, type State, baseId } from '../engine/types.ts'
import { matCss } from './mats.ts'
import { saveMatch } from './matches.ts'
import { Settings, summonsOn } from './Settings.tsx'
import { type Landing, Summon } from './Summon.tsx'
import { cleanName } from '../engine/view.ts'
import { useLang } from './lang.tsx'
import { savedName, startNames } from './names.ts'
import { OPTIONS, STATUS, describe } from './texts.ts'

const TITLES: Record<State['prompt']['kind'], string> = {
  mulligan: '¿Te quedas con esta mano?', main: 'Tu turno', choose: 'Elige objetivo', replace: 'Campo lleno: descarta un personaje',
  option: 'Elige una opción', don: 'Elige qué DON!! devuelves', order: 'Elige la siguiente carta que va al fondo', block: '¿Bloqueas?', counter: '¿Usas counters?', trigger: '¿Activas el trigger?', over: 'Fin de la partida',
}

/** Jugadas del bot cuya carta queda a la vista. */
const PUBLIC = ['play', 'activate', 'attack', 'block', 'counter']
const BOT_DELAY = 800
/** Lo que sigue a la vista la flecha una vez resuelto el ataque: lo justo para que termine de dibujarse (.35 s). */
const ARROW_MS = 450

const ORDER = { bottom: TITLES.order, top: 'Elige la siguiente carta, de arriba abajo', life: 'Ordena tu vida, de arriba abajo', either: 'Reparte las cartas: arriba o al fondo del mazo' }

/** Tapete de cada color de lider, en web/tapetes. */
const MAT: Record<string, string> = { Red: 'shanks', Green: 'zoro', Blue: 'luffy-nubes', Purple: 'yamato', Black: 'barbanegra', Yellow: 'atardecer' }

const STAR = ['SuperRare', 'SecretRare']
const face = (i: Inst) => i.art ?? i.id

/** Partida contra otra persona: el servidor manda el estado y las jugadas posibles. */
export interface Online { game: Game; me: PlayerId; names: readonly string[]; legal: Action[]; last?: Action; warning: string; send: (a: Action) => void; rename: (name: string) => void }

/** Nombre al lado del tapete; al pulsarlo se cambia. */
function Name({ name, onSave }: { name: string; onSave: (n: string) => void }) {
  const [editing, setEditing] = useState(false), cancel = useRef(false)
  if (editing) return <input className="name-tag" autoFocus aria-label="Nombre del jugador" defaultValue={name} maxLength={20} onFocus={(e) => { cancel.current = false; e.target.select() }}
    onKeyDown={(e) => { if (e.key === 'Escape') cancel.current = true; if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur() }} onBlur={(e) => { setEditing(false); if (!cancel.current && e.target.value.trim() !== name) onSave(e.target.value) }} />
  return <button className="name-tag" title="Cambiar nombre" aria-label={`${name}: cambiar nombre`} onClick={() => setEditing(true)}>{name}</button>
}

/** "profile": lo que el bot adaptativo sabe de ti; sin el, juega el sencillo. "record": lo que falta para guardar la partida en las estadisticas. */
export function Board({ initial, bot, profile, online, record, onLearn, onExit }: { initial: Game; record: { mode: Mode; decks: [string, string]; lists: (string[] | undefined)[]; id?: string }; bot?: PlayerId; profile?: Profile; online?: Online; onLearn?: (p: Profile) => void; onExit: () => void | false }) {
  const [game, setGame] = useState(initial)
  const [history, setHistory] = useState<State[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [hide, setHide] = useState(false)
  const [picked, setPicked] = useState<number[]>([])
  const [trash, setTrash] = useState<PlayerId | null>(null)
  const [giving, setGiving] = useState(false) // DON!! elegido, a falta de a quien darselo
  const [peek, setPeek] = useState(false) // aparta la ventana para ver el tablero
  const [accepted, setAccepted] = useState(false) // ha dicho que si a un efecto defensivo, a falta de elegir con que
  const { lang, tabs, tr } = useLang()
  const log = useRef<HTMLOListElement>(null), mat = useRef<HTMLDivElement>(null)
  const [arrow, setArrow] = useState<{ d: string; foe: boolean } | null>(null) // flecha del ataque en curso
  const [summons, setSummons] = useState<Landing[]>([]), logged = useRef(initial.s.log.length) // cartas SR que estan entrando
  // "rival": el jugador al que no controlas, si lo hay. "low": el que se sienta abajo.
  const rival = online ? ((1 - online.me) as PlayerId) : bot, low: PlayerId = online?.me ?? 0, high = (1 - low) as PlayerId, seatOf = (p: PlayerId) => (p === low ? 0 : 1)
  const [local, setLocal] = useState(() => startNames(bot !== undefined)), [alias, setAlias] = useState('') // "alias": como ves tu al rival online; solo cambia tu pantalla
  const real = online?.names ?? local, names = alias ? real.map((n, p) => (p === rival ? alias : n)) : real, player = (p: PlayerId) => names[p]
  const { s } = game, thinking = s.prompt.player === rival && s.prompt.kind !== 'over'
  // Mientras decide el bot no se ensena que le preguntan ni se puede pulsar nada.
  const pr: State['prompt'] = thinking ? { kind: 'counter', player: rival! } : s.prompt, legal = thinking ? [] : online?.legal ?? game.legal()
  const task = s.stack.at(-1)
  const empty: Action | undefined = pr.kind === 'choose' && (pr.cancel || !pr.min) ? { type: 'choose', uids: [] } : undefined
  // Efecto de una carta en juego del defensor (estilo Chaka & Pell) que todavia no ha empezado: primero se pregunta si lo usa.
  const reacting = !!s.battle && pr.player !== s.active && task?.t === 'effect' && !task.did && task.confirmed === undefined && 'src' in pr && s.cards[pr.src].zone === 'field'
  const decline: Action | undefined = pr.kind === 'don' && pr.cancel ? { type: 'don', from: null } : pr.kind === 'choose' && pr.from.length ? empty : undefined
  const offer = reacting && !accepted && !!decline

  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight) }, [s.log.length])

  /** Flecha entre dos cartas segun donde estan ahora en pantalla; se queda en el borde del objetivo para no taparlo. */
  const aim = (from: number, to: number) => {
    const [m, a, b] = [mat.current, ...[from, to].map((u) => mat.current?.querySelector(`[data-uid="${u}"]`))].map((e) => e?.getBoundingClientRect())
    if (!m || !a || !b) return
    const x1 = a.x + a.width / 2 - m.x, y1 = a.y + a.height / 2 - m.y, x2 = b.x + b.width / 2 - m.x, y2 = b.y + b.height / 2 - m.y, len = Math.hypot(x2 - x1, y2 - y1), k = 1 - Math.min(b.width, b.height) * 0.42 / len
    setArrow({ d: `M${x1} ${y1}L${x1 + (x2 - x1) * k} ${y1 + (y2 - y1) * k}`, foe: s.cards[from].owner !== low })
  }
  // Mientras dura el combate sigue al objetivo, que cambia si alguien bloquea.
  useLayoutEffect(() => {
    if (!s.battle) return
    const { attacker, target } = s.battle, place = () => aim(attacker, target)
    place(); addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [game])
  // Aparte del efecto anterior: si dependiera de "game", cada jugada nueva alargaria la espera.
  const fighting = !!s.battle
  useEffect(() => { if (arrow && !fighting) { const t = setTimeout(() => setArrow(null), ARROW_MS); return () => clearTimeout(t) } }, [arrow, fighting])

  const show = (g: Game) => {
    const p = g.s.prompt
    setGame(g); setSelected(null); setPicked([]); setTrash(null); setPeek(false); setGiving(false); setAccepted(false)
    if (p.player !== rival && ('src' in p || p.kind === 'trigger')) setPreview(face(g.s.cards[p.kind === 'trigger' ? p.uid : p.src]))
  }
  // Ha llegado una jugada del servidor. Se apunta la flecha antes de repintar, con las cartas todavia en su sitio.
  if (online && online.game !== game) {
    const { last } = online, more = giving && online.legal.some((a) => a.type === 'attachDon')
    if (last?.type === 'attack') aim(last.uid, last.target)
    show(online.game); setGiving(more)
    if (last && 'uid' in last && last.uid !== null && s.cards[last.uid].owner === rival) setPreview((old) => { const i = online.game.s.cards[last.uid as number]; return i.id !== '?' ? face(i) : old })
  }
  const act = (a: Action) => {
    if (online) return online.send(a)
    const g = game.clone().apply(a)
    for (let next; g.s.prompt.player !== bot && (next = autoAction(g));) g.apply(next)
    if (!thinking) setHistory([...history, s])
    if (a.type === 'attack') aim(a.uid, a.target)
    show(g)
    if (giving && g.legal().some((x) => x.type === 'attachDon')) setGiving(true)
    if (thinking && PUBLIC.includes(a.type) && 'uid' in a && a.uid !== null) setPreview(face(s.cards[a.uid]))
  }
  useEffect(() => {
    if (!thinking || online || summons.length) return
    const t = setTimeout(() => act(profile ? adaptiveAction(game, profile) : botAction(game)), BOT_DELAY)
    return () => clearTimeout(t)
  }, [game, summons.length])
  // Las SR que acaban de entrar en juego se anuncian en grande antes de posarse en su sitio.
  useLayoutEffect(() => {
    const news = s.log.slice(logged.current).filter((l) => l.e === 'Deploy' && STAR.includes(game.db[l.src!].rarity ?? '')), m = mat.current!.getBoundingClientRect(), used: number[] = []
    logged.current = s.log.length
    if (!news.length || !summonsOn() || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const found = news.flatMap((l): Landing[] => {
      const { chars, stage } = s.players[l.p], uid = [stage, ...chars].findLast((u) => u !== null && s.cards[u].id === l.src && !used.includes(u)), r = uid != null && mat.current!.querySelector(`[data-uid="${uid}"]`)?.getBoundingClientRect()
      if (uid == null || !r) return []
      used.push(uid)
      return [{ uid, id: face(s.cards[uid]), x: r.x + r.width / 2 - m.x - m.width / 2, y: r.y + r.height / 2 - m.y - m.height / 2, k: Math.max(r.width, r.height) / (m.height * 0.56) }]
    })
    if (found.length) setSummons((q) => [...q, ...found])
  }, [game])
  // Siempre desde el perfil del principio: deshacer el final y volver a acabar no cuenta dos veces.
  useEffect(() => { if (bot !== undefined && profile && s.winner !== null) onLearn?.(learn(profile, game, bot)) }, [s.winner])
  const [start] = useState(() => ({ at: Date.now(), id: record.id ?? [...crypto.getRandomValues(new Uint32Array(3))].map((n) => n.toString(36)).join('') })), [unsaved, setUnsaved] = useState(false)
  const end = useMemo(() => Date.now(), [s.winner])
  const store = (g: Game, at: number) => {
    const ms = initial.s.turn ? undefined : at - start.at // si se recargo a medias no se sabe cuanto duro
    saveMatch(summarize(g, { id: start.id, at, ms, mode: record.mode, decks: record.decks, lists: record.lists, names: real, bot })).then(() => setUnsaved(false), () => setUnsaved(true))
  }
  const begun = useRef(false); if (s.turn) begun.current = true
  /** Salir sin acabar la deja como abandonada, tambien si se habia deshecho el final. */
  const abandon = () => { if (s.winner === null && (online || begun.current)) store(game.clone().concede(online?.me ?? (bot === undefined ? s.active : 0)), Date.now()) }
  // Online, recargar vuelve a la partida; en este PC la pierde.
  useEffect(() => { if (online) return; addEventListener('pagehide', abandon); return () => removeEventListener('pagehide', abandon) })
  const exit = () => { if (onExit() !== false) abandon() }
  // Si se deshace el final y se vuelve a acabar, o se cambia un nombre despues, sustituye a la anterior: el id es el mismo.
  useEffect(() => { if (s.winner !== null) store(game, end) }, [s.winner, ...real])
  const undo = () => { show(new Game(game.db, history.at(-1)!)); setHistory(history.slice(0, -1)) }

  /** Accion inmediata al pulsar una carta, si solo puede significar una cosa. */
  const direct = (uid: number): Action | undefined => {
    if (offer) return undefined
    if (giving) return legal.find((a) => a.type === 'attachDon' && a.uid === uid)
    if (pr.kind === 'main') return selected === null ? undefined : legal.find((a) => a.type === 'attack' && a.uid === selected && a.target === uid)
    if (pr.kind === 'choose') return pr.max === 1 && pr.from.includes(uid) ? { type: 'choose', uids: [uid] } : undefined
    if (pr.kind === 'don') return legal.find((a) => a.type === 'don' && a.from === uid)
    return legal.find((a) => (a.type === 'block' || a.type === 'counter' || a.type === 'replace' || a.type === 'order') && a.uid === uid)
  }
  const own = (uid: number) => legal.filter((a) => (a.type === 'play' || a.type === 'activate' || a.type === 'attachDon' || a.type === 'attack') && a.uid === uid)
  const click = (uid: number, hidden: boolean) => {
    if (!hidden) setPreview(face(s.cards[uid]))
    const a = direct(uid)
    if (a) act(a)
    else if (offer) return
    else if (pr.kind === 'choose') { if (picked.includes(uid)) setPicked(picked.filter((u) => u !== uid)); else if (pr.from.includes(uid) && picked.length < pr.max) setPicked([...picked, uid]) }
    else if (giving) setGiving(false)
    else setSelected(own(uid).length && selected !== uid ? uid : null)
  }

  const card = (uid: number, secret = false) => {
    const i = s.cards[uid], hidden = secret || i.id === '?', c = game.card(uid), field = i.zone === 'field', target = !!direct(uid) || (!offer && pr.kind === 'choose' && pr.from.includes(uid)), usable = !giving && pr.kind === 'main' && own(uid).length > 0
    const inBattle = s.battle && (s.battle.attacker === uid || s.battle.target === uid)
    const power = field && c.type !== 'Stage' ? game.power(uid) : null, cost = c.type === 'Leader' ? 0 : game.cost(uid), marked = selected === uid || picked.includes(uid)
    const status = field ? [...new Set(i.mods.map((m) => STATUS[m.k]).filter(Boolean))] : []
    const label = hidden ? 'Carta oculta' : `${c.name}${power !== null ? `, ${power} de poder` : ''}${i.rested ? ', girada' : ''}${i.don ? `, ${i.don} DON!!` : ''}${status.length ? `, ${status.join(', ')}` : ''}`
    return (
      <button key={uid} data-uid={uid} aria-label={label} aria-pressed={marked} disabled={hidden && !target}
        className={`card ${field ? 'on-field' : ''} ${i.rested ? 'rested' : ''} ${target ? 'target' : ''} ${usable ? 'usable' : ''} ${marked ? 'selected' : ''} ${inBattle ? 'battle' : ''} ${summons.some((x) => x.uid === uid) ? 'landing' : ''}`}
        onClick={() => click(uid, hidden)} onMouseEnter={() => !hidden && setPreview(face(i))} onFocus={() => !hidden && setPreview(face(i))}>
        {i.don > 0 && <span className="given" aria-hidden="true">{Array.from({ length: i.don }, (_, k) => <img key={k} src="/img/don" alt="" draggable={false} style={{ '--k': k + 1, '--of': i.don } as CSSProperties} />)}</span>}
        <img className="face" src={hidden ? '/img/back' : `/img/${face(i)}_small`} alt={hidden ? '' : c.name} draggable={false} />
        {power !== null && <span className={`power ${power > c.power ? 'up' : power < c.power ? 'down' : ''}`}>{power}</span>}
        {!hidden && c.type !== 'Leader' && cost !== c.cost && <span className="cost">{cost}</span>}
        {status.length > 0 && <span className="status">{status.join(' · ')}</span>}
        {i.don > 0 && <span className="don">+{i.don}</span>}
      </button>
    )
  }

  /** DON!! de la zona de coste. Pulsar uno activo sirve para darlo; al devolver DON!!, pulsar uno lo elige. */
  const dons = (p: PlayerId, kind: 'active' | 'rested') => {
    const n = s.players[p].don[kind], word = kind === 'active' ? 'activo' : 'girado'
    const back = !offer && pr.kind === 'don' && pr.player === p ? legal.find((a) => a.type === 'don' && a.from === kind) : undefined
    const give = kind === 'active' && p === pr.player && legal.some((a) => a.type === 'attachDon')
    return Array.from({ length: n }, (_, k) => (
      <button key={`${kind}${k}`} className={`don-card ${kind} ${back ? 'target' : ''} ${give ? 'can-give' : ''} ${giving && give && k === n - 1 ? 'selected' : ''}`} disabled={!back && !give}
        aria-label={`DON!! ${word} ${k + 1} de ${n}${give ? ': dar a una carta' : back ? ': devolver' : ''}`} onClick={() => { if (back) act(back); else { setSelected(null); setGiving(!giving) } }}>
        <img src="/img/don" alt="" draggable={false} />
      </button>
    ))
  }
  /** Monton boca abajo, mas grueso cuantas mas cartas tenga. */
  const pile = (label: string, n: number, back: string, zone: string) => (
    <div className={`zone ${zone}`} role="img" aria-label={`${label}: ${n} cartas`}>
      {n > 0 && <span className="stack" style={{ '--n': Math.min(5, Math.ceil(n / 8)) } as CSSProperties}><img src={`/img/${back}`} alt="" draggable={false} /></span>}
      <span className="tag">{label} <b>{n}</b></span>
    </div>
  )

  const side = (p: PlayerId) => {
    const x = s.players[p], hidden = pr.kind !== 'over' && (p === rival || (hide && p !== pr.player)), top = x.trash[0]
    return (
      <section className={`side p${seatOf(p)} ${s.active === p ? 'active' : ''}`} aria-label={player(p)} style={{ '--mat': matCss(MAT[game.card(x.leader).colors[0]] ?? MAT.Black) } as CSSProperties}>
        <div className="field">
          <Name name={player(p)} onSave={(raw) => { const n = cleanName(raw); if (!online) setLocal(local.map((x, i) => (i === p ? n || startNames(bot !== undefined)[p] : x))); else if (p === low) online.rename(n || savedName()); else setAlias(n) }} />
          <div className="zone life" role="group" aria-label={`Vidas: ${x.life.length}`}>
            {x.life.map((u, k) => ({ u, k })).reverse().map(({ u, k }) => s.cards[u].faceUp
              ? <button key={u} className="life-card" aria-label={`Vida ${k + 1} desde arriba: ${game.card(u).name}`} onClick={() => setPreview(face(s.cards[u]))} onMouseEnter={() => setPreview(face(s.cards[u]))}><img src={`/img/${face(s.cards[u])}_small`} alt="" draggable={false} /></button>
              : <span key={u} className="life-card"><img src="/img/back" alt="" draggable={false} /></span>)}
            <span className="tag">Vidas <b>{x.life.length}</b></span>
          </div>
          <div className="zone chars">{x.chars.length ? x.chars.map((u) => card(u)) : <span className="hint">Personajes</span>}</div>
          {pile('Mazo', x.deck.length, 'back', 'deck')}
          {pile('Mazo DON!!', x.don.deck, 'donback', 'don-deck')}
          <div className="zone cost-area" role="group" aria-label={`DON!!: ${x.don.active} activos y ${x.don.rested} girados`}>
            <div className="dons">{dons(p, 'active')}</div><div className="dons spent">{dons(p, 'rested')}</div>
            <span className="tag">DON!! <b>{x.don.active}</b> / {x.don.active + x.don.rested}</span>
          </div>
          <div className="zone leader">{card(x.leader)}</div>
          <div className="zone stage">{x.stage !== null ? card(x.stage) : <span className="hint">Escenario</span>}</div>
          <button className="zone trash" disabled={!x.trash.length} aria-label={`Ver descarte, ${x.trash.length} cartas`} onClick={() => { setTrash(trash === p ? null : p); setPeek(false) }}>
            {top !== undefined && <span className="stack" style={{ '--n': Math.min(4, Math.ceil(x.trash.length / 6)) } as CSSProperties}><img src={`/img/${face(s.cards[top])}_small`} alt="" draggable={false} /></span>}
            <span className="tag">Descarte <b>{x.trash.length}</b></span>
          </button>
        </div>
        <div className={`hand-row ${p === rival ? '' : 'mine'}`}>
          <div className="row hand">{x.hand.map((u) => card(u, hidden))}</div>
          {p !== rival && <div className="notice-slot" aria-live="polite">{p === seat && !asking && controls}</div>}
        </div>
      </section>
    )
  }

  const count = (t: Action['type'], uid?: number) => legal.find((a) => a.type === t && (uid === undefined || ('uid' in a && a.uid === uid)))
  const btn = (text: string, a: Action | undefined, primary = false) => a && <button className={primary ? 'primary' : ''} onClick={() => act(a)}>{text}</button>
  const src = 'src' in pr ? game.card(pr.src) : pr.kind === 'trigger' ? game.card(pr.uid) : null
  const shown = preview, level = profile && bot !== undefined ? levelNow(game, bot, profile) / MAX_LEVEL : undefined
  const info = shown ? game.db[baseId(shown)] : null
  const given = task?.t === 'effect' && !!task.don
  const uses = legal.filter((a) => a.type === 'activate' && a.uid === selected)
  const toPlay = pr.kind === 'main' && selected !== null ? count('play', selected) : undefined
  const options = pr.kind === 'option' && <>
    {pr.labels.map((l, i) => <button key={l} className={pr.what === 'confirm' ? 'primary' : ''} onClick={() => act({ type: 'option', i })}>{pr.what === 'restDon' ? `${l} DON!!` : OPTIONS[l] ?? l}</button>)}
    {pr.cancel && btn('No usarlo', { type: 'option', i: -1 })}
  </>
  /** Pregunta que sale junto a la mano: jugar la carta elegida, bloquear o usar un efecto defensivo. */
  const notice = toPlay ? <><p><b>¿Jugar {game.card(selected!).name}?</b> {game.cost(selected!) > 0 ? `Gira ${game.cost(selected!)} DON!!.` : 'Es gratis.'}</p>{btn('Jugar', toPlay, true)}<button onClick={() => setSelected(null)}>Cancelar</button></>
    : pr.kind === 'block' ? <><p><b>¿Bloqueas?</b> {game.card(s.battle!.attacker).name} ataca a {game.card(s.battle!.target).name}.</p>{legal.map((a) => a.type === 'block' && a.uid !== null && <button key={a.uid} className="primary" onClick={() => act(a)}>Bloquear con {game.card(a.uid).name}</button>)}{btn('No bloquear', count('block'))}</>
    : reacting && options ? <><p><b>¿Usar {src!.name}?</b></p>{options}</>
    : offer ? <><p><b>¿Usar {src!.name}?</b> {game.card(s.battle!.attacker).name} ataca a {game.card(s.battle!.target).name}.</p><button className="primary" onClick={() => setAccepted(true)}>Usar efecto</button>{btn('No usarlo', decline)}</>
    : null
  // Cartas que no estan a la vista en el tablero: las miradas, y las elegibles del descarte o de la vida.
  const off = (u: number) => !['field', 'hand'].includes(s.cards[u].zone)
  const offBoard = pr.kind === 'over' || thinking || offer ? [] : pr.kind === 'choose' ? (pr.from.length && !pr.from.some(off) ? [] : [...new Set([...s.look, ...pr.from.filter(off)])]) : s.look
  const window_ = trash !== null ? { title: `Descarte de ${player(trash)}, la más reciente primero`, uids: s.players[trash].trash }
    : offBoard.length ? { title: pr.kind === 'order' ? ORDER[pr.to] : pr.kind === 'choose' && s.cards[offBoard[0]].zone === 'trash' ? 'Cartas del descarte' : s.cards[offBoard[0]].zone === 'life' ? 'Cartas de la vida' : 'Cartas del mazo', uids: offBoard } : null

  const seat = thinking ? null : pr.player === rival ? low : pr.player, asking = !!window_ && trash === null
  const title = thinking ? `${player(rival!)} está pensando…` : pr.kind === 'over' ? `Gana ${player(s.winner!)} (${s.reason})` : pr.kind === 'order' ? ORDER[pr.to] : pr.kind === 'option' && pr.what !== 'choice' ? (pr.what === 'cost' ? 'Declara un coste' : pr.what === 'restDon' ? '¿Cuántos DON!! giras? El resto serán cartas' : '¿Usas este efecto?') : pr.kind === 'choose' && !pr.from.length ? 'No hay nada que elegir' : TITLES[pr.kind]
  /** Botones de la decision en curso. Van junto a la mano de quien decide o, si hay que mirar cartas, en esa misma ventana. */
  const controls = <div className={`ask ${pr.kind === 'main' && !notice ? 'calm' : ''}`}>{notice ?? <>
    {pr.kind !== 'main' && title !== window_?.title && <p><b>{title}</b></p>}
    {pr.kind === 'mulligan' && <>{btn('Me la quedo', legal[0], true)}{btn('Cambiar mano', legal[1])}</>}
    {pr.kind === 'trigger' && <>{btn('Activar', legal[0], true)}{btn('A la mano', legal[1])}</>}
    {pr.kind === 'counter' && btn('Resolver combate', count('pass'), true)}
    {options}
    {pr.kind === 'don' && pr.from.map((f) => <button key={f} onClick={() => act({ type: 'don', from: f })}>{f === 'rested' ? 'Uno girado' : f === 'active' ? 'Uno activo' : `El de ${game.card(f).name}`}</button>)}
    {pr.kind === 'don' && pr.cancel && btn(given ? 'No devolver más' : 'Cancelar', { type: 'don', from: null })}
    {pr.kind === 'choose' && pr.max > 1 && <button className="primary" disabled={!picked.length || !game.allowed({ type: 'choose', uids: picked })} onClick={() => act({ type: 'choose', uids: picked })}>Confirmar ({picked.length})</button>}
    {pr.kind === 'choose' && btn(!pr.from.length ? 'Continuar' : pr.min ? 'Cancelar' : 'No elegir ninguna', empty)}
    {pr.kind === 'order' && btn(pr.to === 'either' ? 'Dejar el resto arriba' : 'Dejar este orden', count('orderAny'), true)}
    {pr.kind === 'main' && selected !== null && <>
      {uses.map((a, i) => <button key={i} className="primary" onClick={() => act(a)}>{uses.length > 1 ? `Usar efecto ${i + 1}` : 'Usar efecto'}</button>)}
      {btn('Dar 1 DON!!', count('attachDon', selected))}
    </>}
    {pr.kind === 'main' && btn('Terminar turno', count('endTurn'))}
    {pr.kind === 'over' && <button className="primary" onClick={exit}>Nueva partida</button>}
  </>}</div>

  return (
    <div className="table">
      <div className="mat" ref={mat}>{side(high)}{side(low)}
        {summons[0] && <Summon key={summons[0].uid} card={game.db[baseId(summons[0].id)]} at={summons[0]} onEnd={() => setSummons((q) => q.slice(1))} />}
        {arrow && <svg key={arrow.d} className={`arrow ${arrow.foe ? 'foe' : ''}`} aria-hidden="true">
          <marker id="arrow-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0 0L10 5L0 10L2.5 5z" /></marker>
          <path className="edge" d={arrow.d} /><path className="shaft" d={arrow.d} pathLength={1} markerEnd="url(#arrow-head)" />
        </svg>}
        {window_ && (
          <div className={`overlay ${peek ? 'peek' : ''}`} role="dialog" aria-label={window_.title}>
            <header><h2>{window_.title}</h2><button onClick={() => (trash !== null ? setTrash(null) : setPeek(!peek))}>{trash !== null ? 'Cerrar' : peek ? 'Ver cartas' : 'Ver tablero'}</button></header>
            {!peek && <div className="cards">{window_.uids.map((u) => <div key={u} className="pick">{card(u)}
              {trash === null && pr.kind === 'order' && pr.to === 'either' && <>{btn('Arriba', { type: 'order', uid: u, top: true })}{btn('Al fondo', { type: 'order', uid: u, top: false })}</>}
            </div>)}</div>}
            {asking && controls}
          </div>
        )}
      </div>
      <aside>
        <div className="prompt" aria-live="polite">
          <p className={`who p${seatOf(pr.kind === 'over' ? s.winner! : pr.player)}`}>{pr.kind === 'over' ? 'Resultado' : player(pr.player)} · turno {s.turn}</p>
          <h2>{title}</h2>
          {src && <p>{src.name}{pr.kind === 'choose' && pr.from.length > 0 && `: elige ${pr.min === pr.max ? pr.max : `hasta ${pr.max}`}`}{pr.kind === 'don' && pr.left <= 10 && !(pr.cancel && given) && `: ${pr.left === 1 ? 'queda 1' : `quedan ${pr.left}`}`}</p>}
          {unsaved && <p role="status" className="error">Esta partida no se ha podido guardar en las estadísticas.</p>}
          {online?.warning && <p role="status" className="error">{online.warning}</p>}
          {level !== undefined && <p className="level">Nivel del bot <meter min={0} max={1} value={level}>{Math.round(level * 100)} %</meter></p>}
          {s.battle && <p>{game.card(s.battle.attacker).name} {game.power(s.battle.attacker)} contra {game.card(s.battle.target).name} {game.power(s.battle.target)}</p>}
          {giving ? <p className="empty">Pulsa el líder o el personaje que recibe el DON!!.</p>
            : pr.kind === 'main' && (selected === null ? <p className="empty">Pulsa una carta resaltada, o un DON!! para darlo.</p> : count('attack', selected) && <p className="empty">Para atacar, pulsa un objetivo resaltado.</p>)}
        </div>
        <div className="preview">
          {info ? <>
            <img key={shown} src={`/img/${shown}`} alt={`${info.name}, sin imagen`} />
            <div className="card-side">
              {tabs}
              <div className="card-text">
                <h3>{info.name}</h3><p className="meta">{info.id} · {info.type === 'Leader' ? `Vida ${info.life}` : `Coste ${info.cost}`}{info.power ? ` · ${info.power}` : ''}{info.counter ? ` · Counter ${info.counter}` : ''}</p>
                <p lang={info.text ? lang : 'es'}>{info.text ? tr(info.text) : 'Sin efecto.'}</p>{info.trigger && <p lang={lang} className="trigger">{tr(info.trigger)}</p>}
              </div>
            </div>
          </> : <p className="empty">Pasa por encima de una carta para verla.</p>}
        </div>
        <ol className="log" ref={log}>{s.log.map((l, i) => { const t = describe(game.db, l, names); return t && <li key={i} className={l.e === 'StartTurn' ? 'turn' : `p${seatOf(l.p)}`}>{t}</li> })}</ol>
        <div className="tools">
          {!online && <button onClick={undo} disabled={!history.length}>Deshacer</button>}
          {rival === undefined && <button onClick={() => setHide(!hide)} aria-pressed={hide}>{hide ? 'Mostrar manos' : 'Ocultar mano rival'}</button>}
          <Settings />
          <button onClick={exit}>Salir</button>
        </div>
      </aside>
    </div>
  )
}
