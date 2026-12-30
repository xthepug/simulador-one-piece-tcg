// El personaje de la carta, recortado y con relieve 3D, sale de ella y ataca. WebGL sin librerias.
import type { Fx, Move } from './moves.ts'

export const FIGURE_MS = 2600
/** Parte de la ilustracion que se usa: lo de debajo es la caja de texto. */
const USED = 430 / 671, COLS = 96, ROWS = 88

const VERT = `
attribute vec2 p; uniform sampler2D map; uniform vec4 pose; uniform vec4 warp; uniform vec3 place; uniform float ratio; varying vec2 uv; varying float lit;
float depth(vec2 q) { return texture2D(map, vec2(q.x, .5 + clamp(q.y, .004, .996) * .5)).r; }
void main() {
  uv = p; float d = depth(p), up = 1. - p.y;
  vec3 v = vec3((p.x - .5) * .716, (.5 - p.y) * ${USED.toFixed(4)}, (d - .5) * pose.w);
  v.z += warp.z * smoothstep(.6, 1., d);                        // lo mas cercano (puno, arma) se lanza hacia delante
  v.xy *= 1. + warp.z * .3 * smoothstep(.6, 1., d);
  v.x += warp.x * up * up + warp.w * sin(p.y * 5. + p.x * 3.) * up; // el cuerpo se inclina y ondea; la base queda fija
  v.y += warp.y * up;
  float e = .012; lit = 1. + (depth(p - vec2(e, e)) - depth(p + vec2(e, e))) * 1.4;
  float a = pose.x, b = pose.y, c = pose.z;
  v.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * v.xz; v.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * v.yz; v.xy = mat2(cos(c), sin(c), -sin(c), cos(c)) * v.xy;
  v = v * place.z; v.xy += place.xy;
  float w = 2.2 - v.z; gl_Position = vec4(v.x * 4.4 / ratio, v.y * 4.4, 0., w);
}`
const FRAG = `
precision mediump float; uniform sampler2D art; uniform sampler2D map; uniform vec4 glow; uniform float alpha; varying vec2 uv; varying float lit;
float mask(vec2 q) { return texture2D(map, vec2(q.x, clamp(q.y, .004, .996) * .5)).r; }
void main() {
  float m = smoothstep(.35, .8, mask(uv));
  m *= 1. - (1. - smoothstep(.15, .2, uv.x)) * (1. - smoothstep(.14, .18, uv.y));  // circulo del coste
  m *= 1. - smoothstep(.66, .7, uv.x) * (1. - smoothstep(.09, .12, uv.y));         // poder y atributo
  m *= 1. - smoothstep(.72, 1., length((uv - vec2(.5, .46)) / vec2(.5, .47))); // ovalo difuminado: sin cantos rectos de la carta
  float foot = smoothstep(.92, .6, uv.y);
  float rim = smoothstep(.35, .6, mask(uv)) - smoothstep(.75, 1., mask(uv + vec2(.008, 0.)) * mask(uv - vec2(.008, 0.)) * mask(uv + vec2(0., .012)));
  vec3 c = texture2D(art, vec2(uv.x, uv.y * ${USED.toFixed(4)})).rgb * lit;
  c += glow.rgb * (max(rim, 0.) * .7 + (1. - foot) * 1.2) + glow.rgb * glow.a;
  c = mix(c, vec3(1.), clamp(glow.a - .6, 0., 1.)); // nace como silueta de luz
  float a = m * foot * alpha; gl_FragColor = vec4(c * a, a);
}`

const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src })
const clamp = (t: number) => Math.max(0, Math.min(1, t))
/** 0 antes de "a", 1 despues de "b", suave entre medias. */
const ease = (t: number, a: number, b: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
/** Sube hasta "b" y vuelve a bajar en "c". */
const bump = (t: number, a: number, b: number, c: number) => ease(t, a, b) * (1 - ease(t, b, c))

interface Pose { turn: number; pitch: number; roll: number; relief: number; lean: number; stretch: number; thrust: number; wave: number; x: number; y: number; size: number; flash: number }
/** Postura en el instante t (0 a 1). El golpe de cada gesto cae en t = HIT. */
const HIT = 0.5
function poseAt(move: Move, t: number): Pose {
  const out = ease(t, 0, 0.2), o: Pose = { turn: -0.25 * out, pitch: 0, roll: 0, relief: 0.05 + 0.13 * out, lean: 0, stretch: 0, thrust: 0, wave: 0.006 * out * Math.sin(t * 26), x: 0, y: 0.03 * out, size: 0.6 + 0.85 * out, flash: 3 * (1 - ease(t, 0.06, 0.22)) }
  const back = bump(t, 0.24, 0.42, HIT), hit = ease(t, 0.44, HIT) * (1 - ease(t, 0.72, 0.95)), snap = bump(t, 0.44, HIT, 0.66)
  if (move === 'golpe') { o.turn += -0.2 * back + 0.35 * hit; o.lean = -0.1 * back + 0.09 * hit; o.thrust = 0.07 * snap; o.size += -0.2 * back + 0.3 * hit + 0.2 * snap; o.pitch = 0.14 * snap }
  else if (move === 'tajo') { o.turn += -0.2 * back + 0.45 * hit; o.roll = 0.16 * back - 0.2 * snap; o.x = -0.13 * back + 0.13 * hit; o.lean = -0.06 * back + 0.12 * snap; o.thrust = 0.07 * snap; o.size += 0.1 * hit + 0.1 * snap }
  else if (move === 'disparo') { o.turn += 0.2 * back; o.thrust = 0.06 * back; for (const h of [HIT, 0.6, 0.7]) { const r = bump(t, h - 0.02, h, h + 0.08); o.x -= 0.035 * r; o.roll += 0.05 * r; o.lean -= 0.05 * r } o.size += 0.15 * hit }
  else if (move === 'poder') { o.turn += 0.42 * ease(t, 0.2, 0.9); o.y += 0.05 * back - 0.03 * snap; o.stretch = -0.05 * back + 0.07 * snap; o.wave += 0.012 * back * Math.sin(t * 90); o.thrust = 0.08 * snap; o.size += -0.08 * back + 0.25 * hit; o.flash += 0.35 * back + 0.6 * snap }
  else { o.turn = -0.3 + 0.6 * ease(t, 0.1, 0.9); o.y += 0.025 * Math.sin(t * 12) * out; o.wave += 0.004; o.flash += 0.3 * snap; o.size += 0.1 * hit }
  if (move !== 'flotar' && move !== 'poder') o.flash += 0.5 * snap
  return o
}

/** Dibuja el efecto en 2D. "front": lo que pasa por delante del personaje. */
function effects(c: CanvasRenderingContext2D, W: number, H: number, t: number, move: Move, fx: Fx, seed: number[], front: boolean) {
  c.clearRect(0, 0, W, H); c.save(); c.translate(W / 2, H * 0.52); const R = H * 0.5
  const on = ease(t, 0.12, 0.3) * (1 - ease(t, 0.86, 1)), after = t - HIT, dark = fx.shape === 'humo'
  c.globalCompositeOperation = dark ? 'source-over' : 'lighter'; c.lineCap = 'round'
  const dot = (x: number, y: number, r: number, color: string, a: number, turn: number) => {
    c.save(); c.translate(x, y); c.rotate(turn); c.globalAlpha = Math.max(0, a); c.fillStyle = color
    if (fx.shape === 'llama' || fx.shape === 'humo') { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, color); g.addColorStop(1, `${color}00`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill() }
    else if (fx.shape === 'petalo') { c.beginPath(); c.ellipse(0, 0, r * 0.5, r * 0.24, 0, 0, 7); c.fill() }
    else if (fx.shape === 'corazon') { const q = r * 0.45; c.beginPath(); c.moveTo(0, q); c.bezierCurveTo(-q * 2, -q * 0.4, -q * 0.8, -q * 1.6, 0, -q * 0.5); c.bezierCurveTo(q * 0.8, -q * 1.6, q * 2, -q * 0.4, 0, q); c.fill() }
    else if (fx.shape === 'cristal') { c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(r * 0.2, 0); c.lineTo(0, r * 0.7); c.lineTo(-r * 0.2, 0); c.fill() }
    else if (fx.shape === 'burbuja') { c.strokeStyle = color; c.lineWidth = r * 0.12; c.beginPath(); c.arc(0, 0, r * 0.35, 0, 7); c.stroke(); c.globalAlpha *= 0.25; c.fill() }
    else { c.beginPath(); c.moveTo(-r, 0); c.lineTo(0, -r * 0.09); c.lineTo(r, 0); c.lineTo(0, r * 0.09); c.fill() }
    c.restore()
  }
  const N = seed.length / 4
  for (let i = 0; i < N; i++) {
    if ((i % 3 === 0) !== front) continue
    const [a, b, s, v] = seed.slice(i * 4, i * 4 + 4), color = fx.colors[i % fx.colors.length], big = R * (dark ? 0.32 : fx.shape === 'llama' ? 0.2 : 0.09) * (0.5 + s)
    if (fx.how === 'sube') { const l = (t * (1.1 + v) + b) % 1; dot((a - 0.5) * R * 1.7 + Math.sin(l * 6 + i) * R * 0.06, R * (0.95 - l * 1.9), big * (1 - l * 0.6), color, on * Math.sin(l * Math.PI), fx.shape === 'corazon' ? Math.sin(i + t * 8) * 0.4 : t * 4 + i) }
    else if (fx.how === 'cae') { const l = (t * (0.8 + v) + b) % 1; dot((a - 0.5) * R * 2.4, R * (l * 2 - 1), big, color, on * Math.sin(l * Math.PI), t * 5 + i) }
    else if (fx.how === 'gira') { const w = a * 6.283 + t * (5 + v * 4), r = R * (0.55 + b * 0.5) * (0.6 + 0.4 * ease(t, 0.15, 0.5)); if (Math.sin(w) > 0 === front || !dark) dot(Math.cos(w) * r * 1.15, Math.sin(w) * r * 0.32 + (s - 0.5) * R * 1.2, big, color, on * 0.8, w + 1.57) }
    else { const l = clamp((after + 0.02) / (0.18 + v * 0.3)), w = a * 6.283; if (after > -0.02 && l < 1) dot(Math.cos(w) * R * (0.15 + l * (0.8 + b * 0.7)), Math.sin(w) * R * (0.15 + l * (0.7 + b * 0.5)), big * (1.6 - l), color, (1 - l) * 0.95, w) }
  }
  if (fx.how === 'rayo') for (let i = 0; i < 6; i++) {
    if ((i % 2 === 0) !== front || Math.sin(t * 70 + i * 2.4) < 0.1) continue
    const [a, b] = seed.slice(i * 4), w = a * 6.283 + Math.floor(t * 22) * 0.9; let x = Math.cos(w) * R * 0.2, y = Math.sin(w) * R * 0.2; c.beginPath(); c.moveTo(x, y)
    for (let k = 0; k < 7; k++) { const j = Math.sin(k * 12.9 + Math.floor(t * 22) * 7.7 + i) * 0.9; x += Math.cos(w + j) * R * 0.17; y += Math.sin(w + j) * R * 0.17; c.lineTo(x, y) }
    c.globalAlpha = on * 0.5; c.strokeStyle = fx.colors[2 + (i % 2)]; c.lineWidth = R * 0.03; c.stroke(); c.globalAlpha = on * (0.6 + b * 0.4); c.strokeStyle = '#fff'; c.lineWidth = R * 0.009; c.stroke()
  }
  c.globalCompositeOperation = 'lighter'
  if (front && after > 0) {
    if (move === 'tajo') for (const [k, w] of [[0, -0.6], [0.09, 0.7]]) {
      const l = clamp((after - k) / 0.07), gone = clamp((after - k - 0.05) / 0.16); if (l <= 0 || gone >= 1) continue
      c.save(); c.rotate(w); c.globalAlpha = 1 - gone
      for (const [size, color] of [[1.25, fx.colors[Math.min(1, fx.colors.length - 1)]], [0.55, '#ffffff']] as const) { const L = R * 1.5, h = R * 0.1 * size * (1 - gone * 0.7); c.fillStyle = color; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(0, -R * 0.42 - h, -L + 2 * L * l, 0); c.quadraticCurveTo(0, -R * 0.42 + h, -L, 0); c.fill() }
      c.restore()
    }
    if (move === 'golpe') { const l = clamp(after / 0.22); for (const k of [1, 0.65]) { c.globalAlpha = (1 - l) * 0.9; c.strokeStyle = k === 1 ? '#fff' : fx.colors[1]; c.lineWidth = R * 0.07 * (1 - l) + 1; c.beginPath(); c.ellipse(0, 0, R * 1.5 * l * k, R * 1.25 * l * k, 0, 0, 7); c.stroke() }
      c.strokeStyle = '#fff'; for (let i = 0; i < 26; i++) { const w = i * 0.2417 + seed[i], r = R * (0.75 + 0.5 * l); c.globalAlpha = (1 - l) * 0.7; c.lineWidth = R * 0.012; c.beginPath(); c.moveTo(Math.cos(w) * r, Math.sin(w) * r); c.lineTo(Math.cos(w) * r * 1.7, Math.sin(w) * r * 1.7); c.stroke() } }
    if (move === 'disparo') for (const k of [0, 0.1, 0.2]) { const l = clamp((after - k) / 0.08); if (l > 0 && l < 1) { c.globalAlpha = 1 - l; c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(0, R * 0.05, R * (0.12 + 0.3 * l), 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = R * 0.03; for (let i = 0; i < 9; i++) { const w = i * 0.698 + k * 9; c.beginPath(); c.moveTo(Math.cos(w) * R * 0.2, Math.sin(w) * R * 0.2); c.lineTo(Math.cos(w) * R * (0.3 + l), Math.sin(w) * R * (0.3 + l)); c.stroke() } } }
    if (move === 'poder') { const l = clamp(after / 0.28), g = c.createRadialGradient(0, 0, 0, 0, 0, R * (0.3 + 1.3 * l)); g.addColorStop(0, `${fx.colors[0]}00`); g.addColorStop(0.75, fx.colors[1]); g.addColorStop(1, `${fx.colors[1]}00`); c.globalAlpha = (1 - l) * 0.8; c.fillStyle = g; c.fillRect(-W, -H, W * 2, H * 2) }
  }
  c.restore()
}

/** Prepara al personaje y devuelve la funcion que lo pinta en el instante t (0 a 1). Falla si no hay WebGL o imagen. */
export async function loadFigure(back: HTMLCanvasElement, body: HTMLCanvasElement, front: HTMLCanvasElement, art: string, map: string, move: Move, fx: Fx, tone: string) {
  const [a, m] = await Promise.all([image(art), image(map)])
  const gl = body.getContext('webgl', { premultipliedAlpha: true, antialias: true })
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) throw new Error('Sin WebGL')
  const prog = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? ''); gl.attachShader(prog, s) }
  gl.linkProgram(prog); gl.useProgram(prog)
  ;[a, m].forEach((img, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img) })
  const pts: number[] = []
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) pts.push((x + i) / COLS, (y + j) / ROWS)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  const u = (n: string) => gl.getUniformLocation(prog, n), rgb = [1, 3, 5].map((i) => parseInt(tone.slice(i, i + 2), 16) / 255)
  gl.uniform1i(u('art'), 0); gl.uniform1i(u('map'), 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const [pose, warp, place, ratio, glow, alpha] = ['pose', 'warp', 'place', 'ratio', 'glow', 'alpha'].map(u), seed = Array.from({ length: 280 }, () => Math.random())
  const ctx = [back, front].map((c) => c.getContext('2d')!)
  const draw = (t: number) => {
    const W = body.clientWidth, H = body.clientHeight
    for (const c of [back, body, front]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const o = poseAt(move, t)
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform4f(pose, o.turn, o.pitch, o.roll, o.relief); gl.uniform4f(warp, o.lean, o.stretch, o.thrust, o.wave); gl.uniform3f(place, o.x, o.y, o.size); gl.uniform1f(ratio, W / H)
    gl.uniform4f(glow, rgb[0], rgb[1], rgb[2], o.flash * 0.6); gl.uniform1f(alpha, ease(t, 0, 0.06) * (1 - ease(t, 0.92, 1)))
    gl.drawArrays(gl.TRIANGLES, 0, pts.length / 2)
    effects(ctx[0], W, H, t, move, fx, seed, false); effects(ctx[1], W, H, t, move, fx, seed, true)
  }
  return { draw, free: () => gl.getExtension('WEBGL_lose_context')?.loseContext() }
}
