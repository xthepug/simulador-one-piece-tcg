import { useCallback, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { EMPTY, type Profile, rush } from '../engine/adaptive.ts'
import { buildDb } from '../engine/cards.ts'
import { Game } from '../engine/engine.ts'
import type { Card, CardDb, PlayerId } from '../engine/types.ts'
import { cleanName } from '../engine/view.ts'
import { Board } from './Board.tsx'
import { type Saved, entries, loadDecks } from './decks.ts'
import { Editor } from './Editor.tsx'
import { Lobby } from './Lobby.tsx'
import { saveName, savedName } from './names.ts'
import { loadProfile, saveProfile } from './profile.ts'
import { Settings } from './Settings.tsx'
import { Stats } from './Stats.tsx'
import './style.css'

function App() {
  const [db, setDb] = useState<CardDb>()
  const [saved, setSaved] = useState<Saved[]>([]), [name, setName] = useState(savedName)
  const [error, setError] = useState('')
  const [picks, setPicks] = useState(['precon:ST01', 'precon:ST02'])
  const [first, setFirst] = useState<'0' | '1' | 'azar'>('azar')
  const [rival, setRival] = useState<'adaptativo' | 'sencillo' | 'yo'>('adaptativo'), vsBot = rival !== 'yo'
  const [profile, setProfile] = useState(loadProfile)
  const [playing, setPlaying] = useState<Profile>() // el perfil con el que empezo esta partida
  const keep = (p: Profile) => { setProfile(p); saveProfile(p) }
  const [game, setGame] = useState<Game>()
  const [stats, setStats] = useState(false), [editing, setEditing] = useState(false), [online, setOnline] = useState(() => !!sessionStorage.getItem('optcg-sala')) // recargar en plena partida vuelve a ella

  const refresh = useCallback(async () => setSaved(await loadDecks()), [])
  useEffect(() => {
    const cards = async () => { const r = await fetch('/data/cards.json'); if (!r.ok) throw new Error('No se pudieron leer las cartas'); setDb(buildDb(await r.json() as Card[])) }
    Promise.all([cards(), refresh()]).catch((e: Error) => setError(e.message))
  }, [refresh])

  const all = useMemo(() => (db ? entries(saved, db) : []), [db, saved])
  // Un mazo elegido puede haberse borrado o quedar a medias en el editor.
  const chosen = picks.map((k, p) => all.find((d) => d.key === k && !d.errors.length) ?? all.find((d) => d.key === ['precon:ST01', 'precon:ST02'][p]))

  const { seen } = profile
  const start = () => {
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      setPlaying(profile)
      setGame(Game.create(db!, [chosen[0]!.deck, chosen[1]!.deck], seed, (first === 'azar' ? seed % 2 : Number(first)) as PlayerId))
    } catch (e) { setError((e as Error).message) }
  }

  if (game) return <Board initial={game} record={{ mode: rival, decks: [chosen[0]!.title, chosen[1]!.title], lists: chosen.map((d) => d!.deck.main) }} bot={vsBot ? 1 : undefined} profile={rival === 'adaptativo' ? playing : undefined} onLearn={keep} onExit={() => setGame(undefined)} />
  if (stats && db) return <Stats db={db} decks={all} onExit={() => setStats(false)} />
  if (editing && db) return <Editor db={db} decks={all} onChange={refresh} onExit={() => setEditing(false)} />
  if (online && db) return <Lobby db={db} decks={all.filter((d) => !d.errors.length)} onExit={() => setOnline(false)} />
  return (
    <main className="menu">
      <h1>Nueva partida</h1>
      <label>¿Qué nombre quieres llevar?<input value={name} maxLength={20} placeholder="Jugador 1" autoComplete="off" onChange={(e) => { setName(e.target.value); saveName(e.target.value) }} /></label>
      <button disabled={!db || !cleanName(name)} onClick={() => setOnline(true)}>Jugar online</button>
      {!cleanName(name) && <p>Pon tu nombre para jugar online.</p>}
      <label>Rival
        <select value={rival} onChange={(e) => setRival(e.target.value as typeof rival)}>
          <option value="adaptativo">Bot adaptativo (aprende de ti)</option><option value="sencillo">Bot sencillo</option><option value="yo">Yo mismo (controlas a los dos)</option>
        </select>
      </label>
      {rival === 'adaptativo' && <details className="profile">
        <summary>Lo que el bot sabe de ti{profile.games > 0 && `: has ganado ${profile.wins} de ${profile.games}`}</summary>
        {seen.attacks > 0 ? <ul><li><span>Tus ataques al líder</span><b>{Math.round((1 - seen.chars / seen.attacks) * 100)} %</b></li><li><span>Cuánto protege sus vidas por eso</span><b>{rush(seen) > 0.6 ? 'mucho' : rush(seen) > 0.2 ? 'algo más' : 'lo normal'}</b></li></ul> : <p>Todavía nada.</p>}
        <p>Mira cómo atacas para defenderse mejor, y falla menos cuanto más te ve. Si va ganando de largo, afloja. Guarda lo aprendido al acabar la partida.</p>
        <div className="buttons"><button aria-pressed={profile.frozen} onClick={() => keep({ ...profile, frozen: !profile.frozen })}>{profile.frozen ? 'Volver a aprender' : 'Congelar'}</button><button onClick={() => { if (confirm('¿Borrar lo que el bot sabe de ti? No se puede deshacer.')) keep(EMPTY) }}>Borrar</button></div>
      </details>}
      {[0, 1].map((p) => (
        <label key={p}>{vsBot ? ['Tu mazo', 'Mazo del bot'][p] : `Mazo del jugador ${p + 1}`}
          <select value={chosen[p]?.key ?? ''} onChange={(e) => setPicks(picks.map((k, i) => (i === p ? e.target.value : k)))}>
            {[true, false].map((own) => <optgroup key={String(own)} label={own ? 'Mis mazos' : 'Precons'}>{all.map((d) => d.own === own && <option key={d.key} value={d.key} disabled={d.errors.length > 0}>{d.title}{d.errors.length ? ' — incompleto' : ''}</option>)}</optgroup>)}
          </select>
        </label>
      ))}
      <label>Empieza
        <select value={first} onChange={(e) => setFirst(e.target.value as typeof first)}>
          <option value="azar">Al azar</option><option value="0">{vsBot ? 'Tú' : 'Jugador 1'}</option><option value="1">{vsBot ? 'El bot' : 'Jugador 2'}</option>
        </select>
      </label>
      <button className="primary" disabled={!db} onClick={start}>{db ? 'Empezar partida' : 'Cargando cartas…'}</button>
      <button disabled={!db} onClick={() => setEditing(true)}>Editor de mazos</button>
      <button disabled={!db} onClick={() => setStats(true)}>Estadísticas</button>
      <Settings />
      {error && <p role="alert" className="error">{error}</p>}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
