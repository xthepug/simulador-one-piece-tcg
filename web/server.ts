// En que PC se juega online: este o, desde las aplicaciones, el de otro.
const KEY = 'optcg-servidor'
/** La aplicacion de Android no puede abrir salas: siempre entra en las de un PC. */
export const phone = () => location.hostname === 'simulador.localhost'
/** Vacio: el que ha servido esta pagina. */
export const savedServer = () => localStorage.getItem(KEY) ?? ''
export const saveServer = (s: string) => { if (s) localStorage.setItem(KEY, s); else localStorage.removeItem(KEY) }
/** "192.168.1.5" -> "http://192.168.1.5:5180". Sin valor si no es una direccion. */
export function serverUrl(text: string): string | undefined {
  const t = text.trim()
  try { const u = new URL(/^https?:\/\//i.test(t) ? t : `http://${t}`); return !t || /\s/.test(t) ? undefined : `${u.protocol}//${u.hostname}${u.protocol === 'https:' && !u.port ? '' : `:${u.port || 5180}`}` } catch { return undefined }
}
