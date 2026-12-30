// Estadisticas de jugadores y de mazos, y sugerencias para cada mazo. Cuantas mas partidas hay, mas apartados salen.
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { type Advice, CARD_PLAYED, PLAYED, ROLES, advise, composition, inHand } from '../engine/advice.ts'
import { type Match, type Metric, type Mode, type Rate, type Row, abandoned, cardIn, cardUse, flip, group, mean, rate, rowsOf, streaks, trend } from '../engine/stats.ts'
import { type CardDb, type Deck, baseId } from '../engine/types.ts'
import type { Entry } from './decks.ts'
import { loadMatches } from './matches.ts'
import { COLOR, TYPE } from './texts.ts'

const MODE: Record<Mode, string> = { adaptativo: 'Bot adaptativo', sencillo: 'Bot sencillo', yo: 'Controlando a los dos', online: 'Online' }
const REASON: Record<string, string> = { 'sin vidas': 'Golpe final', 'mazo vacio': 'Mazo vacío', 'efecto de carta': 'Efecto de una carta' }
/** Partidas que hacen falta para cada apartado: con menos, el dato enganaria. */
const NEEDS = { records: 2, trend: 5, cards: 3, best: PLAYED }
const LOCKED: [number, string][] = [[NEEDS.records, 'récords'], [NEEDS.cards, 'cartas más usadas'], [NEEDS.trend, 'evolución'], [NEEDS.best, 'cartas con las que más ganas']]

const METRICS: Metric[] = [
  { label: 'Turnos de la partida', num: (r) => r.m.turns }, { label: 'Duración', num: (r) => r.m.ms ?? 0, den: (r) => (r.m.ms ? 1 : 0), as: 'min' },
  { label: 'Ataques', num: (r) => r.me.attacks }, { label: 'Ataques por turno', num: (r) => r.me.attacks, den: (r) => r.me.turns }, { label: 'Ataques al líder', num: (r) => r.me.leaderAttacks, den: (r) => r.me.attacks, as: '%' },
  { label: 'Ataques que impactan', num: (r) => r.me.hits, den: (r) => r.me.attacks, as: '%' }, { label: 'Vidas quitadas al rival', num: (r) => r.me.damage }, { label: 'Vidas al terminar', num: (r) => r.me.life }, { label: 'Vidas añadidas', num: (r) => r.me.heals },
  { label: 'K.O. a cartas rivales', num: (r) => r.me.kos }, { label: 'Bloqueos', num: (r) => r.me.blocks }, { label: 'Counters', num: (r) => r.me.counters }, { label: 'Poder de los counters de personaje', num: (r) => r.me.counterPower },
  { label: 'Personajes y escenarios jugados', num: (r) => r.me.deploys }, { label: 'Eventos activados', num: (r) => r.me.events }, { label: 'Efectos activados', num: (r) => r.me.effects }, { label: 'Triggers usados', num: (r) => r.me.triggers },
  { label: 'DON!! dados', num: (r) => r.me.don }, { label: 'Cartas robadas con efectos', num: (r) => r.me.draws },
]

const dec = new Intl.NumberFormat('es', { maximumFractionDigits: 1 }), day = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }), pct = (k: number) => `${Math.round(k * 100)} %`
const show = (v: number | undefined, as?: Metric['as']) => (v === undefined ? '–' : as === '%' ? pct(v) : as === 'min' ? clock(v) : dec.format(v >= 100 ? Math.round(v) : v))
const clock = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const games = (n: number) => `${n} ${n === 1 ? 'partida' : 'partidas'}`

/** Filas con partidas, victorias y barra de porcentaje. */
function Rates({ head, rows }: { head: string; rows: [ReactNode, Rate, string?][] }) {
  const some = rows.filter(([, r]) => r.n)
  return some.length ? (
    <table className="rates">
      <thead><tr><th scope="col">{head}</th><th scope="col">Ganadas</th><th scope="col">Victorias</th></tr></thead>
      <tbody>{some.map(([label, { n, wins }, key], i) => <tr key={key ?? i}><th scope="row">{label}</th><td>{wins} de {n}</td><td><span className="bar"><i style={{ width: `${(wins / n) * 100}%` }} /></span>{pct(wins / n)}</td></tr>)}</tbody>
    </table>
  ) : null
}
const Box = ({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) => <section className={`box ${wide ? 'wide' : ''}`}><h3>{title}</h3>{children}</section>

/** Porcentaje de victorias de las ultimas 10 partidas en cada momento. */
function Trend({ rows }: { rows: Row[] }) {
  const v = trend(rows), W = 600, H = 150, x = (i: number) => (i / (v.length - 1)) * W, y = (k: number) => 6 + (1 - k) * (H - 12)
  return (
    <figure className="trend">
      <div className="axis" aria-hidden="true"><span>100 %</span><span>50 %</span><span>0 %</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Victorias en las últimas 10 partidas de cada momento: empieza en ${pct(v[0])} y ahora va por ${pct(v.at(-1)!)}`}>
        {[0, .5, 1].map((k) => <line key={k} x1="0" x2={W} y1={y(k)} y2={y(k)} />)}
        <polyline points={v.map((k, i) => `${x(i)},${y(k)}`).join(' ')} />
      </svg>
      <figcaption>Porcentaje de victorias en las últimas 10 partidas de cada momento. Ahora: <b>{pct(v.at(-1)!)}</b></figcaption>
    </figure>
  )
}

function Detail({ rows, left, by, db }: { rows: Row[]; left: number; by: 'player' | 'deck'; db: CardDb }) {
  const { n, wins } = rate(rows), run = streaks(rows), won = rows.filter((r) => r.won), lost = rows.filter((r) => !r.won), when = (f: (r: Row) => boolean | undefined) => rate(rows.filter(f)), leader = (id: string) => db[id]?.name ?? id
  const rates = (key: (r: Row) => string) => group(rows, key).map(([k, l]): [string, Rate, string] => [k, rate(l), k])
  const cards = useMemo(() => cardUse(rows), [rows]), proven = cards.filter((c) => c.n >= CARD_PLAYED).sort((a, b) => b.wins / b.n - a.wins / a.n || b.n - a.n)
  const max = (label: string, num: (r: Row) => number, list: Row[], unit: (v: number) => string = String, low = false) => {
    const best = list.reduce<Row | undefined>((a, r) => (!a || (low ? num(r) < num(a) : num(r) > num(a)) ? r : a), undefined)
    return best && num(best) > 0 && <li key={label}><span>{label}</span><b>{unit(num(best))}</b><small>contra {best.foe.name}, {day.format(best.m.at)}</small></li>
  }
  const locked = LOCKED.filter(([need]) => n < need), card = (c: (typeof cards)[number], extra: string) => (
    <li key={c.id}><img src={`/img/${c.id}_small`} alt="" loading="lazy" /><span>{db[c.id]?.name ?? c.id}<small>{c.id}</small></span><b>{extra}</b></li>
  )
  return (
    <>
      <div className="tiles">
        <p><b>{n}</b>{n === 1 ? 'partida' : 'partidas'}</p><p><b>{pct(wins / n)}</b>de victorias</p><p><b>{wins} – {n - wins}</b>ganadas – perdidas</p>{left > 0 && <p><b>{left}</b>{left === 1 ? 'abandonada' : 'abandonadas'}</p>}
        <p><b>{Math.abs(run.now)}</b>{run.now > 0 ? (run.now === 1 ? 'victoria seguida' : 'victorias seguidas') : run.now === -1 ? 'derrota seguida' : 'derrotas seguidas'}, ahora</p><p><b>{run.best}</b>mejor racha</p>
        {rows.some((r) => r.m.ms) && <p><b>{dec.format(rows.reduce((t, r) => t + (r.m.ms ?? 0), 0) / 3_600_000)} h</b>jugadas</p>}
      </div>
      {locked.length > 0 && <p className="empty">Juega más para desbloquear: {locked.map(([need, what]) => `${what} (${need - n === 1 ? 'falta 1' : `faltan ${need - n}`})`).join(', ')}.</p>}
      <div className="boxes">
        <Box title="Cuándo ganas">
          <Rates head="Situación" rows={[['Empezando', when((r) => r.first)], ['Yendo segundo', when((r) => !r.first)], ['Quedándose la mano', when((r) => !r.me.redraw)], ['Cambiando la mano', when((r) => r.me.redraw)], ['Haciendo el primer daño', when((r) => r.hit)], ['Recibiendo el primer daño', when((r) => r.hit === false)],
            ['Partidas cortas (hasta 8 turnos)', when((r) => r.m.turns <= 8)], ['Medias (9 a 14)', when((r) => r.m.turns > 8 && r.m.turns <= 14)], ['Largas (15 o más)', when((r) => r.m.turns > 14)]]} />
        </Box>
        <Box title="Cómo acaban">
          <table><thead><tr><th scope="col">Final</th><th scope="col">Ganadas</th><th scope="col">Perdidas</th></tr></thead>
            <tbody>{group(rows, (r) => r.m.reason).map(([k, l]) => <tr key={k}><th scope="row">{REASON[k] ?? k}</th><td>{rate(l).wins}</td><td>{l.length - rate(l).wins}</td></tr>)}</tbody></table>
          <Rates head="Modo" rows={rates((r) => MODE[r.m.mode] ?? r.m.mode)} />
        </Box>
        {by === 'player' ? <Box title="Con cada mazo"><Rates head="Mazo" rows={rates((r) => r.me.deck || `Mazo de ${leader(r.me.leader)}`)} /></Box> : <Box title="Quién lo juega"><Rates head="Jugador" rows={rates((r) => r.me.name)} /></Box>}
        <Box title="Contra cada líder"><Rates head="Líder rival" rows={group(rows, (r) => r.foe.leader).map(([id, l]) => [<>{leader(id)} <small>{id}</small></>, rate(l), id])} /></Box>
        <Box title="Contra cada rival"><Rates head="Rival" rows={rates((r) => r.foe.name)} /></Box>
        {n >= NEEDS.records && <Box title="Récords">
          <ul className="records">{[
            max('Victoria más rápida', (r) => r.m.turns, won, (v) => `${v} turnos`, true), max('Partida más larga', (r) => r.m.turns, rows, (v) => `${v} turnos`), max('Ataque más fuerte', (r) => r.me.top, rows), max('Más ataques', (r) => r.me.attacks, rows), max('Más K.O.', (r) => r.me.kos, rows),
            max('Más counters', (r) => r.me.counters, rows), max('Más bloqueos', (r) => r.me.blocks, rows), max('Más cartas jugadas', (r) => r.me.deploys + r.me.events, rows), max('Victoria con más vidas', (r) => r.me.life, won, (v) => (v === 1 ? '1 vida' : `${v} vidas`)),
          ]}{run.worst > 1 && <li><span>Peor racha</span><b>{run.worst} derrotas</b></li>}</ul>
        </Box>}
        {n >= NEEDS.trend && <Box title="Evolución" wide><Trend rows={rows} /></Box>}
        <Box title="Medias por partida" wide>
          <table className="means"><thead><tr><th scope="col">Dato</th><th scope="col">Media</th><th scope="col">Al ganar</th><th scope="col">Al perder</th><th scope="col">Tus rivales</th></tr></thead>
            <tbody>{METRICS.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td><b>{show(mean(rows, x), x.as)}</b></td><td>{show(mean(won, x), x.as)}</td><td>{show(mean(lost, x), x.as)}</td><td>{show(mean(rows.map(flip), x), x.as)}</td></tr>)}</tbody></table>
        </Box>
        {n >= NEEDS.cards && <Box title="Cartas más usadas"><ul className="used">{cards.slice(0, 12).map((c) => card(c, `${c.uses} ${c.uses === 1 ? 'vez' : 'veces'}`))}</ul></Box>}
        {n >= NEEDS.best && proven.length > 0 && <Box title="Cartas con las que más ganas"><p className="empty">Solo las usadas en {CARD_PLAYED} partidas o más. Tu media es {pct(wins / n)}.</p><ul className="used">{proven.slice(0, 12).map((c) => card(c, `${pct(c.wins / c.n)} de ${c.n}`))}</ul></Box>}
      </div>
    </>
  )
}

/** Las ultimas partidas, tambien las abandonadas. */
function Recent({ rows, by, db }: { rows: Row[]; by: 'player' | 'deck'; db: CardDb }) {
  const leader = (id: string) => db[id]?.name ?? id
  return (
    <Box title="Últimas partidas" wide>
      <div className="scroll"><table><thead><tr>{['Fecha', 'Resultado', by === 'player' ? 'Mazo' : 'Jugador', 'Rival', 'Modo', 'Turnos', 'Duración'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.slice(-30).reverse().map((r) => <tr key={`${r.m.id}${r.me === r.m.sides[0]}`}><td>{day.format(r.m.at)}</td>
          {abandoned(r) ? <td>Abandonada{r.m.mode !== 'yo' && <small> por {(r.won ? r.foe : r.me).name}</small>}</td> : <td className={r.won ? 'won' : 'lost'}>{r.won ? 'Victoria' : 'Derrota'}</td>}
          <td>{by === 'player' ? r.me.deck || `Mazo de ${leader(r.me.leader)}` : r.me.name}</td><td>{r.foe.name} <small>{leader(r.foe.leader)}</small></td><td>{MODE[r.m.mode] ?? r.m.mode}</td><td>{r.m.turns}</td><td>{r.m.ms ? clock(r.m.ms) : '–'}</td></tr>)}</tbody></table></div>
    </Box>
  )
}

/** De que esta hecho un mazo y como rinde cada una de sus cartas. */
function DeckInfo({ deck, db, rows }: { deck: Deck; db: CardDb; rows: Row[] }) {
  const c = useMemo(() => composition(deck, db), [deck, db]), top = Math.max(1, ...c.curve), listed = rows.some((r) => r.me.main)
  const copies = new Map<string, number>(); for (const k of deck.main) copies.set(baseId(k), (copies.get(baseId(k)) ?? 0) + 1)
  const parts = (l: [string, number][], name: Record<string, string> = {}) => l.map(([k, n]) => <li key={k}><span>{name[k] ?? k}</span><b>{n}</b></li>)
  return (
    <div className="boxes">
      <Box title="Curva de coste">
        <div className="curve" role="img" aria-label={`Cartas por coste: ${c.curve.map((n, i) => `${i === 10 ? '10 o más' : i}: ${n}`).join(', ')}`}>{c.curve.map((n, i) => <span key={i}><b>{n || ''}</b><i style={{ height: `${(n / top) * 110}px` }} />{i === 10 ? '10+' : i}</span>)}</div>
        <ul className="records"><li><span>Coste medio</span><b>{dec.format(c.avgCost)}</b></li><li><span>Poder medio de los personajes</span><b>{Math.round(c.avgPower)}</b></li><li><span>Counter total de los personajes</span><b>{c.counterPower}</b></li></ul>
      </Box>
      <Box title="Reparto">
        <ul className="records">{parts(c.kinds, TYPE)}</ul>
        <h4>Colores</h4><ul className="records">{parts(c.colors, COLOR)}</ul>
        <h4>Tipos más repetidos</h4><ul className="records">{parts(c.types.slice(0, 6))}</ul>
        {c.attributes.length > 0 && <><h4>Atributos</h4><ul className="records">{parts(c.attributes)}</ul></>}
      </Box>
      <Box title="Qué lleva el mazo" wide>
        <p className="empty">Una carta puede contar en varias filas. «En la mano inicial» es la probabilidad de empezar con al menos una, sin contar el cambio de mano.</p>
        <table className="roles"><thead><tr><th scope="col">Cartas</th><th scope="col">Cantidad</th><th scope="col">En la mano inicial</th><th scope="col">Cuáles</th></tr></thead>
          <tbody>{c.roles.map(({ role, n, names }) => <tr key={role} className={n ? '' : 'zero'}><th scope="row">{ROLES[role][0]}</th><td><b>{n}</b></td><td>{n ? pct(inHand(n, c.n)) : '–'}</td><td><small>{names.length > 6 ? <details><summary>{names.length} cartas distintas</summary>{names.join(', ')}</details> : names.join(', ')}</small></td></tr>)}</tbody></table>
      </Box>
      {listed && <Box title="Carta a carta" wide>
        <p className="empty">De cada carta solo cuentan las partidas en las que ya iba en el mazo.</p>
        <div className="scroll"><table className="means"><thead><tr>{['Carta', 'Copias', 'Partidas en el mazo', 'Veces usada', 'Por partida', 'Partidas en que la usas', 'Ganas al usarla'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{[...copies].map(([id, k]) => ({ id, k, ...cardIn(rows, id) })).sort((a, b) => b.uses - a.uses).map(({ id, k, had, used, uses }) => <tr key={id}><th scope="row">{db[id]?.name ?? id} <small>{id}</small></th><td>{k}</td><td>{had.n}</td><td>{uses}</td><td>{had.n ? dec.format(uses / had.n) : '–'}</td><td>{had.n ? pct(used.n / had.n) : '–'}</td><td>{used.n ? `${pct(used.wins / used.n)} (${used.wins} de ${used.n})` : '–'}</td></tr>)}</tbody></table></div>
      </Box>}
    </div>
  )
}

const KIND = { falta: 'Le falta', sobra: 'Le sobra', juego: 'Según tus partidas', bien: 'Va bien' }
function Tips({ deck, db, rows }: { deck: Deck; db: CardDb; rows: Row[] }) {
  const { tips, cuts, fits } = useMemo(() => advise(deck, db, rows), [deck, db, rows])
  const cards = (l: Advice['fits']) => <ul className="picks">{l.map((p) => <li key={p.id}><a href={`/img/${p.id}`} target="_blank" rel="noreferrer" title="Ver la carta en grande"><img src={`/img/${p.id}_small`} alt="" loading="lazy" /></a><span><b>{db[p.id].name}</b><small>{p.id}{p.have > 0 && ` · llevas ${p.have}`}</small><small>{p.why}</small></span></li>)}</ul>
  return (
    <>
      <p className="empty">Son orientativas: salen de lo que dice cada carta y de tus partidas, no de los mazos que ganan torneos. {rows.length < PLAYED && `Con ${PLAYED} partidas jugadas con este mazo tendrán en cuenta tus resultados (llevas ${rows.length}).`}</p>
      <div className="boxes">
        {(['juego', 'falta', 'sobra'] as const).map((k) => { const l = tips.filter((t) => t.kind === k); return l.length > 0 && <Box key={k} title={KIND[k]} wide>{l.map((t) => <div key={t.text} className="tip"><p>{t.text}</p>{!!t.picks?.length && <><h4>Podrías meter</h4>{cards(t.picks)}</>}</div>)}</Box> })}
        {cuts.length > 0 && <Box title="Podrías quitar" wide>{cards(cuts)}</Box>}
        <Box title="Otras cartas que encajan" wide>{cards(fits)}</Box>
        {tips.some((t) => t.kind === 'bien') && <Box title={KIND.bien} wide><ul className="good">{tips.filter((t) => t.kind === 'bien').map((t) => <li key={t.text}>{t.text}</li>)}</ul></Box>}
      </div>
    </>
  )
}

const TABS = { player: 'Jugadores', deck: 'Mazos', tips: 'Sugerencias' }
export function Stats({ db, decks, onExit }: { db: CardDb; decks: Entry[]; onExit: () => void }) {
  const [list, setList] = useState<Match[]>(), [error, setError] = useState('')
  const [by, setBy] = useState<keyof typeof TABS>('player'), [mode, setMode] = useState<Mode | ''>(''), [bots, setBots] = useState(false), [pick, setPick] = useState('')
  useEffect(() => { loadMatches().then(setList, (e: Error) => setError(e.message)) }, [])
  const groups = useMemo(() => {
    const rows = rowsOf(list ?? []).filter((r) => (bots || !r.me.bot) && (!mode || r.m.mode === mode))
    if (by === 'player') return group(rows, (r) => r.me.name)
    // Tus mazos salen aunque no los hayas jugado. Del rival online no se sabe el mazo.
    const played = group(rows.filter((r) => r.me.deck), (r) => r.me.deck), rest = decks.filter((d) => d.own && db[baseId(d.deck.leader)] && !played.some(([k]) => k === d.title)).map((d): [string, Row[]] => [d.title, []])
    return [...played, ...rest].filter(([k]) => by === 'deck' || decks.some((d) => d.title === k))
  }, [list, by, mode, bots, db, decks])
  const [name, every] = groups.find(([k]) => k === pick) ?? groups[0] ?? [], rows = useMemo(() => every?.filter((r) => !abandoned(r)), [every]), deck = decks.find((d) => d.title === name)?.deck
  return (
    <div className="stats">
      <header>
        <h1>Estadísticas</h1>
        <div className="tabs">{(Object.keys(TABS) as (keyof typeof TABS)[]).map((k) => <button key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{TABS[k]}</button>)}</div>
        <select aria-label="Modo de juego" value={mode} onChange={(e) => setMode(e.target.value as Mode | '')}><option value="">Todos los modos</option>{Object.entries(MODE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <label><input type="checkbox" checked={bots} onChange={(e) => setBots(e.target.checked)} />Contar también al bot</label>
        <button onClick={onExit}>Volver</button>
      </header>
      {error ? <p role="alert" className="error">{error}</p> : !list ? <p className="empty">Cargando…</p> : !rows ? <p className="none">{by !== 'player' ? 'Todavía no hay mazos. Crea uno en el editor o termina una partida.' : list.length ? 'No hay partidas con esos filtros.' : 'Todavía no hay partidas. Termina una y aquí verás tus datos; cuantas más juegues, más apartados saldrán.'}</p> : <div className="split">
        <nav aria-label={by === 'player' ? 'Jugadores' : 'Mazos'}>{groups.map(([k, l]) => { const { n, wins } = rate(l.filter((r) => !abandoned(r))); return <button key={k} aria-pressed={k === name} onClick={() => setPick(k)}><span>{k}</span><small>{n ? `${games(n)} · ${pct(wins / n)}` : l.length ? 'Solo abandonadas' : 'Sin partidas'}</small></button> })}</nav>
        <main key={`${by}${name}`}><h2>{name}</h2>
          {by === 'tips' ? <Tips deck={deck!} db={db} rows={rows} /> : <>
            {by === 'deck' && (deck ? <DeckInfo deck={deck} db={db} rows={rows} /> : <p className="empty">Este mazo ya no está en tu lista (lo has borrado o cambiado de nombre), así que solo quedan los datos de sus partidas.</p>)}
            {by === 'deck' && <h2>En partida</h2>}
            {rows.length ? <Detail rows={rows} left={every!.length - rows.length} by={by} db={db} /> : <p className="empty">{every!.length ? `Hay ${games(every!.length)} sin terminar. ` : ''}Termina una y aquí verás cómo rinde.</p>}
            {every!.length > 0 && <Recent rows={every!} by={by} db={db} />}
          </>}
        </main>
      </div>}
    </div>
  )
}
