// Tapetes y fondo elegidos por el jugador, guardados en este navegador.
import { useRef, useState } from 'react'
import { MATS, matCss, matUrl } from './mats.ts'

const KEY = 'optcg-ajustes'
const PARTS = { mat0: 'Tu tapete (jugador 1)', mat1: 'Tapete del rival (jugador 2)', wall: 'Fondo de pantalla' }
type Part = keyof typeof PARTS
/** Un color "#rrggbb" o la direccion de una imagen; sin valor, el tapete del color del lider. */
type Look = Partial<Record<Part, string>> & { still?: boolean }

function load(): Look {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Look } catch { return {} }
}
/** El CSS los lee como --mat0, --mat1 y --wall. */
function show(look: Look) {
  for (const k of Object.keys(PARTS) as Part[]) {
    const v = look[k], { style } = document.documentElement, id = Object.keys(MATS).find((m) => matUrl(m) === v)
    // Los tapetes dibujados que hubo antes ya no existen: quien los tuviera elegidos vuelve al de su lider.
    if (v && (id || !v.startsWith('/'))) style.setProperty(`--${k}`, id ? matCss(id) : v.startsWith('#') ? v : `center / cover url("${v}")`); else style.removeProperty(`--${k}`)
  }
}
show(load())
/** Si se quieren ver las entradas de las SR y SEC. */
export const summonsOn = () => !load().still

/** Se reduce porque localStorage admite unos 5 MB en total. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), k = Math.min(1, 1920 / Math.max(img.width, img.height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.8)
}

export function Settings() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [look, setLook] = useState(load), [error, setError] = useState('')
  const set = (k: Part | 'still', v?: string | boolean) => {
    const next = { ...load(), [k]: v }
    try { localStorage.setItem(KEY, JSON.stringify(next)); setLook(next); show(next); setError('') } catch { setError('No cabe en el navegador. Prueba con una imagen más pequeña.') }
  }
  const pick = async (k: Part, input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (file) try { set(k, await shrink(file)) } catch { setError('No se ha podido leer esa imagen.') }
    input.value = ''
  }
  return (
    <>
      <button onClick={() => dialog.current?.showModal()}>Ajustes</button>
      <dialog ref={dialog} aria-labelledby="settings-title">
        <h2 id="settings-title">Ajustes</h2>
        {(Object.keys(PARTS) as Part[]).map((k) => (
          <fieldset key={k} className="setting">
            <legend>{PARTS[k]}</legend>
            <div className="thumbs">{Object.entries(MATS).map(([id, [name]]) => <button key={id} title={name} aria-label={name} aria-pressed={look[k] === matUrl(id)} style={{ background: matCss(id) }} onClick={() => set(k, matUrl(id))} />)}</div>
            <input type="color" aria-label="Color" value={look[k]?.startsWith('#') ? look[k] : '#14506a'} onChange={(e) => set(k, e.target.value)} />
            <input type="file" accept="image/*" aria-label="Imagen" onChange={(e) => void pick(k, e.target)} />
            <button disabled={!look[k]} onClick={() => set(k)}>Quitar</button>
          </fieldset>
        ))}
        <label className="check"><input type="checkbox" checked={!look.still} onChange={(e) => set('still', !e.target.checked)} />Animaciones al jugar cartas SR y SEC</label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="buttons"><button className="primary" onClick={() => dialog.current?.close()}>Cerrar</button></div>
      </dialog>
    </>
  )
}
