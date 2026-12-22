'use client'
// The display's widgets. Each one reads the shared DisplayCtx and renders a
// self-contained section with its own heading, so screen-reader users can
// jump between them by heading.
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Match } from '@/lib/types'
import type { WidgetId } from '@/lib/settings'
import { formatClock, formatDuration, formatRelative } from '@/lib/time'
import { allianceOf, ordinal, predict, record, resultFor, sides } from '@/lib/derive'
import { AllianceTag, Empty, NeedsTeam, ResultBadge, TeamChip, TeamsInline, fmt, oprOf, ratingLabel, ratingOf, teamName, usesEpa, type DisplayCtx } from './ui'
import { epaPredictionFor } from '@/lib/epa'
import { BellIcon, ClockIcon, FieldIcon, PauseIcon, PlayIcon } from './icons'
import dynamic from 'next/dynamic'
import { CAD_CHANGED, cadFormatOf, loadCad, type StoredCad } from '@/lib/cad'
import { streamView } from '@/lib/stream'
import { buildBracket, type BracketSide } from '@/lib/bracket'
import { qrPath } from '@/lib/qr'
import { BRAND_ORANGE, WIDGET_TEXT_SCALE } from '@/lib/settings'
import { parseVideoList } from '@/lib/video'
import { MEDIA_CHANGED, listMedia, type MediaKind } from '@/lib/media'
import { VIDEO_COMMAND, VIDEO_STATE, type VideoAction, type VideoState } from '@/lib/remote'
import { DEMO_TEAM } from '@/lib/demo'
import type { CadSource } from './RobotViewer'

// three.js is large: only load it when a Robot widget is on screen.
const RobotViewer = dynamic(() => import('./RobotViewer'), { ssr: false, loading: () => <p className="robot-msg">Loading the 3D viewer…</p> })

export interface WidgetMeta {
  id: WidgetId
  title: string
  description: string
  needsTeam: boolean
  /** Share of the column's height compared to its neighbours. */
  grow: number
  /** Long content that scrolls inside the widget. */
  scrolls?: boolean
  /** Media (video, photos) that fills the height it is given. */
  fills?: boolean
}

export const WIDGETS: Record<WidgetId, WidgetMeta> = {
  'next-match': { id: 'next-match', title: 'Next match', description: 'When to queue, your alliance, partners and opponents.', needsTeam: true, grow: 1.3 },
  'team-status': { id: 'team-status', title: 'Standing', description: 'Rank, ranking score, record and OPR.', needsTeam: true, grow: 1 },
  'match-preview': { id: 'match-preview', title: 'Match preview', description: 'Predicted score and win chance for your next match.', needsTeam: false, grow: 1 },
  'our-schedule': { id: 'our-schedule', title: 'Our matches', description: 'Every match for your team with times and results.', needsTeam: true, grow: 1.2, scrolls: true },
  'last-result': { id: 'last-result', title: 'Last result', description: 'Score breakdown of your most recent match.', needsTeam: true, grow: 1 },
  rankings: { id: 'rankings', title: 'Rankings', description: 'Full event rankings with your team highlighted.', needsTeam: false, grow: 2, scrolls: true },
  upcoming: { id: 'upcoming', title: 'Coming up on the field', description: 'The next matches at the event and their estimated start.', needsTeam: false, grow: 1.2, scrolls: true },
  alliances: { id: 'alliances', title: 'Alliances', description: 'Playoff alliances once selection is done.', needsTeam: false, grow: 0.8, scrolls: true },
  checklist: { id: 'checklist', title: 'Pre-match checklist', description: 'Your own checklist. It resets for every match.', needsTeam: false, grow: 1, scrolls: true },
  announcements: { id: 'announcements', title: 'Announcements', description: 'Event announcements and parts requests from FTC Nexus.', needsTeam: false, grow: 1, scrolls: true },
  robot: { id: 'robot', title: 'Our robot', description: 'Your robot CAD in 3D, slowly turning. Drag to look around.', needsTeam: false, grow: 1.5 },
  livestream: { id: 'livestream', title: 'Livestream', description: 'The event’s YouTube or Twitch stream, muted.', needsTeam: false, grow: 1.4, fills: true },
  video: { id: 'video', title: 'Video', description: 'Your own YouTube videos or playlist, looping: hype videos, robot reveal, music. Starts muted.', needsTeam: false, grow: 1.4, fills: true },
  slides: { id: 'slides', title: 'Photos', description: 'A slideshow of team photos with captions.', needsTeam: false, grow: 1.4, fills: true },
  sponsors: { id: 'sponsors', title: 'Our sponsors', description: 'Sponsor logos on a wall, turning pages when there are many.', needsTeam: false, grow: 1, fills: true },
  bracket: { id: 'bracket', title: 'Playoffs', description: 'Playoff matches with alliance seeds, results and who’s still in.', needsTeam: false, grow: 1.4, scrolls: true },
  qr: { id: 'qr', title: 'Scan me', description: 'QR codes for your website, socials or donations.', needsTeam: false, grow: 1 },
  message: { id: 'message', title: 'Welcome', description: 'Your team message and logo for visitors.', needsTeam: false, grow: 1 },
}

export function Widget({ id, ctx }: { id: WidgetId; ctx: DisplayCtx }) {
  const meta = WIDGETS[id]
  const opts = ctx.prefs.widgetOpts[id] ?? {}
  const headingId = useId()
  const [paused, setPaused] = useState(false)
  const autoScroll = id === 'rankings' || id === 'upcoming'
  const title = opts.title?.trim() || (id === 'message' && ctx.prefs.displayName.trim() ? ctx.prefs.displayName.trim() : meta.title)
  const preview = id === 'match-preview' ? previewMatch(ctx) : null
  const size = opts.size ?? 'normal'
  const grow = meta.grow * (size === 'tall' ? 2 : size === 'compact' ? 0.5 : 1)
  const zoom = WIDGET_TEXT_SCALE[opts.text ?? 'm']
  return (
    <section className={`widget ${meta.scrolls ? 'scrolls' : ''} ${meta.fills ? 'fills' : ''} size-${size}`}
      style={{ '--grow': grow, ...(zoom !== 1 ? { zoom } : {}) } as CSSProperties} aria-labelledby={headingId} data-widget={id}>
      <div className="widget-head">
        <h2 id={headingId}>{title}</h2>
        {preview ? (
          <span className="hint">
            {preview.label}
            {ctx.team != null && allianceOf(preview, ctx.team) ? ` · you are ${allianceOf(preview, ctx.team)}` : ''}
          </span>
        ) : null}
        {autoScroll && ctx.prefs.autoScroll ? (
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
            {paused ? 'Resume scrolling' : 'Pause scrolling'}
          </button>
        ) : null}
      </div>
      <AutoScroll enabled={autoScroll && ctx.prefs.autoScroll && !paused} reduced={ctx.reducedMotion} focusable={!!meta.scrolls} labelledBy={headingId}
        anchor={id === 'our-schedule' ? ctx.queue?.match?.key ?? null : null}>
        {meta.needsTeam && ctx.team == null ? <NeedsTeam /> : <WidgetContent id={id} ctx={ctx} />}
      </AutoScroll>
    </section>
  )
}

function WidgetContent({ id, ctx }: { id: WidgetId; ctx: DisplayCtx }) {
  switch (id) {
    case 'next-match': return <NextMatch ctx={ctx} />
    case 'team-status': return <TeamStatus ctx={ctx} />
    case 'match-preview': return <MatchPreview ctx={ctx} />
    case 'our-schedule': return <OurSchedule ctx={ctx} />
    case 'last-result': return <LastResult ctx={ctx} />
    case 'rankings': return <Rankings ctx={ctx} />
    case 'upcoming': return <Upcoming ctx={ctx} />
    case 'alliances': return <Alliances ctx={ctx} />
    case 'checklist': return <Checklist ctx={ctx} />
    case 'message': return <Message ctx={ctx} />
    case 'robot': return <Robot ctx={ctx} />
    case 'livestream': return <Livestream ctx={ctx} />
    case 'video': return <Video ctx={ctx} />
    case 'slides': return <Photos ctx={ctx} />
    case 'sponsors': return <Sponsors ctx={ctx} />
    case 'bracket': return <Bracket ctx={ctx} />
    case 'qr': return <QrCodes ctx={ctx} />
    case 'announcements': return <Announcements ctx={ctx} />
  }
}

/**
 * Slowly scrolls overflowing content so a wall-mounted screen shows all of it.
 * Stops while the pointer or keyboard focus is inside. With reduced motion it
 * pages instead of gliding.
 */
function AutoScroll({ enabled, reduced, focusable, labelledBy, anchor = null, children }: {
  enabled: boolean
  reduced: boolean
  /** Long lists can be scrolled with the keyboard. */
  focusable: boolean
  labelledBy: string
  /** Key of the row to keep in view (the next match); the row before it stays above for context. */
  anchor?: string | null
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const hold = useRef(false)
  const [below, setBelow] = useState(0)

  // Counts the rows hidden under the bottom edge, so a cut-off list says so.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const count = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const edge = el.getBoundingClientRect().bottom - 4
        const rows = el.querySelectorAll(':scope tbody > tr, :scope > ul > li, :scope > ol > li, :scope > div > ul > li')
        let n = 0
        rows.forEach(r => { if (r.getBoundingClientRect().bottom > edge) n++ })
        setBelow(el.scrollHeight - el.clientHeight > 2 ? n : 0)
      })
    }
    count()
    const ro = new ResizeObserver(count)
    ro.observe(el)
    const mo = new MutationObserver(count)
    mo.observe(el, { childList: true, subtree: true })
    el.addEventListener('scroll', count, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('scroll', count)
    }
  }, [])

  // Keeps the anchor row (the next match) near the top, with the last played match above it.
  useEffect(() => {
    const el = ref.current
    if (!el || !anchor || hold.current) return
    const row = el.querySelector<HTMLElement>(`[data-key="${CSS.escape(anchor)}"]`)
    if (!row) return
    const prev = row.previousElementSibling as HTMLElement | null
    const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
    // Show the previous match too only if both fit above the fade at the bottom.
    const room = el.clientHeight - head - 48
    const top = prev && prev.offsetHeight + row.offsetHeight <= room ? prev : row
    el.scrollTop = Math.max(0, top.offsetTop - head)
  }, [anchor])

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = 0
    let pos = el.scrollTop
    let waitUntil = performance.now() + 4000
    const SPEED = 24 // px per second
    const step = (t: number) => {
      frame = requestAnimationFrame(step)
      const dt = last ? t - last : 0
      last = t
      if (hold.current || t < waitUntil) return
      const max = el.scrollHeight - el.clientHeight
      if (max <= 2) return
      if (pos >= max - 1) {
        pos = 0
        el.scrollTop = 0
        waitUntil = t + 5000
        return
      }
      pos = Math.min(max, pos + (SPEED * dt) / 1000)
      el.scrollTop = pos
      if (pos >= max - 1) waitUntil = t + 4000
    }
    const page = () => {
      timer = setTimeout(page, 12_000)
      if (hold.current) return
      const max = el.scrollHeight - el.clientHeight
      if (max <= 2) return
      el.scrollTop = el.scrollTop >= max - 1 ? 0 : Math.min(max, el.scrollTop + el.clientHeight * 0.9)
    }
    if (reduced) timer = setTimeout(page, 12_000)
    else frame = requestAnimationFrame(step)
    const sync = () => { pos = el.scrollTop }
    el.addEventListener('scroll', sync, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      el.removeEventListener('scroll', sync)
    }
  }, [enabled, reduced])
  return (
    <>
      <div
        ref={ref}
        className={`widget-body ${below && (ref.current?.clientHeight ?? 0) > 112 ? 'has-more' : ''}`}
        tabIndex={focusable || below ? 0 : undefined}
        role={focusable || below ? 'group' : undefined}
        aria-labelledby={focusable || below ? labelledBy : undefined}
        onPointerEnter={() => { hold.current = true }}
        onPointerLeave={() => { hold.current = false }}
        onFocus={() => { hold.current = true }}
        onBlur={() => { hold.current = false }}
      >
        {children}
      </div>
      {below ? <p className="more-below" aria-hidden>+{below} more below</p> : null}
    </>
  )
}

// ── Next match ───────────────────────────────────────────────────────────────

function NextMatch({ ctx }: { ctx: DisplayCtx }) {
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

function TeamStatus({ ctx }: { ctx: DisplayCtx }) {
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
function previewMatch(ctx: DisplayCtx): Match | null {
  return ctx.team != null ? ctx.queue?.match ?? null : ctx.onField
}

function MatchPreview({ ctx }: { ctx: DisplayCtx }) {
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

function OurSchedule({ ctx }: { ctx: DisplayCtx }) {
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

function LastResult({ ctx }: { ctx: DisplayCtx }) {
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

// ── Rankings ─────────────────────────────────────────────────────────────────

function Rankings({ ctx }: { ctx: DisplayCtx }) {
  const { rankings } = ctx.snapshot
  if (!rankings.length) return <Empty title="No rankings yet"><span>Rankings appear after the first qualification matches.</span></Empty>
  return (
    <>
    <table className="table">
      <caption className="sr-only">Event rankings</caption>
      <thead>
        <tr>
          <th scope="col" className="r">#</th>
          <th scope="col">Team</th>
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

function Upcoming({ ctx }: { ctx: DisplayCtx }) {
  // Only matches after the last played one, skipping unplayed leftovers.
  const lastPlayed = ctx.snapshot.matches.findLastIndex(x => x.played)
  const upcoming = ctx.snapshot.matches.filter((m, i) => i > lastPlayed && !m.played).slice(0, 12)
  if (!ctx.snapshot.matches.length) return <Empty title="Schedule not posted yet" />
  if (!upcoming.length) return <Empty title="No more scheduled matches" />
  return (
    <table className="table">
      <caption className="sr-only">Upcoming matches at the event</caption>
      <thead>
        <tr>
          <th scope="col">Match</th>
          <th scope="col">{ctx.prefs.adjustForDelay ? 'Est. start' : 'Scheduled'}</th>
          <th scope="col">Red</th>
          <th scope="col">Blue</th>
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
                {i === 0 ? <span className="badge live" style={{ marginLeft: '0.5rem' }}>Next up</span> : null}
              </td>
              <td className="num">{formatClock(est, ctx.timeZone, ctx.prefs.clock)}</td>
              <td><span className="sr-only">Red: </span><TeamsInline ctx={ctx} teams={m.teams.filter(t => t.alliance === 'red').map(t => t.team)} /></td>
              <td><span className="sr-only">Blue: </span><TeamsInline ctx={ctx} teams={m.teams.filter(t => t.alliance === 'blue').map(t => t.team)} /></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ── Alliances ────────────────────────────────────────────────────────────────

function Alliances({ ctx }: { ctx: DisplayCtx }) {
  const { alliances } = ctx.snapshot
  if (!alliances.length) return <Empty title="Alliance selection hasn’t happened yet"><span>Alliances appear here after selection.</span></Empty>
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

// ── Checklist ────────────────────────────────────────────────────────────────

function Checklist({ ctx }: { ctx: DisplayCtx }) {
  const items = ctx.prefs.checklist
  // Ticks are kept per match, so the list starts fresh for every match.
  const matchKey = ctx.queue?.match?.key ?? 'general'
  const storageKey = `pulsedash:check:${ctx.team ?? 'event'}:${ctx.snapshot.event?.code ?? ''}:${matchKey}`
  const [done, setDone] = useState<boolean[]>([])
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(storageKey) ?? '[]'))
    } catch {
      setDone([])
    }
  }, [storageKey])
  const toggle = (i: number) => {
    const next = items.map((_, j) => (j === i ? !done[j] : !!done[j]))
    setDone(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* ignore */ }
  }
  if (!items.length) return <Empty title="No checklist items"><span>Add items in Settings → Widget content.</span></Empty>
  const count = items.filter((_, i) => done[i]).length
  return (
    <div>
      <p className="progress-text" aria-live="polite">{count} of {items.length} done{ctx.queue?.match ? ` for ${ctx.queue.match.label}` : ''}</p>
      <ul className="checklist">
        {items.map((item, i) => (
          <li key={i}>
            <label>
              <input type="checkbox" checked={!!done[i]} onChange={() => toggle(i)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Message ──────────────────────────────────────────────────────────────────

function Message({ ctx }: { ctx: DisplayCtx }) {
  const message = ctx.prefs.message.trim()
  const { logo } = ctx.prefs
  if (!message && !logo) return <Empty title="Add a welcome message"><span>Add a message in Settings → Widget content, and a logo under Team.</span></Empty>
  return (
    <div className="message-card">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={`${ctx.prefs.displayName.trim() || (ctx.team != null ? teamName(ctx, ctx.team) : '') || 'Team'} logo`} />
      ) : null}
      {message ? <p>{message}</p> : null}
    </div>
  )
}

// ── Announcements (FTC Nexus) ────────────────────────────────────────────────

function Announcements({ ctx }: { ctx: DisplayCtx }) {
  const nexus = ctx.snapshot.nexus
  if (!nexus) {
    return (
      <Empty title="No Nexus feed">
        <span>Announcements and parts requests show here at events that use FTC Nexus. Add a Nexus API key in Settings → Timing & data.</span>
      </Empty>
    )
  }
  const time = (t: number | null) => (t == null ? '' : formatClock(t, ctx.timeZone, ctx.prefs.clock))
  const posts = [...nexus.announcements].sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0))
  const parts = [...nexus.partsRequests].sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0))
  if (!posts.length && !parts.length) return <Empty title="Nothing posted yet" />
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
          <h3 className="post-head">Parts requests</h3>
          <ul className="post-list" aria-label="Parts requests">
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

// ── Robot (CAD) ──────────────────────────────────────────────────────────────

function Robot({ ctx }: { ctx: DisplayCtx }) {
  const [stored, setStored] = useState<StoredCad | null | undefined>(undefined)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    let live = true
    const read = () => loadCad(ctx.team).then(c => { if (live) setStored(c) })
    read()
    window.addEventListener(CAD_CHANGED, read)
    return () => {
      live = false
      window.removeEventListener(CAD_CHANGED, read)
    }
  }, [ctx.team])
  if (stored === undefined) return null
  const urlFormat = ctx.prefs.cadUrl ? cadFormatOf(ctx.prefs.cadUrl) : null
  const source: CadSource | null = stored
    ? { kind: 'blob', data: stored.data, format: stored.format, name: stored.name }
    : ctx.prefs.cadUrl && urlFormat
      ? { kind: 'url', url: ctx.prefs.cadUrl, format: urlFormat }
      : ctx.team === DEMO_TEAM
        ? { kind: 'demo' }
        : null
  if (!source) {
    return (
      <Empty title="Show off your robot">
        <span>Export your CAD as GLB, STL, OBJ or 3MF and add it in Settings → Widget content.</span>
      </Empty>
    )
  }
  const caption = ctx.prefs.cadCaption.trim()
  const who = ctx.prefs.displayName.trim() || (ctx.team != null ? teamName(ctx, ctx.team) : null) || 'the team'
  const spin = !paused && !ctx.reducedMotion
  return (
    <div className="robot">
      <RobotViewer
        source={source}
        color={ctx.prefs.accent || BRAND_ORANGE}
        spin={spin}
        label={`3D model of ${who}'s robot${caption ? `: ${caption}` : ''}. Drag or use the arrow keys to turn it, plus and minus to zoom, 0 to reset.`}
      />
      <div className="robot-foot">
        {caption ? <p className="robot-caption">{caption}</p> : <span />}
        {!ctx.reducedMotion ? (
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
            {paused ? 'Resume turning' : 'Pause turning'}
          </button>
        ) : null}
      </div>
    </div>
  )
}

// ── Livestream ───────────────────────────────────────────────────────────────

function Livestream({ ctx }: { ctx: DisplayCtx }) {
  const url = ctx.prefs.streamUrl || ctx.snapshot.event?.liveStreamUrl || null
  const view = streamView(url, typeof window === 'undefined' ? '' : window.location.hostname)
  if (!view) {
    return (
      <Empty title="No livestream for this event">
        <span>When the event posts one it appears here. You can also paste a stream link in Settings → Widget content.</span>
      </Empty>
    )
  }
  if (view.kind === 'link') {
    return (
      <Empty title="This stream can’t be shown here">
        <a className="btn outline" href={view.href} target="_blank" rel="noreferrer">Open the livestream</a>
      </Empty>
    )
  }
  return (
    <div className="stream">
      <iframe
        src={view.src}
        title={`${ctx.snapshot.event?.name ?? 'Event'} livestream (${view.provider}, muted)`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}

// ── Playoff bracket ──────────────────────────────────────────────────────────

function Bracket({ ctx }: { ctx: DisplayCtx }) {
  const { series, standings } = buildBracket(ctx.snapshot.matches, ctx.snapshot.alliances)
  if (!series.length) {
    return <Empty title="Playoffs haven’t started"><span>Playoff matches show here once alliances are set and the bracket is scheduled.</span></Empty>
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
      <ul className="bracket-standings" aria-label="Alliances">
        {standings.map((a, i) => (
          <li key={i} className={`${a.status} ${ctx.team != null && a.teams.includes(ctx.team) ? 'me' : ''}`}>
            <span className="seed">{a.seed != null ? `A${a.seed}` : '–'}</span>
            <span className="st">{a.status === 'champion' ? 'Champion' : a.status === 'out' ? 'Out' : 'In'}</span>
            <span className="num">{a.wins}-{a.losses}</span>
          </li>
        ))}
      </ul>
      <ol className="bracket-series">
        {series.map(s => (
          <li key={s.key} className="series">
            <div className="series-head">
              <strong>{s.title}</strong>
              <span className="muted">
                {s.winner ? `${s.winner === 'red' ? seed(s.red) : seed(s.blue)} won` : s.games.some(g => g.played) ? 'In progress' : formatClock(s.scheduled, ctx.timeZone, ctx.prefs.clock)}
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
                  {won ? <span className="sr-only">(won)</span> : null}
                </div>
              )
            })}
          </li>
        ))}
      </ol>
    </div>
  )
}

// ── QR codes ─────────────────────────────────────────────────────────────────

export function QrCode({ text, size = 160, label }: { text: string; size?: number; label: string }) {
  const { size: n, path } = qrPath(text)
  return (
    <svg className="qr-svg" width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  )
}

function QrCodes({ ctx }: { ctx: DisplayCtx }) {
  const items = ctx.prefs.qrCodes
  if (!items.length) {
    return <Empty title="Add a QR code"><span>Add up to three in Settings → Widget content: your website, socials or a donation page.</span></Empty>
  }
  return (
    <ul className="qr-list">
      {items.map((q, i) => (
        <li key={i}>
          <QrCode text={q.url} label={`QR code: ${q.label || q.url}`} />
          <strong>{q.label || 'Scan me'}</strong>
          <span className="qr-url">{q.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
        </li>
      ))}
    </ul>
  )
}

// ── Video (YouTube player) ───────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
type YTPlayer = any
let ytApi: Promise<any> | null = null

/** Loads YouTube's player API once. */
function loadYouTube(): Promise<any> {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  ytApi ??= new Promise((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve(w.YT)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => {
      ytApi = null
      reject(new Error('YouTube could not be reached'))
    }
    document.head.appendChild(s)
  })
  return ytApi
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function Video({ ctx }: { ctx: DisplayCtx }) {
  const list = parseVideoList(ctx.prefs.videos)
  const key = list.playlist ?? list.videos.join(',')
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer>(null)
  const [state, setState] = useState<VideoState>({ playing: false, muted: true, volume: 50, title: '' })
  const [error, setError] = useState('')
  const stateRef = useRef(state)
  stateRef.current = state
  const ducked = ctx.prefs.videoDuck && (ctx.queue?.kind === 'now' || ctx.queue?.kind === 'on-field')
  const duckedRef = useRef(ducked)
  duckedRef.current = ducked

  // Create the player for this list.
  useEffect(() => {
    if (!key || !host.current) return
    let stopped = false
    const el = document.createElement('div')
    host.current.replaceChildren(el)
    setError('')
    loadYouTube().then(YT => {
      if (stopped) return
      const vars: Record<string, string | number> = { autoplay: 1, mute: 1, playsinline: 1, rel: 0, loop: 1 }
      if (list.playlist) Object.assign(vars, { listType: 'playlist', list: list.playlist })
      else vars.playlist = list.videos.join(',')
      player.current = new YT.Player(el, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId: list.playlist ? undefined : list.videos[0],
        playerVars: vars,
        events: {
          onReady: (e: { target: YTPlayer }) => {
            const p = e.target
            p.mute()
            p.setVolume(duckedRef.current ? Math.round(stateRef.current.volume * 0.2) : stateRef.current.volume)
            p.setLoop?.(true)
            p.playVideo()
            const frame = p.getIframe?.()
            if (frame) frame.title = 'Team video (YouTube)'
          },
          onStateChange: (e: { data: number; target: YTPlayer }) => {
            const p = e.target
            setState(s => ({ ...s, playing: e.data === 1, muted: p.isMuted?.() ?? s.muted, title: p.getVideoData?.()?.title ?? s.title }))
          },
          onError: () => setError('One of the videos can’t be played here. Its owner may not allow embedding.'),
        },
      })
    }).catch(() => { if (!stopped) setError('Couldn’t reach YouTube.') })
    return () => {
      stopped = true
      try { player.current?.destroy() } catch { /* already gone */ }
      player.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Turn it down while it's time to queue.
  useEffect(() => {
    const p = player.current
    if (!p?.setVolume) return
    p.setVolume(ducked ? Math.round(state.volume * 0.2) : state.volume)
  }, [ducked, state.volume])

  const act = (action: VideoAction, value?: number) => {
    const p = player.current
    if (!p) return
    switch (action) {
      case 'play': p.playVideo(); break
      case 'pause': p.pauseVideo(); break
      case 'next': p.nextVideo(); break
      case 'prev': p.previousVideo(); break
      case 'mute': p.mute(); setState(s => ({ ...s, muted: true })); break
      case 'unmute': p.unMute(); setState(s => ({ ...s, muted: false })); break
      case 'volume':
        if (value != null) setState(s => ({ ...s, volume: Math.max(0, Math.min(100, Math.round(value))) }))
        break
    }
  }
  const actRef = useRef(act)
  actRef.current = act

  // Phone remote commands, and the state it shows.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ action: VideoAction; value?: number }>).detail
      actRef.current(d.action, d.value)
    }
    window.addEventListener(VIDEO_COMMAND, on)
    return () => window.removeEventListener(VIDEO_COMMAND, on)
  }, [])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(VIDEO_STATE, { detail: key ? state : null }))
  }, [state, key])
  useEffect(() => () => { window.dispatchEvent(new CustomEvent(VIDEO_STATE, { detail: null })) }, [])

  if (!key) {
    return (
      <Empty title="Add your videos">
        <span>Paste YouTube links or a playlist in Settings → Widget content. They loop, muted until you turn the sound on.</span>
      </Empty>
    )
  }
  return (
    <div className="video">
      <div className="video-frame" ref={host} />
      {error ? <p className="notice error" role="alert">{error}</p> : null}
      <div className="video-controls" role="group" aria-label="Video controls">
        <button type="button" className="btn ghost small" onClick={() => act(state.playing ? 'pause' : 'play')}>
          {state.playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}{state.playing ? 'Pause' : 'Play'}
        </button>
        {list.playlist || list.videos.length > 1 ? <button type="button" className="btn ghost small" onClick={() => act('next')}>Next video</button> : null}
        <button type="button" className="btn ghost small" aria-pressed={!state.muted} onClick={() => act(state.muted ? 'unmute' : 'mute')}>
          {state.muted ? 'Sound on' : 'Sound off'}
        </button>
        <span className="video-title muted" aria-live="off">{ducked && !state.muted ? 'Quieter while it’s time to queue · ' : ''}{state.title}</span>
      </div>
    </div>
  )
}

// ── Photos and sponsors ──────────────────────────────────────────────────────

interface Slide { src: string; caption: string }

/** Uploaded images for `kind` (as object URLs) plus, for photos, the linked images. */
function useSlides(ctx: DisplayCtx, kind: MediaKind): Slide[] | null {
  const [uploaded, setUploaded] = useState<Slide[] | null>(null)
  useEffect(() => {
    let urls: string[] = []
    let stopped = false
    const load = async () => {
      const items = await listMedia(ctx.team, kind)
      if (stopped) return
      urls.forEach(u => URL.revokeObjectURL(u))
      urls = items.map(i => URL.createObjectURL(i.data))
      setUploaded(items.map((i, n) => ({ src: urls[n], caption: i.caption })))
    }
    void load()
    window.addEventListener(MEDIA_CHANGED, load)
    return () => {
      stopped = true
      window.removeEventListener(MEDIA_CHANGED, load)
      urls.forEach(u => URL.revokeObjectURL(u))
    }
  }, [ctx.team, kind])
  if (!uploaded) return null
  return kind === 'photo' ? [...uploaded, ...ctx.prefs.slideLinks.map(l => ({ src: l.url, caption: l.caption }))] : uploaded
}

/** Advances 0..count-1 every `seconds` while running. */
function useTicker(count: number, seconds: number, running: boolean) {
  const [i, setI] = useState(0)
  const at = count ? i % count : 0
  useEffect(() => {
    if (!running || count < 2) return
    const t = setTimeout(() => setI(n => (n + 1) % count), seconds * 1000)
    return () => clearTimeout(t)
  }, [running, count, seconds, at])
  return { at, go: (n: number) => setI(((n % count) + count) % count) }
}

function Photos({ ctx }: { ctx: DisplayCtx }) {
  const slides = useSlides(ctx, 'photo')
  const [paused, setPaused] = useState(false)
  const { at, go } = useTicker(slides?.length ?? 0, ctx.prefs.slideSeconds, !paused)
  if (!slides) return null
  if (!slides.length) {
    return <Empty title="Add your photos"><span>Upload team photos, or link to them, in Settings → Widget content.</span></Empty>
  }
  const s = slides[at]
  return (
    <div className="slides">
      <figure className={`slide fit-${ctx.prefs.slideFit}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={s.src} src={s.src} alt={s.caption || `Team photo ${at + 1}`} className={ctx.reducedMotion ? '' : 'fade-in'} />
        {s.caption ? <figcaption>{s.caption}</figcaption> : null}
      </figure>
      {slides.length > 1 ? (
        <div className="slide-controls" role="group" aria-label="Slideshow">
          <button type="button" className="btn ghost small" onClick={() => go(at - 1)} aria-label="Previous photo">‹</button>
          <span className="num">{at + 1} / {slides.length}</span>
          <button type="button" className="btn ghost small" onClick={() => go(at + 1)} aria-label="Next photo">›</button>
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}{paused ? 'Play' : 'Pause'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** How many logo tiles fit the wall: columns and rows from its size (min tile about 8.5rem × 5.5rem). */
function useLogoGrid(present: boolean) {
  const ref = useRef<HTMLUListElement>(null)
  const [grid, setGrid] = useState({ cols: 2, rows: 2 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const rem = parseFloat(getComputedStyle(el).fontSize) || 16
      const r = el.getBoundingClientRect()
      const zoom = r.width / (el.offsetWidth || r.width) || 1
      const w = el.offsetWidth || r.width / zoom
      const h = el.offsetHeight || r.height / zoom
      const cols = Math.max(1, Math.min(4, Math.floor((w + 0.625 * rem) / (8.5 * rem + 0.625 * rem))))
      const rows = Math.max(1, Math.min(4, Math.floor((h + 0.625 * rem) / (5.5 * rem + 0.625 * rem))))
      setGrid(g => (g.cols === cols && g.rows === rows ? g : { cols, rows }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [present])
  return { ref, ...grid }
}

function Sponsors({ ctx }: { ctx: DisplayCtx }) {
  const logos = useSlides(ctx, 'sponsor')
  const [paused, setPaused] = useState(false)
  const { ref, cols, rows } = useLogoGrid(!!logos?.length)
  const perPage = cols * rows
  const pages = logos ? Math.max(1, Math.ceil(logos.length / perPage)) : 1
  const { at } = useTicker(pages, ctx.prefs.slideSeconds, !paused)
  if (logos && !logos.length) {
    return <Empty title="Thank your sponsors"><span>Upload sponsor logos in Settings → Widget content.</span></Empty>
  }
  const shown = (logos ?? []).slice(at * perPage, (at + 1) * perPage)
  // Fewer logos than spaces: use fewer, bigger tiles.
  const c = Math.min(cols, Math.max(1, shown.length))
  const r = Math.min(rows, Math.max(1, Math.ceil(shown.length / c)))
  return (
    <div className="sponsors">
      <ul ref={ref} className="logo-wall" style={{ gridTemplateColumns: `repeat(${c}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${r}, minmax(0, 1fr))` }}>
        {shown.map((l, i) => (
          <li key={l.src}>
            {/* The visible name below is the logo's name for screen readers too. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.src} alt={l.caption ? '' : `Sponsor ${at * perPage + i + 1}`} />
            {l.caption ? <span>{l.caption}</span> : null}
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <div className="slide-controls">
          <span className="num">Page {at + 1} of {pages}</span>
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}{paused ? 'Play' : 'Pause'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
