'use client'
// Widgets about the whole event: rankings, the field queue, alliances,
// Nexus announcements and the playoff bracket.
import { formatClock } from '@/lib/time'
import { Empty, TeamsInline, fmt, ratingLabel, ratingOf, teamName, type DisplayCtx } from '../ui'
import { buildBracket, type BracketSide } from '@/lib/bracket'
import { matchName, useLang, useT } from '@/lib/i18n'

// ── Rankings ─────────────────────────────────────────────────────────────────

export function Rankings({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const { rankings } = ctx.snapshot
  if (!rankings.length) return <Empty title={tr('No rankings yet')}><span>{tr('Rankings appear after the first qualification matches.')}</span></Empty>
  return (
    <>
    <table className="table">
      <caption className="sr-only">{tr('Event rankings')}</caption>
      <thead>
        <tr>
          <th scope="col" className="r">#</th>
          <th scope="col">{tr('Team')}</th>
          <th scope="col" className="r">RS</th>
          <th scope="col" className="r">W-L-T</th>
          <th scope="col" className="r">{ratingLabel(ctx)}</th>
        </tr>
      </thead>
      <tbody>
        {rankings.map(r => {
          const me = r.team === ctx.team
          const watch = !me && ctx.watch.has(r.team)
          return (
            <tr key={r.team} className={me ? 'me' : watch ? 'watch' : ''} aria-current={me ? 'true' : undefined}>
              <td className="r">{r.rank}</td>
              <td>
                <span className={`tn ${watch ? 'is-watch' : ''}`}>{r.team}</span>{' '}
                <span className="tname">{teamName(ctx, r.team) ?? ''}</span>
                {me ? <span className="sr-only"> (your team)</span> : null}
              </td>
              <td className="r">{fmt(r.rankingScore, 2)}</td>
              <td className="r">{r.wins ?? '–'}-{r.losses ?? '–'}-{r.ties ?? '–'}</td>
              <td className="r">{fmt(ratingOf(ctx, r.team))}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
    <p className="table-key">
      RS: ranking score · W-L-T: wins, losses, ties · {ratingLabel(ctx) === 'EPA' ? 'EPA: expected points added' : 'OPR: offensive power rating'}
    </p>
    </>
  )
}

// ── Upcoming on the field ────────────────────────────────────────────────────

export function Upcoming({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  // Only matches after the last played one, skipping unplayed leftovers.
  const lastPlayed = ctx.snapshot.matches.findLastIndex(x => x.played)
  const upcoming = ctx.snapshot.matches.filter((m, i) => i > lastPlayed && !m.played).slice(0, 12)
  if (!ctx.snapshot.matches.length) return <Empty title={tr('Schedule not posted yet')} />
  if (!upcoming.length) return <Empty title={tr('No more scheduled matches')} />
  return (
    <table className="table">
      <caption className="sr-only">{tr('Upcoming matches at the event')}</caption>
      <thead>
        <tr>
          <th scope="col">{tr('Match')}</th>
          <th scope="col">{ctx.prefs.adjustForDelay ? tr('Est. start') : tr('Scheduled')}</th>
          <th scope="col">{tr('Red')}</th>
          <th scope="col">{tr('Blue')}</th>
        </tr>
      </thead>
      <tbody>
        {upcoming.map((m, i) => {
          const teams = m.teams.map(t => t.team)
          const me = ctx.team != null && teams.includes(ctx.team)
          const watch = !me && teams.some(t => ctx.watch.has(t))
          const est = ctx.prefs.adjustForDelay ? ctx.timing.estimates.get(m.key) ?? m.scheduled : m.scheduled
          return (
            <tr key={m.key} className={me ? 'me' : watch ? 'watch' : ''}>
              <td>
                <strong>{m.label}</strong>
                {i === 0 ? <span className="badge live" style={{ marginLeft: '0.5rem' }}>{tr('Next up')}</span> : null}
              </td>
              <td className="num">{formatClock(est, ctx.timeZone, ctx.prefs.clock)}</td>
              <td><span className="sr-only">{tr('Red')}: </span><TeamsInline ctx={ctx} teams={m.teams.filter(t => t.alliance === 'red').map(t => t.team)} /></td>
              <td><span className="sr-only">{tr('Blue')}: </span><TeamsInline ctx={ctx} teams={m.teams.filter(t => t.alliance === 'blue').map(t => t.team)} /></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ── Alliances ────────────────────────────────────────────────────────────────

export function Alliances({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const { alliances } = ctx.snapshot
  if (!alliances.length) return <Empty title={tr('Alliance selection hasn’t happened yet')}><span>{tr('Alliances appear here after selection.')}</span></Empty>
  return (
    <ul className="alliance-list">
      {alliances.map((a, i) => {
        const me = ctx.team != null && a.teams.includes(ctx.team)
        return (
          <li key={a.name + i} className={me ? 'me' : ''}>
            <span className="seed">{a.number != null ? `A${a.number}` : '–'}</span>
            <span className="sr-only">{a.name}: </span>
            <TeamsInline ctx={ctx} teams={a.teams} />
            {me ? <span className="sr-only"> (your alliance)</span> : null}
          </li>
        )
      })}
    </ul>
  )
}


// ── Announcements (FTC Nexus) ────────────────────────────────────────────────

export function Announcements({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const nexus = ctx.snapshot.nexus
  if (!nexus) {
    return (
      <Empty title={tr('No Nexus feed')}>
        <span>{tr('Announcements and parts requests show here at events that use FTC Nexus. Add a Nexus API key in Settings → Timing & data.')}</span>
      </Empty>
    )
  }
  const time = (t: number | null) => (t == null ? '' : formatClock(t, ctx.timeZone, ctx.prefs.clock))
  const posts = [...nexus.announcements].sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0))
  const parts = [...nexus.partsRequests].sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0))
  if (!posts.length && !parts.length) return <Empty title={tr('Nothing posted yet')} />
  return (
    <div className="posts">
      {posts.length ? (
        <ul className="post-list" aria-label="Announcements">
          {posts.map(p => (
            <li key={p.id}>
              <span className="post-time num">{time(p.posted)}</span>
              <span>{p.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {parts.length ? (
        <>
          <h3 className="post-head">{tr('Parts requests')}</h3>
          <ul className="post-list" aria-label={tr('Parts requests')}>
            {parts.map(p => (
              <li key={p.id} className={p.team != null && ctx.watch.has(p.team) ? 'watch' : ''}>
                <span className="post-time num">{time(p.posted)}</span>
                <span>{p.team != null ? <strong className="num">{p.team} </strong> : null}{p.text}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}


// ── Playoff bracket ──────────────────────────────────────────────────────────

export function Bracket({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const lang = useLang()
  const { series, standings } = buildBracket(ctx.snapshot.matches, ctx.snapshot.alliances)
  if (!series.length) {
    return <Empty title={tr('Playoffs haven’t started')}><span>{tr('Playoff matches show here once alliances are set and the bracket is scheduled.')}</span></Empty>
  }
  const mine = (side: BracketSide) => ctx.team != null && side.teams.includes(ctx.team)
  const seed = (side: BracketSide) => (side.seed != null ? `A${side.seed}` : '–')
  const score = (s: (typeof series)[number], color: 'red' | 'blue') => {
    if (s.kind !== 'match') return `${color === 'red' ? s.redWins : s.blueWins}`
    const g = [...s.games].reverse().find(x => x.played)
    const v = g?.[color]?.total
    return v == null ? '' : String(v)
  }
  return (
    <div className="bracket">
      <ul className="bracket-standings" aria-label={tr('Alliances')}>
        {standings.map((a, i) => (
          <li key={i} className={`${a.status} ${ctx.team != null && a.teams.includes(ctx.team) ? 'me' : ''}`}>
            <span className="seed">{a.seed != null ? `A${a.seed}` : '–'}</span>
            <span className="st">{a.status === 'champion' ? tr('Champion') : a.status === 'out' ? tr('Out') : tr('In')}</span>
            <span className="num">{a.wins}-{a.losses}</span>
          </li>
        ))}
      </ul>
      <ol className="bracket-series">
        {series.map(s => (
          <li key={s.key} className="series">
            <div className="series-head">
              <strong>{matchName(lang, s.title)}</strong>
              <span className="muted">
                {s.winner ? tr('{seed} won', { seed: s.winner === 'red' ? seed(s.red) : seed(s.blue) }) : s.games.some(g => g.played) ? tr('In progress') : formatClock(s.scheduled, ctx.timeZone, ctx.prefs.clock)}
              </span>
            </div>
            {(['red', 'blue'] as const).map(color => {
              const side = s[color]
              const won = s.winner === color
              return (
                <div key={color} className={`series-side ${color} ${won ? 'won' : ''} ${mine(side) ? 'me' : ''}`}>
                  <span className="seed">{seed(side)}</span>
                  <TeamsInline ctx={ctx} teams={side.teams} />
                  <span className="num score">{score(s, color)}</span>
                  {won ? <span className="sr-only">({tr('won')})</span> : null}
                </div>
              )
            })}
          </li>
        ))}
      </ol>
    </div>
  )
}
