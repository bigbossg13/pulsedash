import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eventDays, pitAlert, pitSlots } from './pitSchedule'
import { sanitizePrefs } from './settings'

const TZ = 'America/Chicago'
// 2025-03-08 09:00 in Chicago (CST, UTC-6) is 15:00 UTC.
const at = (hhmm: string, day = '2025-03-08') => Date.parse(`${day}T${hhmm}:00-06:00`)

test('event days cover the event, or today when unknown', () => {
  assert.deepEqual(eventDays('2025-03-07', '2025-03-08', at('09:00'), TZ), ['2025-03-07', '2025-03-08'])
  assert.deepEqual(eventDays(null, null, at('09:00'), TZ), ['2025-03-08'])
})

test('appointments are placed in event time, repeat daily without a day, and change state', () => {
  const items = [
    { kind: 'judging' as const, label: '', day: '2025-03-08', time: '10:30', minutes: 10 },
    { kind: 'practice' as const, label: 'Practice slot', day: '', time: '09:05', minutes: 15 },
  ]
  const days = ['2025-03-07', '2025-03-08']
  let slots = pitSlots(items, days, at('09:00'), TZ, 10)
  assert.deepEqual(slots.map(s => [s.title, new Date(s.start).toISOString(), s.state]), [
    ['Practice slot', '2025-03-07T15:05:00.000Z', 'done'],
    ['Practice slot', '2025-03-08T15:05:00.000Z', 'soon'],
    ['Judging', '2025-03-08T16:30:00.000Z', 'later'],
  ])
  assert.equal(pitAlert(slots)?.title, 'Practice slot')
  slots = pitSlots(items, days, at('10:31'), TZ, 10)
  assert.equal(pitAlert(slots)?.state, 'now')
  assert.equal(pitAlert(pitSlots(items, days, at('12:00'), TZ, 10)), null)
})

test('pit items, batteries and specs are sanitized', () => {
  const p = sanitizePrefs({
    pitSchedule: [{ kind: 'judging', time: '25:00' }, { kind: 'nope', time: '08:15', day: 'tuesday', minutes: 9999, label: 'x'.repeat(99) }],
    batteries: ['A', 'A', '  B  ', '', 7],
    chargeMinutes: 1,
    specs: [{ label: 'Drive', value: 'Mecanum' }, { label: '', value: '' }, 'junk'],
    language: 'fr',
  })
  assert.deepEqual(p.pitSchedule, [{ kind: 'other', label: 'x'.repeat(60), day: '', time: '08:15', minutes: 480 }])
  assert.deepEqual(p.batteries, ['A', 'B'])
  assert.equal(p.chargeMinutes, 10)
  assert.deepEqual(p.specs, [{ label: 'Drive', value: 'Mecanum' }])
  assert.equal(p.language, 'en')
})
