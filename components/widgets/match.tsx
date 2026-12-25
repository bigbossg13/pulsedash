'use client'
// Widgets about your team's matches: next match, standing, match preview,
// your schedule and the last result.
import type { Match } from '@/lib/types'
import { formatClock, formatDuration, formatRelative } from '@/lib/time'
import { predict, record, resultFor, sides } from '@/lib/derive'
import { AllianceTag, Empty, ResultBadge, TeamChip, TeamsInline, fmt, oprOf, ratingLabel, ratingOf, teamName, usesEpa, type DisplayCtx } from '../ui'
import { epaPredictionFor } from '@/lib/epa'
import { BellIcon, ClockIcon, FieldIcon } from '../icons'
import { matchName, ordinalIn, useLang, useT } from '@/lib/i18n'

// ── Next match ───────────────────────────────────────────────────────────────

export function NextMatch({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const lang = useLang()
  const team = ctx.team!
  const q = ctx.queue
  const clock = (t: number | null) => formatClock(t, ctx.timeZone, ctx.prefs.clock)
  if (!ctx.snapshot.matches.length) {
    return <Empty title={t('Schedule not posted yet')}><span>{t('Your matches show up here as soon as the event publishes its schedule.')}</span></Empty>
  }
  if (!q?.match) {
    const r = record(ctx.snapshot.matches, team)
    return ctx.ours.length ? (
      <Empty title={t('No more scheduled matches')}>
        <span>{t('Qualification record {r}. Playoff matches appear here once alliances are set.', { r: `${r.wins}-${r.losses}-${r.ties}` })}</span>
      </Empty>
    ) : (
      <Empty title={t('No matches for team {team}', { team })}><span>{t('Check the team number in Settings.')}</span></Empty>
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
      main = t('On the field now')
      sub = t('Good luck!')
      icon = <FieldIcon className="q-icon" />
      break
    case 'now':
      main = q.nexusStatus === 'On deck' ? t('On deck') : t('Queue now')
      sub = est != null ? t('{match} starts {when}, about {time}', { match: m.label, when: formatRelative(est, ctx.now), time: clock(est) }) : t('{match} is coming up', { match: m.label })
      icon = <BellIcon className="q-icon" />
      break
    case 'soon':
      main = t('Queue in {d}', { d: formatDuration(Math.max(0, (q.queueAt ?? ctx.now) - ctx.now)) })
      sub = t('At {time} · match about {match}', { time: clock(q.queueAt), match: clock(est) })
      icon = <BellIcon className="q-icon" />
      break
    default:
      main = q.matchesAway === 1 ? t('1 match away') : t('{n} matches away', { n: q.matchesAway ?? '?' })
      sub = est != null ? t('Starts about {time} ({when})', { time: clock(est), when: formatRelative(est, ctx.now) }) : t('Start time not scheduled')
  }
  if (q.nexusStatus) sub = `${sub} · ${t('called by Nexus')}`
  const delayed = m.scheduled != null && est != null && Math.abs(est - m.scheduled) >= 60_000
  return (
    <div>
      <div className="nm-top">
        <div>
          <div className="nm-title">{matchName(lang, m.longLabel)}</div>
          {m.field && (ctx.snapshot.event?.fieldCount ?? 1) > 1 ? <div className="nm-sub">{t('Field {n}', { n: m.field })}</div> : null}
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
          <h3><span>{t('With')}</span><span className="rl">{ratingLabel(ctx)}</span></h3>
          <ul className="chip-list">
            {s.partners.length
              ? s.partners.map(p => <TeamChip key={p.team} ctx={ctx} team={p.team} alliance={s.alliance!} flags={chipFlags(p).map(f => t(f))} labelled={false} />)
              : <li className="muted">{t('No partner')}</li>}
          </ul>
        </div>
        <div>
          <h3><span>{t('Against')}</span><span className="rl">{ratingLabel(ctx)}</span></h3>
          <ul className="chip-list">
            {s.opponents.map(p => <TeamChip key={p.team} ctx={ctx} team={p.team} alliance={p.alliance} flags={chipFlags(p).map(f => t(f))} labelled={false} />)}
          </ul>
        </div>
      </div>
      <div className="nm-times">
        <span>{t('Scheduled')} <strong>{clock(m.scheduled)}</strong></span>
        {delayed ? <span>{t('Estimated')} <strong>{clock(est)}</strong></span> : null}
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
  const t = useT()
  const lang = useLang()
  const ordinal = (n: number) => ordinalIn(lang, n)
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
            <span className="of">{t('of {n} teams', { n: rankings.length })}</span>
          </>
        ) : (
          <span className="r" style={{ fontSize: '2rem' }}>{t('Not ranked yet')}</span>
        )}
      </div>
      <div className="stat-grid">
        <div className="stat">
          <span className="l">{t('Ranking score')}</span>
          <span className="v">{fmt(row?.rankingScore, 2)}</span>
        </div>
        <div className="stat">
          <span className="l">{t('Record')}</span>
          <span className="v">{rec.wins}-{rec.losses}-{rec.ties}</span>
          <span className="r"><span className="sr-only">{t('wins, losses, ties; ')}</span>{t('{n} played', { n: played })}</span>
        </div>
        <div className="stat">
          <span className="l">{t('Event OPR')}</span>
          <span className="v">{fmt(opr)}</span>
          <span className="r">{oprRank ? t('{n} at event', { n: ordinal(oprRank) }) : t('After first match')}{ctx.prefs.opr === 'np' ? ` · ${t('no penalties')}` : ''}</span>
        </div>
        {ctx.snapshot.epa?.teams[team] ? (
          <div className="stat">
            <span className="l">EPA</span>
            <span className="v">{fmt(ctx.snapshot.epa.teams[team].event ?? ctx.snapshot.epa.teams[team].season)}</span>
            <span className="r">
              {ctx.snapshot.epa.teams[team].event != null ? t('At this event') : t('Season')}
              {ctx.snapshot.epa.teams[team].worldRank ? ` · ${t('season #{n} in the world', { n: ctx.snapshot.epa.teams[team].worldRank! })}` : ''}
            </span>
          </div>
        ) : null}
        <div className="stat">
          <span className="l">{t('Season OPR')}</span>
          <span className="v">{fmt(season?.total.value)}</span>
          <span className="r">{season?.total.rank ? (season.count ? t('#{n} of {count} in the world', { n: season.total.rank, count: season.count }) : t('#{n} in the world', { n: season.total.rank })) : t('No season data')}</span>
        </div>
      </div>
      <p className="hint" style={{ marginTop: '0.75rem' }}>
        {provenance.rankings === 'ftcEvents' ? t('Official rankings from FTC Events.') : provenance.rankings === 'ftcscout' ? t('Rankings from FTCScout.') : t('Rankings appear after the first matches.')}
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
  const t = useT()
  const lang = useLang()
  const m = previewMatch(ctx)
  if (!m) return <Empty title={t('Nothing to preview')}><span>{ctx.team != null ? t('Your next match will show here.') : t('The next match on the field will show here.')}</span></Empty>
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
          <span className="sr-only">{t('predicted points')}</span>
        </div>
        <span className="vs" aria-hidden>vs</span>
        <div className="side blue">
          <span style={{ alignSelf: 'flex-end' }}><AllianceTag alliance="blue" /></span>
          <span className="score num">{fmt(p.blue, 0)}</span>
          <span className="sr-only">{t('predicted points')}</span>
        </div>
      </div>
      {redPct != null ? (
        <>
          <div className="winbar" role="img" aria-label={t('Win chance: red {r} percent, blue {b} percent', { r: redPct, b: 100 - redPct })}>
            <span className="red" style={{ width: `${redPct}%` }} />
            <span className="blue" style={{ width: `${100 - redPct}%` }} />
          </div>
          <div className="winbar-labels" aria-hidden>
            <span className="side-red">{t('Red')} {redPct}%</span>
            <span className="side-blue">{t('Blue')} {100 - redPct}%</span>
          </div>
        </>
      ) : null}
      <table className="table breakdown">
        <caption className="sr-only">{t('{label} of each team in {match}', { label, match: matchName(lang, m.longLabel) })}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Team')}</th>
            <th scope="col" className="r">{label}</th>
            <th scope="col" className="r opt">{t('Auto')}</th>
            <th scope="col" className="r opt">{t('Teleop')}</th>
          </tr>
        </thead>
        <tbody>
          {(['red', 'blue'] as const).flatMap(a => rows(a).map(mt => (
            <tr key={mt.team} className={mt.team === ctx.team ? 'me' : ctx.watch.has(mt.team) ? 'watch' : ''}>
              <td>
                <span className={a === 'red' ? 'side-red' : 'side-blue'}>{a === 'red' ? 'R' : 'B'}</span>{' '}
                <span className="tn">{mt.team}</span> <span className="tname">{teamName(ctx, mt.team) ?? ''}</span>
                <span className="sr-only">, {a === 'red' ? t('red alliance') : t('blue alliance')}</span>
              </td>
              <td className="r">{fmt(epaP ? ratingOf(ctx, mt.team) : oprOf(ctx, mt.team))}</td>
              <td className="r opt">{fmt(epaP ? epaTeam(mt.team)?.auto : s(mt.team)?.autoOpr)}</td>
              <td className="r opt">{fmt(epaP ? epaTeam(mt.team)?.teleop : s(mt.team)?.teleopOpr)}</td>
            </tr>
          )))}
        </tbody>
      </table>
      <p className="hint preview-note" style={{ marginTop: '0.5rem' }}>
        {epaP
          ? t('EPA prediction from FTCScout (ftcscout.mmathijs.nl), without penalty points.')
          : `${ctx.prefs.opr === 'np' ? t('Estimate from no-penalty OPR') : t('Estimate from OPR')}${p.missing.length ? `; ${t('no data yet for {teams}', { teams: p.missing.join(', ') })}` : ''}.`}
      </p>
    </div>
  )
}

// ── Our matches ──────────────────────────────────────────────────────────────

export function OurSchedule({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const team = ctx.team!
  if (!ctx.ours.length) return <Empty title={tr('No matches yet')}><span>{tr('Your matches appear once the schedule is published.')}</span></Empty>
  const next = ctx.queue?.match?.key
  return (
    <table className="table">
      <caption className="sr-only">{tr('Matches for team {team}', { team })}</caption>
      <thead>
        <tr>
          <th scope="col">{tr('Match')}</th>
          <th scope="col">{tr('Time')}</th>
          <th scope="col">{tr('Alliance & partner')}</th>
          <th scope="col">{tr('Against')}</th>
          <th scope="col" className="r">{tr('Result')}</th>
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
              <td><strong>{m.label}</strong>{m.key === next ? <span className="sr-only"> ({tr('next')})</span> : null}</td>
              <td className="num">{!m.played && est != null && ctx.prefs.adjustForDelay ? '~' : ''}{formatClock(t, ctx.timeZone, ctx.prefs.clock)}</td>
              <td>
                <span className="alliance-cell">
                  {s.alliance ? <AllianceTag alliance={s.alliance} /> : null}
                  <span className="sr-only">{tr('with')}</span>
                  <TeamsInline ctx={ctx} teams={s.partners.map(p => p.team)} named />
                </span>
              </td>
              <td><TeamsInline ctx={ctx} teams={s.opponents.map(p => p.team)} named /></td>
              <td className="r">
                {res && mine && theirs ? <ResultBadge result={res} score={`${mine.total}–${theirs.total}`} /> : m.key === next ? <span className="badge soon">{tr('Next')}</span> : <span className="muted">–</span>}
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
  const t = useT()
  const lang = useLang()
  const team = ctx.team!
  const m = [...ctx.ours].reverse().find(x => x.played && x.red && x.blue)
  if (!m || !m.red || !m.blue) return <Empty title={t('No results yet')}><span>{t('The score breakdown of your latest match shows here.')}</span></Empty>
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
          <div className="nm-title" style={{ fontSize: 'clamp(1.4rem, 2vw, 2.25rem)' }}>{matchName(lang, m.longLabel)}</div>
          <div className="nm-sub">{s.alliance === 'red' ? t('You were red') : t('You were blue')}{s.partners.length ? ` ${t('with {teams}', { teams: s.partners.map(p => p.team).join(', ') })}` : ''}</div>
        </div>
        {res ? <ResultBadge result={res} /> : null}
      </div>
      <table className="table breakdown">
        <caption className="sr-only">{t('Score breakdown for {match}', { match: matchName(lang, m.longLabel) })}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Points')}</th>
            <th scope="col" className="r"><span className="side-red">{t('Red')}</span></th>
            <th scope="col" className="r"><span className="side-blue">{t('Blue')}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get]) => (
            <tr key={label} className={label === 'Total' ? 'total' : ''}>
              <th scope="row">{t(label)}</th>
              <td className="r">{fmt(get(m.red!), 0)}</td>
              <td className="r">{fmt(get(m.blue!), 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
