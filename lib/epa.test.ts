import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Match } from './types'
import { epaPredictionFor, epaQuery, fetchEpa, normalizeEpa, teamEpa } from './epa'
import { sanitizePrefs } from './settings'

// Shape of a real response from ftcscout-api.mmathijs.nl (values shortened).
const raw = {
  teams: [
    { teamNumber: 11506, team: { epa: { epa: 43.6, rank: 1232, matchesPlayed: 18 } }, stats: { epa: 53.4, epaGroup: { np: 29.4, total: 53.4, auto: 9.8, dc: 19.3 } } },
    { teamNumber: 14340, team: { epa: { epa: 25.4, rank: 3251, matchesPlayed: 5 } }, stats: null },
    { teamNumber: 99999, team: { epa: null }, stats: null },
  ],
  matches: [
    { tournamentLevel: 'Quals', series: 0, matchNum: 12, epaPrediction: { redScore: 81.5, blueScore: 70.25, redWinProb: 0.66 } },
    { tournamentLevel: 'DoubleElim', series: 3, matchNum: 1, epaPrediction: { redScore: 90, blueScore: 95, redWinProb: 0.42 } },
    { tournamentLevel: 'Quals', series: 0, matchNum: 13, epaPrediction: null },
  ],
}

const match = (level: Match['level'], series: number, number: number): Match => ({
  key: `x-${number}`, level, series, number, label: '', longLabel: '', scheduled: null, actual: null, posted: null,
  played: false, field: null, teams: [], red: null, blue: null,
})

test('normalizes event EPA, season EPA and predictions', () => {
  const e = normalizeEpa(raw)
  assert.deepEqual(e.teams[11506], { event: 53.4, eventNp: 29.4, auto: 9.8, teleop: 19.3, season: 43.6, worldRank: 1232, matchesPlayed: 18 })
  assert.equal(e.teams[14340].event, null)
  assert.equal(e.teams[99999].season, null)
  assert.equal(Object.keys(e.predictions).length, 2)
})

test('event EPA wins once a team has played here, else season EPA', () => {
  const e = normalizeEpa(raw)
  assert.equal(teamEpa(e, 11506), 53.4)
  assert.equal(teamEpa(e, 14340), 25.4)
  assert.equal(teamEpa(e, 1), null)
  assert.equal(teamEpa(null, 11506), null)
})

test('predictions match schedule entries from any source', () => {
  const e = normalizeEpa(raw)
  assert.deepEqual(epaPredictionFor(e, match('qual', 0, 12)), { red: 81.5, blue: 70.25, redWin: 0.66 })
  assert.equal(epaPredictionFor(e, match('playoff', 3, 1))?.redWin, 0.42)
  assert.equal(epaPredictionFor(e, match('qual', 0, 13)), null)
  assert.equal(epaPredictionFor(e, match('qual', 0, 99)), null)
})

test('the query uses the season stats type', () => {
  assert.match(epaQuery(2026), /\.\.\. on TeamEventStats2026 \{ epa epaGroup/)
  assert.match(epaQuery(2021), /TeamEventStats2021Trad/)
})

test('fetches with one POST and reports GraphQL errors', async () => {
  const real = globalThis.fetch
  const calls: RequestInit[] = []
  try {
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      calls.push(init)
      return new Response(JSON.stringify({ data: { eventByCode: raw } }))
    }) as typeof fetch
    const e = await fetchEpa(2026, 'AUBRQ1')
    assert.equal(teamEpa(e, 11506), 53.4)
    assert.deepEqual(JSON.parse(String(calls[0].body)).variables, { season: 2026, code: 'AUBRQ1' })
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: { eventByCode: null } }))) as typeof fetch
    assert.equal(await fetchEpa(2026, 'NOPE'), null)
    globalThis.fetch = (async () => new Response(JSON.stringify({ errors: [{ message: 'boom' }] }))) as typeof fetch
    await assert.rejects(fetchEpa(2026, 'X'), /EPA: boom/)
  } finally {
    globalThis.fetch = real
  }
})

test('rating setting defaults to EPA and is validated', () => {
  assert.equal(sanitizePrefs({}, 1).rating, 'epa')
  assert.equal(sanitizePrefs({ rating: 'opr' }, 1).rating, 'opr')
  assert.equal(sanitizePrefs({ rating: 'elo' }, 1).rating, 'epa')
})
