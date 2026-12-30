// Salas online: lista, crear, entrar y la partida en si.
import { useEffect, useMemo, useState } from 'react'
import { Game } from '../engine/engine.ts'
import type { Action, CardDb, Deck } from '../engine/types.ts'
import { HIDDEN } from '../engine/view.ts'
import type { RoomInfo, RoomView } from '../server/rooms.ts'
import { Board } from './Board.tsx'
import { guest } from './decks.ts'
import { savedName } from './names.ts'
import { phone, saveServer, savedServer, serverUrl } from './server.ts'

/** "deck" y "main": el nombre y las cartas de tu mazo, para las estadisticas. */
interface Seat { id: string; token: string; deck?: string; main?: string[] }
class Failed extends Error { code: number; constructor(code: number, message: string) { super(message); this.code = code } }

async function call<T>(path: string, o: { body?: unknown; token?: string; signal?: AbortSignal } = {}): Promise<T> {
  const r = await fetch(`${savedServer()}/api/rooms${path}`, { method: o.body ? 'POST' : 'GET', headers: o.token ? { 'x-token': o.token } : {}, body: o.body ? JSON.stringify(o.body) : undefined, signal: o.signal }).catch(() => { throw new Failed(0, 'No hay conexión con el servidor') })
  const data = await r.json().catch(() => ({})) as T & { error?: string }
  if (!r.ok) throw new Failed(r.status, data.error ?? `Error ${r.status}`)
  return data
}

// Tu sitio se guarda para volver tras recargar o cerrar. Primero el de esta pestana, por si hay dos abiertas.
const KEY = 'optcg-sala'
const loadSeat = (): Seat | undefined => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? 'null') ?? undefined } catch { return undefined } }
const keepSeat = (s: Seat) => { for (const x of [sessionStorage, localStorage]) x.setItem(KEY, JSON.stringify(s)) }
const dropSeat = (s: Seat) => { for (const x of [sessionStorage, localStorage]) if (x.getItem(KEY)?.includes(s.token)) x.removeItem(KEY) }

export function Lobby({ db, decks, onExit }: { db: CardDb; decks: { key: string; title: string; deck: Deck }[]; onExit: () => void }) {
  const [seat, setSeat] = useState(loadSeat)
  const [view, setView] = useState<RoomView>()
  const [rooms, setRooms] = useState<RoomInfo[]>()
  const name = savedName()
  const [pick, setPick] = useState(decks[0]?.key), chosen = decks.find((d) => d.key === pick) ?? decks[0], deck = chosen?.deck
  const [entering, setEntering] = useState<string>() // sala privada a falta del codigo
  const [code, setCode] = useState('')
  const [error, setError] = useState(''), [offline, setOffline] = useState(false), [busy, setBusy] = useState(false)

  const [host, setHost] = useState(savedServer), [typed, setTyped] = useState(host), lost = phone() && !host // sin direccion no hay donde buscar
  const [mine, setMine] = useState<string[]>([])
  useEffect(() => { if (!guest() && !import.meta.env.DEV) fetch('/api/direcciones').then((r) => r.json()).then(setMine, () => {}) }, [])
  const connect = (s: string) => { saveServer(s); setHost(s); setTyped(s); setRooms(undefined); setError('') }

  const take = (v: RoomView) => setView((old) => (old?.id === v.id && old.version > v.version ? old : v))
  const quit = (s: Seat) => { dropSeat(s); setSeat(undefined); setView(undefined); setOffline(false) }

  // Dentro de una sala: pide novedades sin parar; el servidor contesta cuando las hay.
  useEffect(() => {
    if (!seat) return
    const ac = new AbortController()
    void (async () => {
      for (let v = -1; !ac.signal.aborted;) {
        try {
          const r = await call<RoomView>(`/${seat.id}?v=${v}`, { token: seat.token, signal: ac.signal })
          if (ac.signal.aborted) return
          v = r.version; take(r); setOffline(false)
        } catch (e) {
          if (ac.signal.aborted) return
          if ([403, 404].includes((e as Failed).code)) { quit(seat); setError((e as Error).message); return }
          setOffline(true); await new Promise((ok) => setTimeout(ok, 2000))
        }
      }
    })()
    return () => ac.abort()
  }, [seat])
  // Fuera: refresca la lista.
  useEffect(() => {
    if (seat || lost) return
    let on = true // la respuesta del servidor anterior ya no vale
    const load = () => call<RoomInfo[]>('/').then((r) => { if (on) { setRooms(r); setOffline(false) } }, () => { if (on) setOffline(true) })
    void load(); const t = setInterval(load, 3000)
    return () => { on = false; clearInterval(t) }
  }, [seat, host])

  const enter = async (path: string, extra: object) => {
    setBusy(true); setError('')
    try { const s = { ...await call<Seat>(path, { body: { name, deck, ...extra } }), deck: chosen.title, main: chosen.deck.main }; keepSeat(s); setEntering(undefined); setCode(''); setSeat(s) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const tell = (what: string, body: object) => call<RoomView>(`/${seat!.id}/${what}`, { token: seat!.token, body })
  const leave = async () => { const s = seat!; try { await tell('leave', {}) } catch { /* la sala caduca sola */ } quit(s) }

  const cards = useMemo(() => ({ ...db, [HIDDEN.id]: HIDDEN }), [db])
  const game = useMemo(() => view?.state && new Game(cards, view.state), [view?.id, view?.moves, !view?.state])

  if (seat && view && game) return <Board key={view.id} initial={game} record={{ mode: 'online', id: view.id, decks: view.me ? ['', seat.deck ?? ''] : [seat.deck ?? '', ''], lists: view.me ? [undefined, seat.main] : [seat.main, undefined] }} onExit={() => { if (game.s.winner === null && !confirm('¿Abandonar la partida? Ganará tu rival.')) return false; void leave() }} online={{
    game, me: view.me, names: view.names, legal: view.legal, last: view.last,
    warning: offline ? 'Sin conexión. Reintentando…' : view.away && game.s.winner === null ? 'Tu rival se ha desconectado. Puede volver a entrar; si no, sal de la partida.' : '',
    send: (action: Action) => { tell('act', { action, moves: view.moves }).then(take, (e: Failed) => { if (!e.code) setOffline(true) }) },
    rename: (n: string) => { tell('name', { name: n }).then(take, () => setOffline(true)) },
  }} />
  if (seat) return (
    <main className="menu">
      <h1>{view ? 'Esperando rival' : 'Entrando en la sala'}</h1>
      {view?.code ? <><p>Sala privada. Pásale este código a tu rival:</p><p className="code">{view.code}</p></> : view && <p>Sala pública: cualquiera que abra la lista puede entrar.</p>}
      <p>La partida empieza sola en cuanto entre. No cierres esta pestaña.</p>
      {offline && <p role="alert" className="error">Sin conexión. Reintentando…</p>}
      <button onClick={() => void leave()}>Cerrar la sala</button>
    </main>
  )
  const ready = !!deck && !!name && !busy && !lost // sin nombre, las estadisticas te mezclarian con otros
  return (
    <main className="menu lobby">
      <h1>Jugar online</h1>
      <p>{name ? <>Juegas como <b>{name}</b>.</> : 'No has puesto nombre.'} Se cambia en el menú principal.</p>
      {(!guest() || phone()) && <form className="server" onSubmit={(e) => { e.preventDefault(); const u = serverUrl(typed); if (u) connect(u); else setError('Esa dirección no vale. Tiene que ser como 192.168.1.5') }}>
        <label>{phone() ? 'Dirección del PC de la partida' : '¿Juegas en el PC de tu rival? Escribe su dirección'}<input value={typed} placeholder="192.168.1.5" inputMode="url" autoCapitalize="none" autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></label>
        <button disabled={!typed.trim() || serverUrl(typed) === host}>Conectar</button>{host && !phone() && <button type="button" onClick={() => connect('')}>Usar este PC</button>}
        {phone() && <p>Sale en la aplicación de Windows, en «Jugar online». Los dos tenéis que estar en la misma red.</p>}
        {!host && mine.length > 0 && <p>La dirección de este PC, para tu rival: <b>{mine.join(' o ')}</b></p>}
      </form>}
      <label>Tu mazo<select value={pick} onChange={(e) => setPick(e.target.value)}>{decks.map((d) => <option key={d.key} value={d.key}>{d.title}</option>)}</select></label>
      <div className="buttons">
        <button className="primary" disabled={!ready} onClick={() => void enter('/', { locked: false })}>Crear sala pública</button>
        <button disabled={!ready} onClick={() => void enter('/', { locked: true })}>Crear sala privada</button>
      </div>
      <section aria-label="Salas abiertas">
        <h2>Salas abiertas</h2>
        {lost ? <p className="empty">Escribe la dirección del PC para ver sus salas.</p> : !rooms ? <p className="empty">Cargando…</p> : !rooms.length ? <p className="empty">No hay ninguna. Crea una y espera a tu rival.</p> : <ul className="rooms">{rooms.map((r) => (
          <li key={r.id}>
            <span><b>{r.host}</b><small>{r.locked ? '🔒 Privada' : 'Pública'}</small></span>
            {entering === r.id
              ? <form onSubmit={(e) => { e.preventDefault(); void enter(`/${r.id}/join`, { code }) }}><input autoFocus aria-label="Código de la sala" placeholder="Código" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button className="primary" disabled={!ready || code.length < 6}>Entrar</button></form>
              : <button disabled={!ready} onClick={() => { if (r.locked) { setEntering(r.id); setCode('') } else void enter(`/${r.id}/join`, {}) }}>Entrar</button>}
          </li>
        ))}</ul>}
      </section>
      {(error || offline) && <p role="alert" className="error">{error || 'Sin conexión con el servidor. Reintentando…'}</p>}
      {import.meta.env.DEV && !host && <p className="empty">Aquí solo se ven salas de este PC. Para jugar con otros, abre el juego con «npm run online».</p>}
      <button onClick={onExit}>Volver</button>
    </main>
  )
}
