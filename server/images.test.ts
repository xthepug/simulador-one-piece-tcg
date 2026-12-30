import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { db } from '../engine/load.ts'
import arts from '../data/artes.json' with { type: 'json' }
import { imageFiles } from './images.ts'

const first = (path: string) => imageFiles(path).find((f) => existsSync(join('data', f)))
// Sin imagen en OPTCGSim ni en la web oficial.
const NONE = ['EB06-011', 'EB06-051', 'EB06-059']
test('el proyecto trae las imagenes de todas las cartas y sus artes', () => {
  const keys = Object.keys(db).flatMap((id) => [id, ...((arts as Record<string, string[]>)[id] ?? []).map((a) => `${id}_${a}`)])
  assert.deepEqual(keys.filter((k) => !first(`/${k}`) || !first(`/${k}_small`)), NONE)
  for (const k of ['back', 'don', 'donback']) assert.ok(first(`/${k}`), k)
})
test('un arte que falta sale con el normal, y no se puede pedir otra cosa', () => {
  assert.equal(first('/OP01-001_z9_small'), join('imagenes', 'OP01-001_small.jpg'))
  for (const bad of ['/../cards', '/OP01-001/..', '/', '/partidas']) assert.deepEqual(imageFiles(bad), [])
})
