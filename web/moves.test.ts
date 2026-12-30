import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../engine/load.ts'
import { moveOf } from './moves.ts'

test('cada personaje entra con su gesto y su poder', () => {
  const how = (id: string) => { const { move, fx } = moveOf(db[id]); return [move, fx.shape] }
  assert.deepEqual(how('OP02-013'), ['poder', 'llama']) // Ace
  assert.deepEqual(how('OP04-060'), ['poder', 'humo']) // Crocodile
  assert.deepEqual(how('OP10-046'), ['tajo', 'chispa']) // Kyros
  assert.deepEqual(how('EB01-006'), ['golpe', 'petalo']) // Chopper
})
