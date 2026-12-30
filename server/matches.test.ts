import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { matchApi } from './matches.ts'

test('guarda y lista partidas, aguanta una linea rota y rechaza lo que no vale', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'partidas-')), file = join(dir, 'p.jsonl'), server = createServer(matchApi(file))
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, post = async (body: string, headers = {}) => (await fetch(url, { method: 'POST', body, headers })).status, list = async () => ((await (await fetch(url)).json()) as { id: string }[]).map((m) => m.id)
  const side = { name: 'Ana', leader: 'OP01-001', cards: {} }, m = (id: string) => JSON.stringify({ id, at: 1, winner: 0, sides: [side, side] })
  try {
    assert.deepEqual(await list(), []); assert.equal(await post(m('a')), 200)
    appendFileSync(file, '\n{"id":"rota'); assert.equal(await post(m('b')), 200); assert.deepEqual(await list(), ['a', 'b'])
    for (const bad of ['', 'null', '{}', JSON.stringify({ id: 'x', at: 1, winner: 2, sides: [side, side] }), JSON.stringify({ id: 'x', at: 1, winner: 0, sides: [side, {}] })]) assert.equal(await post(bad), 400, bad)
    assert.equal(await post('x'.repeat(50_001)), 413); assert.equal(await post(m('c'), { Origin: 'https://otra.example' }), 403); assert.deepEqual(await list(), ['a', 'b'])
  } finally { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true }) }
})
