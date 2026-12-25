'use client'
// Widgets about your team's matches: next match, standing, match preview,
// your schedule and the last result.
import type { Match } from '@/lib/types'
import { formatClock, formatDuration, formatRelative } from '@/lib/time'
import { ordinal, predict, record, resultFor, sides } from '@/lib/derive'
import { AllianceTag, Empty, ResultBadge, TeamChip, TeamsInline, fmt, oprOf, ratingLabel, ratingOf, teamName, usesEpa, type DisplayCtx } from '../ui'
import { epaPredictionFor } from '@/lib/epa'
import { BellIcon, ClockIcon, FieldIcon } from '../icons'

// ── Next match ───────────────────────────────────────────────────────────────

export function NextMatch({ ctx }: { ctx: DisplayCtx }) {
  const team = ctx.team!
  const q = ctx.queue
  const clock = (t: number | null) => formatClock(t, ctx.timeZone, ctx.prefs.clock)
  if (!ctx.snapshot.matches.length) {
    return <Empty title="Schedule not posted yet"><span>Your matches show up here as soon as the event publishes its schedule.</span></Empty>
  }
  if (!q?.match) {
    const r = record(ctx.snapshot.matches, team)
    return ctx.ours.length ? (
      <Empty title="No more scheduled matches">
        <span>Qualification record {r.wins}-{r.losses}-{r.ties}. Playoff matches appear here once alliances are set.</span>
      </Empty>
    ) : (
      <Empty title={`No matches for team ${team}`}><span>Check the team number in Settings.</span></Empty>
    )
  }
  const m = q.match
  const s = sides(m, team)
  const est = q.estimatedStart
  let main: string
  let sub: string
  let icon = <ClockIcon className="q-icon" />
  switch (q.kind) {
    case 'on-field':
      main = 'On the field now'
      sub = 'Good luck!'
      icon = <FieldIcon className="q-icon" />
      break
    case 'now':
      main = q.nexusStatus === 'On deck' ? 'On deck' : 'Queue now'
      sub = est != null ? `${m.label} starts ${formatRelative(est, ctx.now)}, about ${clock(est)}` : `${m.label} is coming up`
      icon = <BellIcon className="q-icon" />
      break
    case 'soon':
      main = `Queue in ${formatDuration(Math.max(0, (q.queueAt ?? ctx.now) - ctx.now))}`
      sub = `At ${clock(q.queueAt)} · match about ${clock(est)}`
      icon = <BellIcon className="q-icon" />
      break
    default:
      main = q.matchesAway === 1 ? '1 match away' : `${q.matchesAway ?? '?'} matches away`
      sub = est != null ? `Starts about ${clock(est)} (${formatRelative(est, ctx.now)})` : 'Start time not scheduled'
  }
  if (q.nexusStatus) sub = `${sub} · called by Nexus`
  const delayed = m.scheduled != null && est != null && Math.abs(est - m.scheduled) >= 60_000
  return (
    <div>
      <div className="nm-top">
        <div>
          <div className="nm-title">{m.longLabel}</div>
          {m.field && (ctx.snapshot.event?.fieldCount ?? 1) > 1 ? <div className="nm-sub">Field {m.field}</div> : null}
        </div>
        {s.alliance ? <AllianceTag alliance={s.alliance} long /> : null}
      </div>
      <div className={`queue ${q.kind}`}>
        {icon}
        <div className="q-text">
          <span className="q-main">{main}</span>
          <span className="q-sub">{sub}</span>
        </div>
      </div>
      <div className="nm-grid">
        <div>
          <h3><span>With</span><span className="rl">{ratingLabel(ctx)}</span></h3>
          <ul className="chip-list">
            {s.partners.length
              ? s.partners.map(t => <TeamChip key={t.team} ctx={ctx} team={t.team} alliance={s.alliance!} flags={chipFlags(t)} labelled={false} />)
              : <li className="muted">No partner</li>}
          </ul>
        </div>
        <div>
          <h3><span>Against</span><span className="rl">{ratingLabel(ctx)}</span></h3>
          <ul className="chip-list">
            {s.opponents.map(t => <TeamChip key={t.team} ctx={ctx} team={t.team} alliance={t.alliance} flags={chipFlags(t)} labelled={false} />)}
          </ul>
        </div>
      </div>
      <div className="nm-times">
        <span>Scheduled <strong>{clock(m.scheduled)}</strong></span>
        {delayed ? <span>Estimated <strong>{clock(est)}</strong></span> : null}
      </div>
    </div>
  )
}

function chipFlags(t: Match['teams'][number]): string[] {
  const f: string[] = []
  if (!t.onField) f.push('Sits out')
  if (t.surrogate) f.push('Surrogate')
  return f
}

// ── Standing ─────────────────────────────────────────────────────────────────

export function TeamStatus({ ctx }: { ctx: DisplayCtx }) {
  const team = ctx.team!
  const { rankings, stats, seasonStats, provenance } = ctx.snapshot
  const row = rankings.find(r => r.team === team)
  const rec = row?.wins != null ? { wins: row.wins, losses: row.losses ?? 0, ties: row.ties ?? 0 } : record(ctx.snapshot.matches, team)
  const played = row?.played ?? ctx.ours.filter(m => m.played && m.level === 'qual').length
  const ev = stats[team]
  const opr = ev?.source === 'event' ? (ctx.prefs.opr === 'np' ? ev.npOpr : ev.opr) : null
  const oprRank = ctx.oprRanks.get(team)
  const season = seasonStats[team]
  return (
    <div>
      <div className="big-rank">
        {row ? (
          <>
            <span className="r">{ordinal(row.rank)}</span>
            <span className="of">of {rankings.length} teams</span>
          </>
        ) : (
          <span className="r" style={{ fontSize: '2rem' }}>Not ranked yet</span>
        )}
      </div>
      <div className="stat-grid">
        <div className="stat">
          <span className="l">Ranking score</span>
          <span className="v">{fmt(row?.rankingScore, 2)}</span>
        </div>
        <div className="stat">
          <span className="l">Record</span>
          <span className="v">{rec.wins}-{rec.losses}-{rec.ties}</span>
          <span className="r"><span className="sr-only">wins, losses, ties; </span>{played} played</span>
        </div>
        <div className="stat">
          <span className="l">Event OPR</span>
          <span className="v">{fmt(opr)}</span>
          <span className="r">{oprRank ? `${ordinal(oprRank)} at event` : 'After first match'}{ctx.prefs.opr === 'np' ? ' · no penalties' : ''}</span>
        </div>
        {ctx.snapshot.epa?.teams[team] ? (
          <div className="stat">
            <span className="l">EPA</span>
            <span className="v">{fmt(ctx.snapshot.epa.teams[team].event ?? ctx.snapshot.epa.teams[team].season)}</span>
            <span className="r">
              {ctx.snapshot.epa.teams[team].event != null ? 'At this event' : 'Season'}
              {ctx.snapshot.epa.teams[team].worldRank ? ` · season #${ctx.snapshot.epa.teams[team].worldRank} in the world` : ''}
            </span>
          </div>
        ) : null}
        <div className="stat">
          <span className="l">Season OPR</span>
          <span className="v">{fmt(season?.total.value)}</span>
          <span className="r">{season?.total.rank ? `#${season.total.rank}${season.count ? ` of ${season.count}` : ''} in the world` : 'No season data'}</span>
        </div>
      </div>
      <p className="hint" style={{ marginTop: '0.75rem' }}>
        {provenance.rankings === 'ftcEvents' ? 'Official rankings from FTC Events.' : provenance.rankings === 'ftcscout' ? 'Rankings from FTCScout.' : 'Rankings appear after the first matches.'}
      </p>
    </div>
  )
}

// ── Match preview ────────────────────────────────────────────────────────────

/** Your next match, or the next match on the field when no team is set. */
export function previewMatch(ctx: DisplayCtx): Match | null {
  return ctx.team != null ? ctx.queue?.match ?? null : ctx.onField
}

export function MatchPreview({ ctx }: { ctx: DisplayCtx }) {
  const m = previewMatch(ctx)
  if (!m) return <Empty title="Nothing to preview"><span>{ctx.team != null ? 'Your next match will show here.' : 'The next match on the field will show here.'}</span></Empty>
  const epaP = usesEpa(ctx) ? epaPredictionFor(ctx.snapshot.epa, m) : null
  const p = epaP ? { red: epaP.red, blue: epaP.blue, redWin: epaP.redWin, missing: [] as number[] } : predict(m, ctx.snapshot.stats, ctx.snapshot.seasonStats, ctx.prefs.opr)
  const label = epaP ? 'EPA' : 'OPR'
  const epaTeam = (n: number) => ctx.snapshot.epa?.teams[n]
  const redPct = p.redWin != null ? Math.round(p.redWin * 100) : null
  const rows = (alliance: 'red' | 'blue') => m.teams.filter(t => t.alliance === alliance && t.onField)
  const s = (n: number) => ctx.snapshot.stats[n]
  return (
    <div>
      <div className="versus">
        <div className="side red">
          <AllianceTag alliance="red" />
          <span className="score num">{fmt(p.red, 0)}</span>
          <span className="sr-only">predicted points</span>
        </div>
        <span className="vs" aria-hidden>vs</span>
        <div className="side blue">
          <span style={{ alignSelf: 'flex-end' }}><AllianceTag alliance="blue" /></span>
          <span className="score num">{fmt(p.blue, 0)}</span>
          <span className="sr-only">predicted points</span>
        </div>
      </div>
      {redPct != null ? (
        <>
          <div className="winbar" role="img" aria-label={`Win chance: red ${redPct} percent, blue ${100 - redPct} percent`}>
            <span className="red" style={{ width: `${redPct}%` }} />
            <span className="blue" style={{ width: `${100 - redPct}%` }} />
          </div>
          <div className="winbar-labels" aria-hidden>
            <span className="side-red">Red {redPct}%</span>
            <span className="side-blue">Blue {100 - redPct}%</span>
          </div>
        </>
      ) : null}
      <table className="table breakdown">
        <caption className="sr-only">{label} of each team in {m.longLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Team</th>
            <th scope="col" className="r">{label}</th>
            <th scope="col" className="r opt">Auto</th>
            <th scope="col" className="r opt">Teleop</th>
          </tr>
        </thead>
        <tbody>
          {(['red', 'blue'] as const).flatMap(a => rows(a).map(t => (
            <tr key={t.team} className={t.team === ctx.team ? 'me' : ctx.watch.has(t.team) ? 'watch' : ''}>
              <td>
                <span className={a === 'red' ? 'side-red' : 'side-blue'}>{a === 'red' ? 'R' : 'B'}</span>{' '}
                <span className="tn">{t.team}</span> <span className="tname">{teamName(ctx, t.team) ?? ''}</span>
                <span className="sr-only">, {a} alliance</span>
              </td>
              <td className="r">{fmt(epaP ? ratingOf(ctx, t.team) : oprOf(ctx, t.team))}</td>
              <td className="r opt">{fmt(epaP ? epaTeam(t.team)?.auto : s(t.team)?.autoOpr)}</td>
              <td className="r opt">{fmt(epaP ? epaTeam(t.team)?.teleop : s(t.team)?.teleopOpr)}</td>
            </tr>
          )))}
        </tbody>
      </table>
      <p className="hint preview-note" style={{ marginTop: '0.5rem' }}>
        {epaP
          ? 'EPA prediction from FTCScout (ftcscout.mmathijs.nl), without penalty points.'
          : `Estimate from ${ctx.prefs.opr === 'np' ? 'no-penalty ' : ''}OPR${p.missing.length ? `; no data yet for ${p.missing.join(', ')}` : ''}.`}
      </p>
    </div>
  )
}

// ── Our matches ──────────────────────────────────────────────────────────────

export function OurSchedule({ ctx }: { ctx: DisplayCtx }) {
  const team = ctx.team!
  if (!ctx.ours.length) return <Empty title="No matches yet"><span>Your matches appear once the schedule is published.</span></Empty>
  const next = ctx.queue?.match?.key
  return (
    <table className="table">
      <caption className="sr-only">Matches for team {team}</caption>
      <thead>
        <tr>
          <th scope="col">Match</th>
          <th scope="col">Time</th>
          <th scope="col">Alliance &amp; partner</th>
          <th scope="col">Against</th>
          <th scope="col" className="r">Result</th>
        </tr>
      </thead>
      <tbody>
        {ctx.ours.map(m => {
          const s = sides(m, team)
          const res = resultFor(m, team)
          const mine = s.alliance === 'red' ? m.red : m.blue
          const theirs = s.alliance === 'red' ? m.blue : m.red
          const est = ctx.timing.estimates.get(m.key)
          const t = m.played ? m.actual ?? m.scheduled : ctx.prefs.adjustForDelay ? est ?? m.scheduled : m.scheduled
          return (
            <tr key={m.key} data-key={m.key} className={m.key === next ? 'next' : ''} aria-current={m.key === next ? 'true' : undefined}>
              <td><strong>{m.label}</strong>{m.key === next ? <span className="sr-only"> (next)</span> : null}</td>
              <td className="num">{!m.played && est != null && ctx.prefs.adjustForDelay ? '~' : ''}{formatClock(t, ctx.timeZone, ctx.prefs.clock)}</td>
              <td>
                <span className="alliance-cell">
                  {s.alliance ? <AllianceTag alliance={s.alliance} /> : null}
                  <span className="sr-only">with</span>
                  <TeamsInline ctx={ctx} teams={s.partners.map(p => p.team)} named />
                </span>
              </td>
              <td><TeamsInline ctx={ctx} teams={s.opponents.map(p => p.team)} named /></td>
              <td className="r">
                {res && mine && theirs ? <ResultBadge result={res} score={`${mine.total}–${theirs.total}`} /> : m.key === next ? <span className="badge soon">Next</span> : <span className="muted">–</span>}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ── Last result ──────────────────────────────────────────────────────────────

export function LastResult({ ctx }: { ctx: DisplayCtx }) {
  const team = ctx.team!
  const m = [...ctx.ours].reverse().find(x => x.played && x.red && x.blue)
  if (!m || !m.red || !m.blue) return <Empty title="No results yet"><span>The score breakdown of your latest match shows here.</span></Empty>
  const res = resultFor(m, team)
  const s = sides(m, team)
  const rows: [string, (a: NonNullable<Match['red']>) => number | null][] = [
    ['Auto', a => a.auto],
    ['Teleop', a => a.teleop],
    ['Penalty points received', a => a.penalty],
    ['Total', a => a.total],
  ]
  return (
    <div>
      <div className="nm-top">
        <div>
          <div className="nm-title" style={{ fontSize: 'clamp(1.4rem, 2vw, 2.25rem)' }}>{m.longLabel}</div>
          <div className="nm-sub">You were {s.alliance}{s.partners.length ? ` with ${s.partners.map(p => p.team).join(', ')}` : ''}</div>
        </div>
        {res ? <ResultBadge result={res} /> : null}
      </div>
      <table className="table breakdown">
        <caption className="sr-only">Score breakdown for {m.longLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Points</th>
            <th scope="col" className="r"><span className="side-red">Red</span></th>
            <th scope="col" className="r"><span className="side-blue">Blue</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get]) => (
            <tr key={label} className={label === 'Total' ? 'total' : ''}>
              <th scope="row">{label}</th>
              <td className="r">{fmt(get(m.red!), 0)}</td>
              <td className="r">{fmt(get(m.blue!), 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
