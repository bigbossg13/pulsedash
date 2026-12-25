// Small building blocks shared by the widgets. Colour is never the only
// signal: alliances always say "Red"/"Blue", results say W/L/T, and the
// team's own rows are marked in text as well as highlighted.
import type { ReactNode } from 'react'
import type { AllianceColor, EventSnapshot, Match } from '@/lib/types'
import type { OprKind, QueueStatus, Result, Timing } from '@/lib/derive'
import type { PitPrefs } from '@/lib/settings'
import { teamOpr } from '@/lib/derive'
import { teamEpa } from '@/lib/epa'
import { useT } from '@/lib/i18n'

export interface DisplayCtx {
  snapshot: EventSnapshot
  team: number | null
  prefs: PitPrefs
  /** Ticks every second. */
  now: number
  timing: Timing
  /** `nexusStatus` is set when the queue call comes from FTC Nexus. */
  queue: (QueueStatus & { nexusStatus: string | null }) | null
  /** The team's matches in schedule order. */
  ours: Match[]
  /** Next match to be played on the field. */
  onField: Match | null
  timeZone: string | null
  oprRanks: Map<number, number>
  watch: Set<number>
  reducedMotion: boolean
}

export function teamName(ctx: DisplayCtx, n: number): string | null {
  return ctx.snapshot.teams[n]?.name ?? null
}

export function oprOf(ctx: DisplayCtx, n: number, kind: OprKind = ctx.prefs.opr): number | null {
  return teamOpr(n, ctx.snapshot.stats, ctx.snapshot.seasonStats, kind)
}

/** Whether team ratings and predictions use EPA: the setting is EPA and EPA data has arrived. */
export function usesEpa(ctx: DisplayCtx): boolean {
  return ctx.prefs.rating === 'epa' && !!ctx.snapshot.epa && Object.keys(ctx.snapshot.epa.teams).length > 0
}

export function ratingLabel(ctx: DisplayCtx): 'EPA' | 'OPR' {
  return usesEpa(ctx) ? 'EPA' : 'OPR'
}

/** The team's rating in the current mode: EPA, or OPR. */
export function ratingOf(ctx: DisplayCtx, n: number): number | null {
  return usesEpa(ctx) ? teamEpa(ctx.snapshot.epa, n) : oprOf(ctx, n)
}

export const fmt = (v: number | null | undefined, digits = 1) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(digits))

export function AllianceTag({ alliance, long = false }: { alliance: AllianceColor; long?: boolean }) {
  const tr = useT()
  return (
    <span className={`alliance-tag ${alliance}`}>
      <svg viewBox="0 0 10 10" aria-hidden focusable={false}>
        {alliance === 'red' ? <rect width="10" height="10" rx="2" fill="currentColor" /> : <circle cx="5" cy="5" r="5" fill="currentColor" />}
      </svg>
      <span className="at-word">{long ? (alliance === 'red' ? tr('Red alliance') : tr('Blue alliance')) : alliance === 'red' ? tr('Red') : tr('Blue')}</span>
      <span className="at-letter" aria-hidden>{alliance === 'red' ? 'R' : 'B'}</span>
    </span>
  )
}

export function ResultBadge({ result, score }: { result: Result; score?: string }) {
  const tr = useT()
  const letter = result === 'win' ? 'W' : result === 'loss' ? 'L' : 'T'
  const word = result === 'win' ? tr('Win') : result === 'loss' ? tr('Loss') : tr('Tie')
  return (
    <span className={`result ${result}`}>
      <span aria-hidden>{letter}</span>
      <span className="sr-only">{word}</span>
      {score ? <span className="score">{score}</span> : null}
    </span>
  )
}

export function TeamChip({ ctx, team, alliance, showOpr = true, labelled = true, flags }: {
  ctx: DisplayCtx
  team: number
  alliance?: AllianceColor
  showOpr?: boolean
  /** Say "EPA"/"OPR" in the chip; off when a column heading already says it. */
  labelled?: boolean
  flags?: string[]
}) {
  const tr = useT()
  const me = ctx.team === team
  const watch = !me && ctx.watch.has(team)
  const opr = ratingOf(ctx, team)
  const label = ratingLabel(ctx)
  const name = teamName(ctx, team)
  return (
    <li className={`team-chip ${alliance ?? ''} ${me ? 'me' : ''} ${watch ? 'watch' : ''}`}>
      <span className="n">{team}</span>
      <span className="nm">
        {name ?? tr('Unknown team')}
        {me ? <span className="sr-only"> ({tr('your team')})</span> : null}
        {watch ? <span className="sr-only"> ({tr('watched')})</span> : null}
      </span>
      {flags?.map(f => <span key={f} className="flag">{f}</span>)}
      {showOpr && opr != null ? (
        <span className="opr" title={label === 'EPA' ? tr('Expected points added') : tr('Offensive power rating')}>
          {labelled ? `${label} ` : <span className="sr-only">{label} </span>}{fmt(opr)}
        </span>
      ) : null}
    </li>
  )
}

/** Inline list of team numbers with the team and watched teams marked. */
export function TeamsInline({ ctx, teams, named = false }: { ctx: DisplayCtx; teams: number[]; named?: boolean }) {
  const tr = useT()
  return (
    <span className={`teams-inline ${named ? 'named' : ''}`}>
      {teams.map(n => {
        const me = n === ctx.team
        const watch = !me && ctx.watch.has(n)
        const name = named ? teamName(ctx, n) : null
        return (
          <span key={n} className={`t ${me ? 'me' : ''} ${watch ? 'watch' : ''}`}>
            {named ? <span className="tn-n">{n}</span> : n}
            {name ? <span className="tn-name">{name}</span> : null}
            {me ? <span className="sr-only"> ({tr('you')})</span> : null}
          </span>
        )
      })}
    </span>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="widget-empty">
      <strong>{title}</strong>
      {children}
    </div>
  )
}

export function NeedsTeam() {
  const tr = useT()
  return (
    <Empty title={tr('Pick your team to see this')}>
      <span>{tr('Open Settings and enter your team number.')}</span>
    </Empty>
  )
}
