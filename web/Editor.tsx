import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import reviewed from '../data/revisadas.json'
import { readList, sortIds, toDeck, writeList } from '../engine/decklist.ts'
import { deckErrors, unsupported } from '../engine/engine.ts'
import { type Card, type CardDb, baseId } from '../engine/types.ts'
import { artName, artsOf } from './arts.ts'
import { type Entry, type Saved, deleteDeck, saveDeck, simDecks } from './decks.ts'
import { useLang } from './lang.tsx'
import { COLOR, TYPE } from './texts.ts'

const REVIEWED = new Set<string>(reviewed), PAGE = 120
const NO_FILTER = { text: '', type: '', color: '', cost: '', counter: '', set: '', match: true, playable: true }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** "leader" y las claves de "count" llevan el arte elegido: OP01-016 u OP01-016_p1. */
interface Draft { name: string; saved: string | null; leader: string; count: Record<string, number> }
const EMPTY: Draft = { name: '', saved: null, leader: '', count: {} }
const fromEntry = (e: Entry): Draft => {
  const count: Record<string, number> = {}
  for (const id of e.deck.main) count[id] = (count[id] ?? 0) + 1
  return { name: e.own ? e.name : `${e.name} copia`, saved: e.own ? e.name : null, leader: e.deck.leader, count }
}
const content = (d: Draft) => JSON.stringify([d.name.trim(), d.leader, Object.entries(d.count).sort()])

export function Editor({ db, decks, onChange, onExit }: { db: CardDb; decks: Entry[]; onChange: () => Promise<void>; onExit: () => void }) {
  const [draft, setDraft] = useState(EMPTY)
  const [clean, setClean] = useState(content(EMPTY)) // el mazo tal como se abrio o guardo
  const [filter, setFilter] = useState(NO_FILTER)
  const [limit, setLimit] = useState(PAGE)
  const [shown, setShown] = useState<string | null>(null)
  const [last, setLast] = useState('') // ultima carta pulsada: se ensenan sus artes
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [ask, setAsk] = useState<{ text: string; yes: string; run: () => void } | null>(null)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)
  const { lang, tabs, tr } = useLang()
  const grid = useRef<HTMLDivElement>(null)
  const { leader, count } = draft, total = Object.values(count).reduce((a, n) => a + n, 0), dirty = content(draft) !== clean

  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', stop); return () => removeEventListener('beforeunload', stop)
  }, [dirty])

  const cards = useMemo(() => Object.values(db).map((c) => ({ c, why: unsupported(c), text: plain(`${c.name} ${c.id} ${(c.types ?? []).join(' ')} ${c.text ?? ''} ${c.trigger ?? ''}`) })), [db])
  const why = useMemo(() => new Map(cards.map((x) => [x.c.id, x.why])), [cards])
  const sets = useMemo(() => [...new Set(cards.map((x) => x.c.id.split('-')[0]))].sort(), [cards])

  // Sin lider se ensenan los lideres: es lo primero que hay que elegir.
  const type = filter.type || (leader ? '' : 'Leader'), query = useDeferredValue(filter.text)
  const found = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean), l = db[baseId(leader)]
    return cards.filter(({ c, why: w, text }) => (type ? c.type === type : c.type !== 'Leader') && (!filter.playable || !w.length) && (!filter.color || c.colors.includes(filter.color))
      && (!filter.match || !l || c.type === 'Leader' || c.colors.some((x) => l.colors.includes(x))) && (!filter.set || c.id.startsWith(`${filter.set}-`))
      && (!filter.cost || (filter.cost === '10' ? (c.cost ?? -1) >= 10 : c.cost === Number(filter.cost))) && (!filter.counter || c.counter === Number(filter.counter))
      && words.every((q) => text.includes(q))).map((x) => x.c)
  }, [cards, db, leader, type, query, filter])
  const set = (f: Partial<typeof NO_FILTER>) => { setFilter({ ...filter, ...f }); setLimit(PAGE); grid.current?.scrollTo(0, 0) }

  const change = (id: string, n: number) => {
    setMessage(null)
    const next = { ...count, [id]: Math.max(0, (count[id] ?? 0) + n) }
    if (!next[id]) delete next[id]
    setDraft({ ...draft, count: next })
  }
  const copies = (id: string) => artsIn(id).reduce((n, k) => n + count[k], 0), artsIn = (id: string) => Object.keys(count).filter((k) => baseId(k) === id)
  /** "stay": cambiar solo el arte del lider no quita los filtros. */
  const pick = (c: Card, key = c.id, stay = false) => {
    setShown(key); setLast(c.id)
    const swap = artsIn(c.id).filter((k) => k !== key).sort((a, b) => count[b] - count[a])[0]
    if (c.type === 'Leader') { setMessage(null); setDraft({ ...draft, leader: key }); if (!stay) set({ type: '', text: '', color: '', cost: '', counter: '', set: '' }) }
    else if (copies(c.id) < 4 || /any number of this card/.test(c.text ?? '')) change(key, 1)
    else if (swap) {
      const { [swap]: n, ...rest } = count
      setDraft({ ...draft, count: { ...rest, ...(n > 1 && { [swap]: n - 1 }), [key]: (count[key] ?? 0) + 1 } }); setMessage({ text: `Ya llevabas 4: una copia de ${c.name} cambia a este arte.` })
    }
    else setMessage({ text: `Ya llevas 4 copias de ${c.name}.`, error: true })
  }
  const open = (d: Draft, isSaved = true) => { setDraft(d); setClean(isSaved ? content(d) : ''); setMessage(null); setFilter(NO_FILTER); setLimit(PAGE); setShown(d.leader || null); setLast(baseId(d.leader)) }
  /** Pide confirmacion solo si se perderian cambios. */
  const guard = (run: () => void) => (dirty && (leader || total) ? setAsk({ text: 'Hay cambios sin guardar. ¿Los descartas?', yes: 'Descartar cambios', run }) : run())

  const errors = useMemo(() => deckErrors(toDeck(leader, count), db), [leader, count, db])
  const unreviewed = [...new Set([leader, ...Object.keys(count)].map(baseId))].filter((id) => id && !REVIEWED.has(id) && !why.get(id)?.length).length

  /** "OP01-001: aún no automatizada (detalle)" → "Nami (OP01-001): el simulador aún no conoce su efecto". */
  const readable = (e: string) => e.replace(/^((?:OP|ST|EB|PRB)\d\d-\d{3}|P-\d{3})/, (id) => `${db[id].name} (${id})`).replace(/aún no automatizada \(.*\)$/, 'el simulador aún no conoce su efecto')

  const own = decks.filter((d) => d.own), name = draft.name.trim()
  const store = async () => {
    setSaving(true)
    try {
      await saveDeck(name, writeList(leader, count, db))
      // Lo que se cambie mientras se guarda sigue contando como sin guardar.
      setDraft((d) => ({ ...d, saved: name })); setClean(content({ ...draft, name })); await onChange()
      setMessage({ text: errors.length ? 'Guardado como borrador: aún no se puede jugar.' : 'Mazo guardado. Ya puedes jugarlo.' })
    } catch (e) { setMessage({ text: (e as Error).message, error: true }) } finally { setSaving(false) }
  }
  const save = () => {
    if (!name) return setMessage({ text: 'Ponle un nombre al mazo.', error: true })
    // Windows no distingue mayusculas en los nombres de archivo.
    const clash = own.find((d) => d.name.toLowerCase() === name.toLowerCase() && d.name !== draft.saved)
    if (clash) setAsk({ text: `Ya existe un mazo llamado "${clash.name}". ¿Lo reemplazas?`, yes: 'Reemplazar', run: store })
    else store()
  }
  const remove = () => setAsk({ text: `¿Borrar "${draft.saved}"?`, yes: 'Borrar', run: async () => {
    try { await deleteDeck(draft.saved!); await onChange(); open(EMPTY); setMessage({ text: 'Mazo borrado. Queda una copia en data/mazos/papelera.' }) } catch (e) { setMessage({ text: (e as Error).message, error: true }) }
  } })
  const copy = async () => {
    // Sin los artes: OPTCGSim puede no tenerlos.
    const plainCount: Record<string, number> = {}; for (const [k, n] of Object.entries(count)) plainCount[baseId(k)] = (plainCount[baseId(k)] ?? 0) + n
    try { await navigator.clipboard.writeText(writeList(baseId(leader), plainCount, db)); setMessage({ text: 'Lista copiada. Puedes pegarla en OPTCGSim.' }) } catch { setMessage({ text: 'El navegador no ha dejado copiar.', error: true }) }
  }

  const cardOf = (key: string) => db[baseId(key)], info = shown ? cardOf(shown) : null, infoWhy = info ? why.get(info.id)! : []
  // Al buscar, cada arte sale como una carta mas, detras del normal.
  const tiles = found.flatMap((c) => (query.trim() ? artsOf(c.id) : [c.id]).map((key) => ({ c, key }))), lastArts = last ? artsOf(last) : []
  const ids = sortIds(Object.keys(count), db), curve = Array.from({ length: 11 }, (_, i) => ids.reduce((n, id) => (Math.min(cardOf(id).cost ?? 0, 10) === i ? n + count[id] : n), 0)), top = Math.max(1, ...curve)
  const byType = (t: string) => ids.filter((id) => cardOf(id).type === t).reduce((n, id) => n + count[id], 0)

  return (
    <div className="editor">
      <section className="catalog" aria-label="Cartas">
        <div className="filters">
          <input type="search" placeholder="Nombre, código, tipo o texto" aria-label="Buscar cartas" value={filter.text} onChange={(e) => set({ text: e.target.value })} />
          <select aria-label="Clase" value={type} onChange={(e) => set({ type: e.target.value })}>
            <option value="" disabled={!leader}>Todas las clases</option>{Object.entries(TYPE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <select aria-label="Color" value={filter.color} onChange={(e) => set({ color: e.target.value })}><option value="">Color</option>{Object.entries(COLOR).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          <select aria-label="Coste" value={filter.cost} onChange={(e) => set({ cost: e.target.value })}><option value="">Coste</option>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i === 10 ? '10 o más' : i}</option>)}</select>
          <select aria-label="Counter" value={filter.counter} onChange={(e) => set({ counter: e.target.value })}><option value="">Counter</option>{[0, 1000, 2000].map((n) => <option key={n} value={n}>{n || 'Sin counter'}</option>)}</select>
          <select aria-label="Set" value={filter.set} onChange={(e) => set({ set: e.target.value })}><option value="">Set</option>{sets.map((x) => <option key={x}>{x}</option>)}</select>
          {leader && type !== 'Leader' && <label><input type="checkbox" checked={filter.match} onChange={(e) => set({ match: e.target.checked })} />Colores del líder</label>}
          <label><input type="checkbox" checked={filter.playable} onChange={(e) => set({ playable: e.target.checked })} />Solo jugables</label>
        </div>
        <p className="found" aria-live="polite">{type === 'Leader' ? 'Elige un líder. ' : ''}{found.length === 1 ? '1 carta' : `${found.length} cartas`}</p>
        <div className="grid" ref={grid}>
          {tiles.slice(0, limit).map(({ c, key }) => (
            <button key={key} className={`tile ${why.get(c.id)!.length ? 'blocked' : ''}`} aria-label={`${c.name}, ${c.id}${key !== c.id ? `, ${artName(key)}` : ''}${count[key] ? `, llevas ${count[key]}` : ''}`} onClick={() => pick(c, key)} onMouseEnter={() => setShown(key)} onFocus={() => setShown(key)}>
              <span className="alt">{c.name}</span>
              <img src={`/img/${key}_small`} alt="" loading="lazy" fetchPriority="low" draggable={false} onError={(e) => { e.currentTarget.hidden = true }} />
              {count[key] > 0 && <span className="n">{count[key]}</span>}
            </button>
          ))}
          {!found.length && <p className="empty">No hay cartas con esos filtros. <button className="link" onClick={() => set(NO_FILTER)}>Quitar filtros</button></p>}
          {tiles.length > limit && <button className="more" onClick={() => setLimit(limit + PAGE)}>Ver más</button>}
        </div>
        {lastArts.length > 1 && <div className="arts" role="group" aria-label={`Artes de ${db[last].name}`}>
          <p><b>{db[last].name}</b>{lastArts.length} artes. Pulsa uno para {db[last].type === 'Leader' ? 'elegirlo' : 'añadirlo'}.</p>
          {lastArts.map((key) => (
            <button key={key} className="tile" aria-label={`${artName(key)}${count[key] ? `, llevas ${count[key]}` : ''}`} aria-pressed={db[last].type === 'Leader' ? leader === key : undefined} title={artName(key)} onClick={() => pick(db[last], key, true)} onMouseEnter={() => setShown(key)} onFocus={() => setShown(key)}>
              <img src={`/img/${key}_small`} alt="" draggable={false} />{count[key] > 0 && <span className="n">{count[key]}</span>}
            </button>
          ))}
        </div>}
      </section>

      <aside className="build">
        <div className="files">
          <select aria-label="Abrir mazo" value="" onChange={(e) => { const d = decks.find((x) => x.key === e.target.value); if (d) guard(() => open(fromEntry(d), d.own)) }}>
            <option value="" disabled>Abrir mazo…</option>
            <optgroup label="Mis mazos">{own.map((d) => <option key={d.key} value={d.key}>{d.title}</option>)}</optgroup>
            <optgroup label="Copiar un precon">{decks.filter((d) => !d.own).map((d) => <option key={d.key} value={d.key}>{d.title}</option>)}</optgroup>
          </select>
          <button onClick={() => guard(() => open(EMPTY))}>Nuevo</button>
          <button onClick={() => setImporting(true)}>Importar</button>
          <button onClick={() => guard(onExit)}>Salir</button>
        </div>
        <input aria-label="Nombre del mazo" placeholder="Nombre del mazo" maxLength={60} value={draft.name} onChange={(e) => { setMessage(null); setDraft({ ...draft, name: e.target.value }) }} />

        {ask ? <div className="notice" role="alertdialog" aria-label="Confirmar"><p>{ask.text}</p><button className="primary" autoFocus onClick={() => { setAsk(null); ask.run() }}>{ask.yes}</button><button onClick={() => setAsk(null)}>Cancelar</button></div>
          : message ? <p role="status" className={`notice ${message.error ? 'error' : ''}`}>{message.text}</p> : null}

        <div className="lines">
          {leader ? <button className="line leader" onClick={() => { setShown(leader); setLast(baseId(leader)); set({ ...NO_FILTER, type: 'Leader' }) }} aria-label={`Cambiar líder: ${cardOf(leader).name}`}><img src={`/img/${leader}_small`} alt="" /><span>{cardOf(leader).name}<small>Líder · {cardOf(leader).colors.map((c) => COLOR[c]).join(' y ')}</small></span><span className="swap">Cambiar</span></button>
            : <p className="empty">Elige un líder para empezar, abre un precon o importa una lista.</p>}
          {ids.map((id) => {
            const c = cardOf(id), bad = errors.some((e) => e.startsWith(`${c.id}:`))
            return (
              <div key={id} className={`line ${bad ? 'bad' : ''}`} onMouseEnter={() => setShown(id)}>
                <span className="cost-dot">{c.cost}</span><button className="link name" onClick={() => { setShown(id); setLast(c.id) }}>{c.name}<small>{c.id}{id !== c.id && ` · ${artName(id)}`}</small></button>
                <button aria-label={`Quitar una ${c.name}`} onClick={() => change(id, -1)}>−</button><span className="n">{count[id]}</span><button aria-label={`Añadir otra ${c.name}`} onClick={() => pick(c, id)}>+</button>
              </div>
            )
          })}
        </div>

        <div className="summary">
          <p className="total"><strong className={total === 50 ? 'ok' : ''}>{total} / 50</strong> {byType('Character')} personajes · {byType('Event')} eventos · {byType('Stage')} escenarios</p>
          <div className="curve" role="img" aria-label={`Cartas por coste: ${curve.map((n, i) => `${i}: ${n}`).join(', ')}`}>{curve.map((n, i) => <span key={i}><b>{n || ''}</b><i style={{ height: `${(n / top) * 28}px` }} />{i === 10 ? '10+' : i}</span>)}</div>
          {(leader || total > 0) && errors.length > 0 && <details className="error"><summary>{readable(errors[0])}{errors.length > 1 && ` y ${errors.length - 1} más`}</summary>{errors.length > 1 && <ul>{errors.slice(1).map((e) => <li key={e}>{readable(e)}</li>)}</ul>}</details>}
          {unreviewed > 0 && <p className="empty">{unreviewed === 1 ? '1 carta sin revisar: su efecto puede' : `${unreviewed} cartas sin revisar: algún efecto puede`} fallar.</p>}
          <div className="buttons">
            <button className="primary" disabled={saving || (!leader && !total)} onClick={save}>{saving ? 'Guardando…' : draft.saved && draft.saved !== name ? 'Guardar como nuevo' : 'Guardar'}</button>
            <button disabled={!leader && !total} onClick={copy}>Copiar lista</button>
            {draft.saved && <button onClick={remove}>Borrar</button>}
          </div>
        </div>

        <div className="info">
          {info ? <><img key={shown} src={`/img/${shown}`} alt="" onError={(e) => { e.currentTarget.hidden = true }} /><div>
            {tabs}<h3>{info.name}</h3><p className="meta">{info.id} · {info.type === 'Leader' ? `Vida ${info.life}` : `Coste ${info.cost}`}{info.power ? ` · ${info.power}` : ''}{info.counter ? ` · Counter ${info.counter}` : ''}</p>
            {info.types && <p className="meta" lang="en">{info.types.join(' / ')}</p>}
            <p className={infoWhy.length ? 'error' : 'meta'}>{infoWhy.length ? 'Aún no se puede jugar: el motor no conoce su efecto.' : REVIEWED.has(info.id) ? 'Efecto revisado' : 'Efecto sin revisar'}</p>
            <p lang={info.text ? lang : 'es'}>{info.text ? tr(info.text) : info.effects ? 'Sin texto oficial disponible.' : 'Sin efecto.'}</p>{info.trigger && <p lang={lang} className="trigger">{tr(info.trigger)}</p>}
          </div></> : <p className="empty">Pasa por encima de una carta para verla.</p>}
        </div>
      </aside>
      {importing && <Import db={db} onClose={() => setImporting(false)} onDone={(d, note) => { setImporting(false); guard(() => { open(d, false); setMessage(note) }) }} />}
    </div>
  )
}

function Import({ db, onClose, onDone }: { db: CardDb; onClose: () => void; onDone: (d: Draft, note: { text: string; error?: boolean }) => void }) {
  const [text, setText] = useState(''), [name, setName] = useState(''), [sim, setSim] = useState<Saved[]>([]), [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal(); simDecks().then(setSim).catch((e: Error) => setError(e.message)) }, [])
  const list = useMemo(() => readList(text, db), [text, db]), total = Object.values(list.count).reduce((a, n) => a + n, 0), some = list.leaders.length > 0 || total > 0
  const [leader, setLeader] = useState(''), chosen = list.leaders.includes(leader) ? leader : list.leaders[0] ?? ''
  const paste = async () => { try { setText(await navigator.clipboard.readText()); setError('') } catch { setError('El navegador no ha dejado leer el portapapeles. Pega la lista en el recuadro con Ctrl+V.') } }
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="import-title">
      <h2 id="import-title">Importar mazo</h2>
      {sim.length > 0 && <div className="sim"><p>De tu OPTCGSim:</p>{sim.map((d) => <button key={d.name} aria-pressed={name === d.name && text === d.text} onClick={() => { setText(d.text); setName(d.name) }}>{d.name}</button>)}</div>}
      <label>O pega una lista<textarea rows={11} spellCheck={false} placeholder={'1xOP01-001\n4xOP01-016\n…'} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {list.leaders.length > 1 && <label>La lista trae varios líderes<select value={chosen} onChange={(e) => setLeader(e.target.value)}>{list.leaders.map((id) => <option key={id} value={id}>{db[baseId(id)].name} ({id})</option>)}</select></label>}
      <p aria-live="polite">{some ? `${chosen ? db[baseId(chosen)].name : 'Sin líder'} · ${total} cartas` : text.trim() ? 'No reconozco ninguna carta en esa lista.' : ''}</p>
      {list.unknown.length > 0 && <p className="error" role="alert">No reconozco: {list.unknown.join(', ')}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="buttons">
        <button className="primary" disabled={!some} onClick={() => onDone({ name, saved: null, leader: chosen, count: list.count }, list.unknown.length ? { text: `Importado sin estas cartas: ${list.unknown.join(', ')}`, error: true } : { text: 'Importado. Revísalo y guárdalo.' })}>Importar</button>
        <button onClick={paste}>Pegar del portapapeles</button><button onClick={onClose}>Cancelar</button>
      </div>
    </dialog>
  )
}
