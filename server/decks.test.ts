import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { deckApi, validName } from './decks.ts'

const dir = mkdtempSync(join(tmpdir(), 'mazos-')), sim = mkdtempSync(join(tmpdir(), 'optcgsim-'))
writeFileSync(join(sim, 'Zoro.deck'), '1xOP01-001\n')
const server = createServer(deckApi(dir, sim))
let port = 0
before(() => new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => { port = (server.address() as AddressInfo).port; ok() })))
after(() => { server.close(); rmSync(dir, { recursive: true }); rmSync(sim, { recursive: true }) })
const call = (method: string, path: string, body = '', headers: Record<string, string> = {}) => new Promise<{ code: number; data: any }>((ok, no) => {
  const r = request({ host: '127.0.0.1', port, method, path, headers }, (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => ok({ code: res.statusCode!, data: JSON.parse(t) })) })
  r.on('error', no); r.end(body)
})

test('guarda, sobrescribe, lista y manda a la papelera', async () => {
  assert.equal((await call('PUT', '/' + encodeURIComponent('Piñata 2 (azul)'), 'a')).code, 200)
  await call('PUT', '/' + encodeURIComponent('Piñata 2 (azul)'), 'b'); assert.deepEqual((await call('GET', '/')).data, [{ name: 'Piñata 2 (azul)', text: 'b' }])
  assert.equal((await call('DELETE', '/' + encodeURIComponent('Piñata 2 (azul)'))).code, 200); assert.deepEqual((await call('GET', '/')).data, [])
  const [f] = readdirSync(join(dir, 'papelera')); assert.equal(readFileSync(join(dir, 'papelera', f), 'utf8'), 'b')
  assert.equal((await call('DELETE', '/nada')).code, 404)
})
test('lee los mazos de OPTCGSim', async () => assert.deepEqual((await call('GET', '/optcgsim')).data, [{ name: 'Zoro', text: '1xOP01-001\n' }]))
test('no sale de su carpeta ni acepta nombres peligrosos, listas enormes u otras webs', async () => {
  for (const n of ['..%2Fmalo', '..%5Cmalo', 'C%3Amalo', '.oculto', 'fin.', 'CON', 'nul.txt', '', 'a'.repeat(61)]) assert.equal((await call('PUT', '/' + n, 'x')).code, 400, n)
  assert.equal((await call('PUT', '/grande', 'x'.repeat(20_001))).code, 413)
  assert.equal((await call('PUT', '/a', 'x', { Origin: 'https://otra.example' })).code, 403); assert.equal((await call('GET', '/', '', { Host: 'otra.example' })).code, 403)
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.deck')), []); assert.ok(validName('Patitos low cost'))
})
