// Idioma del texto de las cartas: el mismo en la partida y en el editor.
import { useState } from 'react'
import { toSpanish } from './spanish.ts'

const KEY = 'optcg-idioma'
export function useLang() {
  const [lang, setLang] = useState(localStorage.getItem(KEY) === 'es' ? 'es' : 'en')
  const tabs = <div className="tabs">{([['en', 'English'], ['es', 'Español']] as const).map(([l, label]) => <button key={l} aria-pressed={lang === l} onClick={() => { localStorage.setItem(KEY, l); setLang(l) }}>{label}</button>)}</div>
  return { lang, tabs, tr: (text: string) => (lang === 'es' ? toSpanish(text) : text) }
}
