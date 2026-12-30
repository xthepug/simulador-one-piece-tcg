import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { db, precon } from '../engine/load.ts'
import { type RoomView, roomApi } from './rooms.ts'

const server = createServer(roomApi(db, 150)), deck = precon('ST01'), other = precon('ST02')
let base = ''
before(() => new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; ok() })))
after(() => { server.closeAllConnections(); server.close() })
const call = async (path: string, body?: unknown, token = '') => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-token': token }, body: body ? JSON.stringify(body) : undefined })
  return { code: r.status, data: await r.json() as any }
}
const open = async (locked = false) => {
  const a = (await call('/', { name: ' Ana ', deck, locked })).data as { id: string; token: string }
  return { ...a, view: (await call(`/${a.id}`, undefined, a.token)).data as RoomView }
}

test('sala publica: se lista, se entra una sola vez y desaparece de la lista', async () => {
  const a = await open()
  assert.deepEqual((await call('/')).data, [{ id: a.id, host: 'Ana', locked: false }])
  const b = (await call(`/${a.id}/join`, { name: '', deck: other })).data
  assert.deepEqual((await call('/')).data, []); assert.equal((await call(`/${a.id}/join`, { deck })).code, 409)
  const v = (await call(`/${a.id}`, undefined, b.token)).data as RoomView
  assert.equal(v.me, 1); assert.deepEqual(v.names, ['Ana', 'Jugador 2']); assert.equal(v.state!.prompt.kind === 'mulligan' || v.legal.length === 0, true)
})
test('sala privada: solo con el codigo, que no sale en la lista', async () => {
  const a = await open(true), code = a.view.code!, list = JSON.stringify((await call('/')).data)
  assert.match(code, /^[A-Z2-9]{6}$/); assert.ok(!list.includes(code)); assert.ok(list.includes('"locked":true'))
  assert.equal((await call(`/${a.id}/join`, { deck, code: 'XXXXXX' })).code, 403); assert.equal((await call(`/${a.id}/join`, { deck, code: code.toLowerCase() })).code, 200)
})
test('solo juega quien toca, una vez por pregunta; el nombre llega al rival y abandonar da la victoria', async () => {
  const a = await open(), b = (await call(`/${a.id}/join`, { deck: other })).data, tokens = [a.token, b.token]
  const v = (await call(`/${a.id}`, undefined, a.token)).data as RoomView, turn = v.state!.prompt.player, act = { action: { type: 'mulligan', redraw: false }, moves: v.moves }
  assert.equal((await call(`/${a.id}/act`, act, tokens[1 - turn])).code, 409); assert.equal((await call(`/${a.id}/act`, act, 'x')).code, 403)
  for (const action of [null, { type: 'endTurn' }, { type: 'choose', uids: 'x' }]) assert.equal((await call(`/${a.id}/act`, { ...act, action }, tokens[turn])).code, 400)
  assert.equal((await call(`/${a.id}/act`, act, tokens[turn])).code, 200); assert.equal((await call(`/${a.id}/act`, act, tokens[turn])).code, 409)
  const now = (await call(`/${a.id}`, undefined, a.token)).data as RoomView, waiting = call(`/${a.id}?v=${now.version}`, undefined, a.token)
  await call(`/${a.id}/name`, { name: 'Bea\n' }, b.token); assert.equal((await waiting).data.names[1], 'Bea')
  await call(`/${a.id}/leave`, {}, b.token)
  const end = (await call(`/${a.id}`, undefined, a.token)).data as RoomView; assert.equal(end.state!.winner, 0); assert.equal(end.state!.reason, 'abandono')
})
test('no acepta mazos falsos', async () => {
  for (const bad of [undefined, {}, { leader: 'constructor', main: deck.main }, { leader: deck.main[0], main: deck.main }, { ...deck, leader: `${deck.leader}_p1/../x` }, { ...deck, main: deck.main.slice(1) }, { ...deck, main: Array(50).fill(deck.main[0]) }]) assert.equal((await call('/', { deck: bad })).code, 400)
})

test('las aplicaciones pueden entrar en salas de otro PC, y las webs ajenas no', async () => {
  const server = createServer(roomApi(db)).listen(0, '127.0.0.1'); await once(server, 'listening')
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, allowed = async (origin: string, method: string) => (await fetch(at, { method, headers: { origin } })).headers.get('access-control-allow-origin')
  for (const ok of ['http://simulador.localhost', 'http://127.0.0.1:5180']) for (const m of ['GET', 'OPTIONS']) assert.equal(await allowed(ok, m), ok)
  for (const bad of ['https://otra.web', 'http://simulador.localhost.otra.web', 'http://127.0.0.1.otra.web:80']) assert.equal(await allowed(bad, 'GET'), null)
  server.close()
})
