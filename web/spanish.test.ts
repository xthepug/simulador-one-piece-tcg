import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../engine/load.ts'
import { toSpanish } from './spanish.ts'

test('ninguna carta deja palabras en ingles ni marcas internas', () => {
  const left = /\b(the|of|your|you|from|with|cards?|if|then|this|that|and|or|up|to|less|more|cost|power|have|gains?|rest|trash|draw|return|place|give|opponent|characters?|leader|cannot|effects?|deck|hand)\b|undefined|[«»‹›⟦⟧¤]/i
  for (const c of Object.values(db)) for (const t of [c.text, c.trigger]) if (t) {
    const es = toSpanish(t), bare = es.replace(/\[[^\]]*\]|\{[^}]*\}|"[^"]*"|<[^>]*>/g, '')
    assert.ok(!left.test(bare), `${c.id}: ${es}`)
    // Todas las cifras del original siguen ahi.
    const digits = (s: string) => (s.match(/\d+/g) ?? []).sort().join()
    if (!/up to 1 of your (\d+ )?(\w+ )?(Leader|\{)|your 1 |up to 1 (of )?each of|you each have|0 cards|[Tt]he 1 Character|(?:1|2) of your/.test(t)) assert.equal(digits(es), digits(t.replace(/ and another/g, '')), `${c.id}: ${es}`)
  }
})
test('ejemplos', () => {
  assert.equal(toSpanish(db['OP13-012'].text!), '[Al jugarla] Mira 4 cartas de arriba de tu mazo; revela hasta 1 carta de tipo {Alabasta} o {Straw Hat Crew} de coste 2 o más y añádela a tu mano. Después, pon el resto al fondo de tu mazo en cualquier orden.')
  assert.equal(toSpanish('[On Play] K.O. up to 1 of your opponent\'s rested Characters with 4000 power or less.'), '[Al jugarla] Deja K.O. a hasta 1 personaje girado del rival con 4000 o menos de poder.')
  assert.equal(toSpanish('If you have no Characters, this Character cannot be K.O.\'d in battle.'), 'Si no tienes ningún personaje, este personaje no puede quedar K.O. en combate.')
})
