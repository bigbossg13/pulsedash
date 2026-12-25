import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ES } from './i18n-es'
import { matchName, ordinalIn, translate } from './i18n'
import { PIT_KIND_LABEL } from './pitSchedule'
import { BATTERY_LABEL } from './batteries'

const files = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []
})

/** Every string the display and the phone remote pass to t()/tr()/translate(). */
function usedKeys(): Set<string> {
  const keys = new Set<string>()
  for (const f of files(join(__dirname, '..', 'components'))) {
    const s = readFileSync(f, 'utf8')
    if (f.includes('/settings/') || f.endsWith('SetupClient.tsx')) continue
    for (const m of s.matchAll(/(?:\bt|\btr|translate\([^,]+,)\s*\(?'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1])
  }
  // Strings that reach the translator as values rather than literals.
  for (const v of [...Object.values(PIT_KIND_LABEL), ...Object.values(BATTERY_LABEL)]) keys.add(v)
  return keys
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()

test('every string the display uses has a Spanish translation', () => {
  const missing = [...usedKeys()].filter(k => !(k in ES))
  assert.deepEqual(missing, [])
})

test('translations keep the same placeholders', () => {
  const bad = Object.entries(ES).filter(([en, es]) => placeholders(en).join() !== placeholders(es).join()).map(([en]) => en)
  assert.deepEqual(bad, [])
})

test('translate fills placeholders and falls back to English', () => {
  assert.equal(translate('es', 'Page {n} of {total}', { n: 1, total: 3 }), 'Página 1 de 3')
  assert.equal(translate('es', 'Not translated {x}', { x: 'yet' }), 'Not translated yet')
  assert.equal(translate('en', 'Page {n} of {total}', { n: 1, total: 3 }), 'Page 1 of 3')
})

test('match names and ordinals', () => {
  assert.equal(matchName('es', 'Qualification 12'), 'Clasificatoria 12')
  assert.equal(matchName('es', 'Semifinal 2 match 1'), 'Semifinal 2, partido 1')
  assert.equal(matchName('en', 'Qualification 12'), 'Qualification 12')
  assert.equal(ordinalIn('en', 22), '22nd')
  assert.equal(ordinalIn('es', 3), '3.º')
})
