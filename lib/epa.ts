// EPA (Expected Points Added) from the FTCScout mirror at ftcscout.mmathijs.nl,
// which runs the same API as FTCScout plus EPA ratings and match predictions.
// EPA is a rating that updates after every match, so unlike OPR it is useful
// from a team's first match and carries over between events in a season.
//
// One query per poll returns, for the whole event: each team's event EPA and
// season EPA with world rank, and an EPA prediction (expected scores and win
// chance) for every match. The mirror allows browser requests (CORS *) and
// needs no key. Its rules ask for at most about one request a second and say
// EPA updates at most once a minute, so it is polled no faster than that.
import type { Match } from './types'
import { fetchJson } from './http'

export const EPA_URL = process.env.NEXT_PUBLIC_EPA_URL || 'https://ftcscout-api.mmathijs.nl/graphql'

export interface TeamEpa {
  /** Event EPA, including penalty points (null before the team plays here). */
  event: number | null
  /** Event EPA without penalty points. */
  eventNp: number | null
  auto: number | null
  teleop: number | null
  /** Season EPA and world rank. */
  season: number | null
  worldRank: number | null
  matchesPlayed: number | null
}

export interface EpaPrediction {
  red: number
  blue: number
  /** Chance red wins, 0–1. */
  redWin: number
}

export interface EpaData {
  teams: Record<number, TeamEpa>
  /** Keyed by matchKey(). */
  predictions: Record<string, EpaPrediction>
}

/** Seasons whose stats type has a Trad/Remote split (the pandemic seasons). */
const TRAD_SEASONS = new Set([2020, 2021])

export function epaQuery(season: number): string {
  const s = Number(season)
  const statsType = `TeamEventStats${s}${TRAD_SEASONS.has(s) ? 'Trad' : ''}`
  return `query PulseDashEpa($season: Int!, $code: String!) {
  eventByCode(season: $season, code: $code) {
    teams {
      teamNumber
      team { epa(season: $season) { epa rank matchesPlayed } }
      stats { ... on ${statsType} { epa epaGroup { np total auto dc } } }
    }
    matches { tournamentLevel series matchNum epaPrediction { redScore blueScore redWinProb } }
  }
}`
}

/** "qual-12", "playoff-3-1": the same key for a match from any source. */
export function matchKey(level: Match['level'], series: number, number: number): string {
  return level === 'qual' ? `qual-${number}` : `playoff-${series}-${number}`
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function normalizeEpa(raw: Raw): EpaData {
  const teams: Record<number, TeamEpa> = {}
  for (const t of raw?.teams ?? []) {
    const n = num(t?.teamNumber)
    if (n == null) continue
    const g = t?.stats?.epaGroup
    teams[n] = {
      event: num(t?.stats?.epa) ?? num(g?.total),
      eventNp: num(g?.np),
      auto: num(g?.auto),
      teleop: num(g?.dc),
      season: num(t?.team?.epa?.epa),
      worldRank: num(t?.team?.epa?.rank),
      matchesPlayed: num(t?.team?.epa?.matchesPlayed),
    }
  }
  const predictions: Record<string, EpaPrediction> = {}
  for (const m of raw?.matches ?? []) {
    const p = m?.epaPrediction
    const red = num(p?.redScore)
    const blue = num(p?.blueScore)
    const redWin = num(p?.redWinProb)
    if (red == null || blue == null || redWin == null) continue
    const level: Match['level'] = m.tournamentLevel === 'Quals' ? 'qual' : 'playoff'
    predictions[matchKey(level, num(m.series) ?? 0, num(m.matchNum) ?? 0)] = { red, blue, redWin }
  }
  return { teams, predictions }
}

export async function fetchEpa(season: number, code: string, signal?: AbortSignal): Promise<EpaData | null> {
  const json = await fetchJson<{ data?: { eventByCode: Raw }; errors?: { message: string }[] }>(EPA_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ operationName: 'PulseDashEpa', query: epaQuery(season), variables: { season, code } }),
    signal,
    timeoutMs: 20_000,
  })
  if (json.errors?.length) throw new Error(`EPA: ${json.errors[0].message}`)
  return json.data?.eventByCode ? normalizeEpa(json.data.eventByCode) : null
}

/** The EPA prediction for a match from any source (qualifications by number, playoffs by series and game). */
export function epaPredictionFor(epa: EpaData | null | undefined, match: Match): EpaPrediction | null {
  return epa?.predictions[matchKey(match.level, match.series, match.number)] ?? null
}

/** The EPA to show for a team: event EPA once it has played here, else its season EPA. */
export function teamEpa(epa: EpaData | null | undefined, team: number): number | null {
  const t = epa?.teams[team]
  return t ? t.event ?? t.season : null
}

/** One of a team's events this season, with its EPA, OPR and average score there. */
export interface SeasonEvent {
  code: string
  name: string
  start: string | null
  epa: number | null
  npOpr: number | null
  avg: number | null
}

export function seasonTrendQuery(season: number): string {
  const s = Number(season)
  const statsType = `TeamEventStats${s}${TRAD_SEASONS.has(s) ? 'Trad' : ''}`
  return `query PulseDashTrend($number: Int!, $season: Int!) {
  teamByNumber(number: $number) {
    events(season: $season) {
      event { code name start }
      stats { ... on ${statsType} { epa opr { totalPointsNp } avg { totalPointsNp } } }
    }
  }
}`
}

/** Events the team has stats for, oldest first. Events with no matches played yet are left out. */
export function normalizeTrend(raw: Raw): SeasonEvent[] {
  const events: SeasonEvent[] = []
  for (const e of raw?.teamByNumber?.events ?? []) {
    const st = e?.stats
    if (!st || typeof e?.event?.code !== 'string') continue
    events.push({
      code: e.event.code,
      name: typeof e.event.name === 'string' ? e.event.name : e.event.code,
      start: typeof e.event.start === 'string' ? e.event.start : null,
      epa: num(st.epa),
      npOpr: num(st.opr?.totalPointsNp),
      avg: num(st.avg?.totalPointsNp),
    })
  }
  return events.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.code.localeCompare(b.code))
}

export async function fetchSeasonTrend(team: number, season: number, signal?: AbortSignal): Promise<SeasonEvent[]> {
  const json = await fetchJson<{ data?: Raw; errors?: { message: string }[] }>(EPA_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ operationName: 'PulseDashTrend', query: seasonTrendQuery(season), variables: { number: team, season } }),
    signal,
    timeoutMs: 20_000,
  })
  if (json.errors?.length) throw new Error(`EPA: ${json.errors[0].message}`)
  return normalizeTrend(json.data)
}
