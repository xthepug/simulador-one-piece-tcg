// Crea salida/Simulador-One-Piece-TCG-<version>.apk sin Android Studio ni Gradle.
// Uso: node tools/apk.ts <carpeta del JDK> <carpeta build-tools> <carpeta platforms/android-NN>
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [jdk, sdk, platform] = process.argv.slice(2), exe = (n: string) => (process.platform === 'win32' ? `${n}.exe` : n)
if (!platform) throw new Error('Faltan carpetas: node tools/apk.ts <jdk> <build-tools> <platform>')
process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replaceAll('%20', ' '))
const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] })
const java = (...args: string[]) => run(join(jdk, 'bin', exe('java')), ...args)
const jar = join(platform, 'android.jar'), tmp = join('salida', 'apk'), version = /versionName="([^"]+)"/.exec(readFileSync('android/AndroidManifest.xml', 'utf8'))![1]

rmSync(tmp, { recursive: true, force: true })
/** Enlaces en vez de copias: son cerca de 900 MB. */
const link = (from: string, to: string) => { mkdirSync(join(tmp, 'assets', to), { recursive: true }); for (const f of readdirSync(from, { withFileTypes: true })) if (f.isDirectory()) link(join(from, f.name), join(to, f.name)); else linkSync(join(from, f.name), join(tmp, 'assets', to, f.name)) }
link('dist', ''); link('web/tapetes', 'web/tapetes'); link('data/imagenes', 'imagenes'); link('data/artes', 'artes')
mkdirSync(join(tmp, 'assets/data'), { recursive: true }); linkSync('data/cards.json', join(tmp, 'assets/data/cards.json'))

mkdirSync(join(tmp, 'clases'), { recursive: true })
run(join(jdk, 'bin', exe('javac')), '-encoding', 'UTF-8', '-source', '17', '-target', '17', '-Xlint:-options', '-classpath', jar, '-d', join(tmp, 'clases'), 'android/MainActivity.java')
const classes = readdirSync(join(tmp, 'clases'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.class')).map((f) => join(tmp, 'clases', f))
java('-cp', join(sdk, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '30', '--lib', jar, '--output', tmp, ...classes)
run(join(sdk, exe('aapt2')), 'compile', '--dir', 'android/res', '-o', join(tmp, 'res.zip'))
run(join(sdk, exe('aapt2')), 'link', '-I', jar, '--manifest', 'android/AndroidManifest.xml', '-o', join(tmp, 'base.apk'), join(tmp, 'res.zip'))
// Con jar y no con aapt2 -A: en Windows, aapt2 guarda los nombres con "\\" y Android no los encuentra.
run(join(jdk, 'bin', exe('jar')), '--update', '--file', join(tmp, 'base.apk'), '--no-compress', '--no-manifest', '-C', tmp, 'classes.dex', '-C', tmp, 'assets')
const inside = new Set(execFileSync(join(jdk, 'bin', exe('jar')), ['--list', '--file', join(tmp, 'base.apk')], { encoding: 'utf8', maxBuffer: 1e8 }).split(/\r?\n/))
for (const f of ['classes.dex', 'assets/index.html', 'assets/data/cards.json', 'assets/imagenes/back.png', 'assets/imagenes/OP01-001.png', 'assets/artes/OP01-001_p1.jpg', 'assets/web/tapetes/zoro.jpg']) if (!inside.has(f)) throw new Error(`Falta ${f} en el .apk`)
run(join(sdk, exe('zipalign')), '-f', '4', join(tmp, 'base.apk'), join(tmp, 'alineado.apk'))
rmSync(join(tmp, 'base.apk'))

// La firma se crea una vez. Android solo deja actualizar la aplicacion con la misma.
const store = 'android/firma/firma.p12', pass = 'android/firma/clave.txt'
if (!existsSync(store)) {
  mkdirSync('android/firma', { recursive: true }); writeFileSync(pass, randomBytes(24).toString('hex'))
  run(join(jdk, 'bin', exe('keytool')), '-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-storepass:file', pass, '-alias', 'simulador', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '20000', '-dname', 'CN=Simulador OPTCG')
}
const out = join('salida', `Simulador-One-Piece-TCG-${version}.apk`)
java('-jar', join(sdk, 'lib', 'apksigner.jar'), 'sign', '--ks', store, '--ks-pass', `file:${pass}`, '--v4-signing-enabled', 'false', '--out', out, join(tmp, 'alineado.apk'))
java('-jar', join(sdk, 'lib', 'apksigner.jar'), 'verify', '--print-certs', out)
rmSync(join(tmp, 'alineado.apk')); console.log(out)
