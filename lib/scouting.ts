// Numbers for the opponent cards and the season trend, worked out from the
// event data already on the display.
import type { Match, TeamStats } from './types'
import { allianceOf } from './derive'

export interface TeamForm {
  /** The team's alliance scores in its played matches, oldest first. */
  scores: { label: string; score: number; won: boolean | null }[]
  played: number
}

/** A team's played matches at this event, and its alliance score in each. */
export function teamForm(matches: Match[], team: number): TeamForm {
  const scores: TeamForm['scores'] = []
  for (const m of matches) {
    if (!m.played) continue
    const t = m.teams.find(x => x.team === team && x.onField)
    if (!t) continue
    const mine = t.alliance === 'red' ? m.red : m.blue
    const theirs = t.alliance === 'red' ? m.blue : m.red
    if (!mine) continue
    scores.push({ label: m.label, score: mine.total, won: theirs ? (mine.total === theirs.total ? null : mine.total > theirs.total) : null })
  }
  return { scores, played: scores.length }
}

export type Strength = 'auto' | 'teleop'

/**
 * What a team stands out at: auto or teleop OPR in the top quarter of the
 * event. Needs at least eight teams with stats so a small event doesn't call
 * everyone strong.
 */
export function strengthsOf(stats: Record<number, TeamStats>, team: number): Strength[] {
  const out: Strength[] = []
  const all = Object.values(stats)
  for (const [kind, key] of [['auto', 'autoOpr'], ['teleop', 'teleopOpr']] as const) {
    const mine = stats[team]?.[key]
    const values = all.map(s => s[key]).filter((v): v is number => v != null).sort((a, b) => b - a)
    if (mine == null || values.length < 8) continue
    if (mine >= values[Math.floor(values.length / 4) - 1]) out.push(kind)
  }
  return out
}

/** Partners and opponents of `team` in a match. */
export function matchup(match: Match, team: number): { partners: number[]; opponents: number[] } {
  const side = allianceOf(match, team)
  const onField = match.teams.filter(t => t.onField !== false)
  return {
    partners: onField.filter(t => t.alliance === side && t.team !== team).map(t => t.team),
    opponents: onField.filter(t => t.alliance !== side).map(t => t.team),
  }
}
