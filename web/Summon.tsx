// Entrada de una SR o SEC: la carta aparece girando, el personaje hace lo suyo y la carta cae en su sitio.
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { nameKey } from '../engine/engine.ts'
import type { Card } from '../engine/types.ts'
import { FIGURE_MS, loadFigure } from './figure.ts'
import { moveOf } from './moves.ts'
import DOME from './relieve.jpg'

/** Color del destello, segun el de la carta. */
const TONE: Record<string, string> = { Red: '#ff5a3c', Green: '#3ee07c', Blue: '#4db4ff', Purple: '#c06bff', Black: '#b9c4d6', Yellow: '#ffd84d' }
/** Recorte y relieve de cada personaje, y tus videos: data/clips/CODIGO.mp4 o data/clips/NOMBRE.mp4. */
const byName = (files: Record<string, string>, key: (n: string) => string) => new Map(Object.entries(files).map(([p, url]) => [key(p.split('/').at(-1)!.replace(/\.\w+$/, '')), url]))
const FIGURES = byName(import.meta.glob<string>('./figuras/*.jpg', { query: '?url', import: 'default', eager: true }), (n) => n)
const CLIPS = byName(import.meta.glob<string>('../data/clips/*.{mp4,webm}', { query: '?url', import: 'default', eager: true }), nameKey)
const CLIP_MAX_MS = 10_000

export interface Landing { uid: number; id: string; x: number; y: number; k: number }

/** El recorte de cada personaje es de su arte normal: los demas salen enteros, con un relieve suave. */
export function Summon({ card, at, onEnd }: { card: Card; at: Landing; onEnd: () => void }) {
  const clip = CLIPS.get(nameKey(card.id)) ?? CLIPS.get(nameKey(card.name)), figure = (at.id === card.id && FIGURES.get(card.id)) || DOME, tone = TONE[card.colors[0]] ?? TONE.Black
  // "in": sale la carta; "act": actua el personaje; "out": cae en el tablero.
  const [stage, setStage] = useState<'in' | 'act' | 'out'>('in'), canvas = useRef<(HTMLCanvasElement | null)[]>([]), video = useRef<HTMLVideoElement>(null)
  const ready = useRef<ReturnType<typeof loadFigure>>(undefined)
  const { move, fx } = moveOf(card)

  useEffect(() => {
    if (clip) return
    const [a, b, c] = canvas.current, load = loadFigure(a!, b!, c!, `/img/${at.id}`, figure, move, fx, tone)
    load.catch(() => {}); ready.current = load
    return () => { load.then((f) => f.free(), () => {}) }
  }, [])
  // Con la ventana tapada las animaciones no avanzan: la partida sigue igualmente.
  useEffect(() => { const t = setTimeout(onEnd, (clip ? CLIP_MAX_MS : FIGURE_MS) + 4000); return () => clearTimeout(t) }, [])
  useEffect(() => {
    if (stage !== 'act') return
    let stop = false
    const end = () => { if (!stop) { stop = true; setStage('out') } }
    if (clip) {
      const t = setTimeout(end, CLIP_MAX_MS), v = video.current!
      v.play().catch(() => { v.muted = true; v.play().catch(end) }) // el navegador puede no dejar que suene
      return () => { stop = true; clearTimeout(t) }
    }
    if (!ready.current) { end(); return }
    ready.current.then(({ draw }) => {
      const t0 = performance.now()
      const step = () => { if (stop) return; const t = (performance.now() - t0) / FIGURE_MS; if (t >= 1) return end(); draw(t); requestAnimationFrame(step) }
      step()
    }, end)
    return () => { stop = true }
  }, [stage])

  return (
    <div className={`summon ${stage} ${clip ? 'with-clip' : ''} do-${move}`} aria-hidden="true" style={{ '--tone': tone, '--x': `${at.x}px`, '--y': `${at.y}px`, '--k': at.k } as CSSProperties}
      onAnimationEnd={(e) => { if (e.animationName === 's-flip') setStage('act'); if (e.animationName === 's-land') onEnd() }}>
      <i className="circle" /><i className="rays" />
      <canvas ref={(e) => { canvas.current[0] = e }} />
      <div className="entry"><div className="flip"><img src="/img/back" alt="" /><img src={`/img/${at.id}`} alt="" /></div></div>
      <canvas ref={(e) => { canvas.current[1] = e }} /><canvas ref={(e) => { canvas.current[2] = e }} />
      {clip && <video ref={video} src={clip} preload="auto" playsInline onEnded={() => setStage('out')} onError={() => setStage('out')} />}
      <i className="flash" /><i className="impact" />
      <p>{card.name}{card.power > 0 && <b>{card.power}</b>}</p>
    </div>
  )
}
