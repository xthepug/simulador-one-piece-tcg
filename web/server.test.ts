import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serverUrl } from './server.ts'

test('la direccion del PC se completa sola', () => {
  assert.equal(serverUrl(' 192.168.1.5 '), 'http://192.168.1.5:5180')
  assert.equal(serverUrl('http://192.168.1.5:5180/'), 'http://192.168.1.5:5180')
  assert.equal(serverUrl('192.168.1.5:9000'), 'http://192.168.1.5:9000')
  assert.equal(serverUrl('https://algo.example.com'), 'https://algo.example.com')
  for (const bad of ['', '   ', 'mi pc', 'http://']) assert.equal(serverUrl(bad), undefined, bad)
})
