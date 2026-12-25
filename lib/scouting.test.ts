import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchup, strengthsOf, teamForm } from './scouting'
import type { Match, TeamStats } from './types'

const team = (n: number, alliance: 'red' | 'blue', onField = true) => ({ team: n, alliance, station: 1, onField, surrogate: false, noShow: false, dq: false })
const match = (num: number, played: boolean, red: number, blue: number): Match => ({
  key: `qual-0-${num}`, level: 'qual', series: 0, number: num, label: `Q${num}`, longLabel: `Qualification ${num}`,
  scheduled: null, actual: null, posted: null, played, field: null,
  teams: [team(1, 'red'), team(2, 'red'), team(3, 'blue'), team(4, 'blue')],
  red: played ? { total: red, auto: null, teleop: null, penalty: null } : null,
  blue: played ? { total: blue, auto: null, teleop: null, penalty: null } : null,
})

test('form lists alliance scores in played matches with the result', () => {
  const f = teamForm([match(1, true, 100, 80), match(2, true, 50, 50), match(3, false, 0, 0)], 3)
  assert.deepEqual(f.scores, [{ label: 'Q1', score: 80, won: false }, { label: 'Q2', score: 50, won: null }])
})

test('matchup splits partners and opponents, skipping a sitting-out playoff team', () => {
  const m = match(1, false, 0, 0)
  m.teams.push(team(5, 'blue', false))
  assert.deepEqual(matchup(m, 1), { partners: [2], opponents: [3, 4] })
})

test('strengths need a top-quarter OPR at an event with enough teams', () => {
  const stats: Record<number, TeamStats> = {}
  for (let n = 1; n <= 8; n++) stats[n] = { opr: null, npOpr: null, autoOpr: n * 10, teleopOpr: 90 - n * 10, avg: null, dev: null, source: 'event' }
  assert.deepEqual(strengthsOf(stats, 8), ['auto'])
  assert.deepEqual(strengthsOf(stats, 1), ['teleop'])
  assert.deepEqual(strengthsOf(stats, 4), [])
  delete stats[8]
  assert.deepEqual(strengthsOf(stats, 7), [])
})
