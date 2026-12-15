// Playoff bracket from the schedule. FTC playoffs are double elimination
// ("Playoff N" matches, one game each) ending in a best-of-three final; older
// events used best-of-three semifinals. Seeds come from the alliance list.
import type { AllianceColor, AllianceSelection, Match } from './types'
import { winner } from './derive'

export interface BracketSide {
  /** Alliance seed, when it can be matched to the alliance list. */
  seed: number | null
  teams: number[]
}

export interface BracketSeries {
  key: string
  /** "Match 3", "Semifinal 1", "Final". */
  title: string
  kind: 'match' | 'semifinal' | 'final'
  games: Match[]
  red: BracketSide
  blue: BracketSide
  redWins: number
  blueWins: number
  /** Decided winner of the series, or null while it's undecided. */
  winner: AllianceColor | null
  scheduled: number | null
}

export interface AllianceStanding {
  seed: number | null
  teams: number[]
  wins: number
  losses: number
  status: 'alive' | 'out' | 'champion'
}

function seriesKey(m: Match): { key: string; kind: BracketSeries['kind']; title: string } {
  if (m.label.startsWith('F')) return { key: 'F', kind: 'final', title: 'Final' }
  if (m.label.startsWith('SF')) return { key: `SF${m.series}`, kind: 'semifinal', title: `Semifinal ${m.series}` }
  return { key: `M${m.series}`, kind: 'match', title: `Match ${m.series}` }
}

function sideOf(m: Match, color: AllianceColor, alliances: AllianceSelection[]): BracketSide {
  const teams = m.teams.filter(t => t.alliance === color).sort((a, b) => a.station - b.station).map(t => t.team)
  const idx = alliances.findIndex(a => teams.some(t => a.teams.includes(t)))
  const a = idx >= 0 ? alliances[idx] : null
  return { seed: a ? a.number ?? idx + 1 : null, teams: a ? a.teams : teams }
}

export function buildBracket(sorted: Match[], alliances: AllianceSelection[]): { series: BracketSeries[]; standings: AllianceStanding[] } {
  const groups = new Map<string, BracketSeries>()
  for (const m of sorted) {
    if (m.level !== 'playoff') continue
    const { key, kind, title } = seriesKey(m)
    let s = groups.get(key)
    if (!s) {
      s = { key, title, kind, games: [], red: sideOf(m, 'red', alliances), blue: sideOf(m, 'blue', alliances), redWins: 0, blueWins: 0, winner: null, scheduled: m.scheduled }
      groups.set(key, s)
    }
    s.games.push(m)
  }

  for (const s of groups.values()) {
    for (const g of s.games) {
      const w = winner(g)
      if (w === 'red') s.redWins++
      if (w === 'blue') s.blueWins++
    }
    if (s.kind === 'match') {
      // One game decides it; a replayed game replaces the earlier one.
      const last = [...s.games].reverse().find(g => winner(g) && winner(g) !== 'tie')
      s.winner = last ? (winner(last) as AllianceColor) : null
    } else if (s.redWins >= 2 || s.blueWins >= 2) {
      s.winner = s.redWins > s.blueWins ? 'red' : 'blue'
    }
  }

  const series = [...groups.values()].sort((a, b) => (a.scheduled ?? Infinity) - (b.scheduled ?? Infinity) || a.key.localeCompare(b.key, 'en', { numeric: true }))

  // Standings: double elimination knocks an alliance out at its second
  // series loss; losing a final or a semifinal series knocks it out at once.
  const byKey = new Map<string, AllianceStanding>()
  const standing = (side: BracketSide) => {
    const k = side.teams.slice().sort((a, b) => a - b).join(',')
    let st = byKey.get(k)
    if (!st) {
      st = { seed: side.seed, teams: side.teams, wins: 0, losses: 0, status: 'alive' }
      byKey.set(k, st)
    }
    return st
  }
  for (const s of series) {
    const red = standing(s.red)
    const blue = standing(s.blue)
    if (!s.winner) continue
    const [won, lost] = s.winner === 'red' ? [red, blue] : [blue, red]
    won.wins++
    lost.losses++
    if (s.kind !== 'match' || lost.losses >= 2) lost.status = 'out'
    if (s.kind === 'final') won.status = 'champion'
  }
  // Many events list the final as just another playoff match ("M14"), so
  // once every series is decided the last alliance still in is the champion.
  const played = [...byKey.values()]
  const alive = played.filter(a => a.status !== 'out')
  if (series.length && series.every(s => s.winner) && alive.length === 1 && played.length > 1) alive[0].status = 'champion'
  for (const [i, a] of alliances.entries()) standing({ seed: a.number ?? i + 1, teams: a.teams })
  const standings = [...byKey.values()].sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99))
  return { series, standings }
}
