// Aplicacion de Windows: el mismo servidor de "npm run online" dentro de su propia ventana.
import { BrowserWindow, app, dialog, shell } from 'electron'
import { once } from 'node:events'
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const PORT = process.env.PORT ??= '5180' // fijo: el navegador guarda tus ajustes por direccion
const home = `http://127.0.0.1:${PORT}`
let win

const fail = (e) => { dialog.showErrorBox('No se puede abrir el simulador', e?.code === 'EADDRINUSE' ? 'Ya hay otro simulador abierto en este PC, quizá con «npm run online». Ciérralo y vuelve a intentarlo.' : String(e?.stack ?? e)); app.exit(1) }

if (!app.requestSingleInstanceLock()) app.quit()
else {
  process.once('uncaughtException', fail)
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus() })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(async () => {
    // Fuera de la carpeta del programa: actualizarlo o quitarlo no borra tus mazos ni tus partidas.
    const own = process.env.OPTCG_DATOS ??= join(app.getPath('userData'), 'datos')
    mkdirSync(own, { recursive: true })
    if (!existsSync(join(own, 'mazos'))) cpSync(join(import.meta.dirname, 'data', 'mazos'), join(own, 'mazos'), { recursive: true })
    const { server } = await import('./server/online.js')
    if (!server.listening) await once(server, 'listening')
    win = new BrowserWindow({ width: 1440, height: 900, show: false, backgroundColor: '#082936', autoHideMenuBar: true, title: 'Simulador One Piece TCG' })
    win.removeMenu(); win.maximize()
    // Ver una carta en grande abre otra ventana; cualquier otra web, el navegador.
    win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(`${home}/`)) return { action: 'allow', overrideBrowserWindowOptions: { width: 620, height: 880, autoHideMenuBar: true } }; if (/^https?:/.test(url)) void shell.openExternal(url); return { action: 'deny' } })
    win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${home}/`)) e.preventDefault() })
    win.show()
    await win.loadURL(home)
  }).catch(fail)
}
