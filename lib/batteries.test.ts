import assert from 'node:assert/strict'
import { test } from 'node:test'
import { batteriesOf, readLog, summarize } from './batteries'

test('batteries default to charged and flag the next one and full chargers', () => {
  const now = 10_000_000
  const log = readLog(JSON.stringify({
    A: { status: 'charging', since: now - 50 * 60_000 },
    B: { status: 'charged', since: now - 5 * 60_000 },
    C: { status: 'charged', since: now - 90 * 60_000 },
    D: { status: 'bogus', since: 1 },
  }))
  const list = batteriesOf(['A', 'B', 'C', 'D'], log, now, 45)
  assert.deepEqual(list.map(b => [b.name, b.status, b.probablyFull, b.next]), [
    ['A', 'charging', true, false],
    ['B', 'charged', false, false],
    ['C', 'charged', false, true],
    ['D', 'charged', false, false],
  ])
  assert.deepEqual(list.map(b => b.known), [true, true, true, false])
  assert.deepEqual(summarize(list), [['charged', 3], ['charging', 1]])
  assert.deepEqual(readLog('not json'), {})
})
