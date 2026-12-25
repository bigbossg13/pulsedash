'use client'
// The display's widgets: the registry of what each one is, and the shared
// wrapper every widget renders in (heading, size, text size, auto-scroll).
// Each widget reads the shared DisplayCtx and renders a self-contained
// section with its own heading, so screen-reader users can jump between them.
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { WidgetId } from '@/lib/settings'
import { allianceOf } from '@/lib/derive'
import { NeedsTeam, type DisplayCtx } from '../ui'
import { PauseIcon, PlayIcon } from '../icons'
import { WIDGET_TEXT_SCALE } from '@/lib/settings'
import { AutoScroll } from './AutoScroll'
import { NextMatch, TeamStatus, MatchPreview, OurSchedule, LastResult, previewMatch } from './match'
import { Rankings, Upcoming, Alliances, Announcements, Bracket } from './event'
import { Checklist, Message, Robot, Livestream, QrCodes, QrCode } from './team'
import { Video, Photos, Sponsors } from './media'
import { PitSchedule, Batteries, Specs } from './pit'
import { Opponents, Trend } from './scouting'
import { useT } from '@/lib/i18n'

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
  'pit-schedule': { id: 'pit-schedule', title: 'Pit schedule', description: 'Judging, inspection and other times, with a reminder before each.', needsTeam: false, grow: 1, scrolls: true },
  batteries: { id: 'batteries', title: 'Batteries', description: 'Which batteries are charged, charging or in the robot. Change them here or from the phone.', needsTeam: false, grow: 1.1, scrolls: true },
  opponents: { id: 'opponents', title: 'Partners and opponents', description: 'Rank, ratings, strengths and recent scores of the teams in your next match.', needsTeam: true, grow: 1.6, scrolls: true },
  trend: { id: 'trend', title: 'Our trend', description: 'Your scores at this event and your EPA at each event this season.', needsTeam: true, grow: 1.3 },
  specs: { id: 'specs', title: 'Robot specs', description: 'Drivetrain, mechanisms and autos, for judges and visitors.', needsTeam: false, grow: 1, scrolls: true },
  message: { id: 'message', title: 'Welcome', description: 'Your team message and logo for visitors.', needsTeam: false, grow: 1 },
}

export function Widget({ id, ctx }: { id: WidgetId; ctx: DisplayCtx }) {
  const tr = useT()
  const meta = WIDGETS[id]
  const opts = ctx.prefs.widgetOpts[id] ?? {}
  const headingId = useId()
  const [paused, setPaused] = useState(false)
  const autoScroll = id === 'rankings' || id === 'upcoming'
  const title = opts.title?.trim() || (id === 'message' && ctx.prefs.displayName.trim() ? ctx.prefs.displayName.trim() : tr(meta.title))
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
            {ctx.team != null && allianceOf(preview, ctx.team) ? ` · ${allianceOf(preview, ctx.team) === 'red' ? tr('you are red') : tr('you are blue')}` : ''}
          </span>
        ) : null}
        {autoScroll && ctx.prefs.autoScroll ? (
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
            {paused ? tr('Resume scrolling') : tr('Pause scrolling')}
          </button>
        ) : null}
      </div>
      <AutoScroll enabled={autoScroll && ctx.prefs.autoScroll && !paused} reduced={ctx.reducedMotion} focusable={!!meta.scrolls} labelledBy={headingId}
        anchor={id === 'our-schedule' ? ctx.queue?.match?.key ?? null : null}>
        {meta.needsTeam && ctx.team == null ? <NeedsTeam />
          : meta.scrolls || meta.fills ? <WidgetContent id={id} ctx={ctx} />
          : <FitToSpace><WidgetContent id={id} ctx={ctx} /></FitToSpace>}
      </AutoScroll>
    </section>
  )
}

/**
 * A card with far more room than it needs (say Next match alone in a column on
 * a big TV) scales its content up to use it, up to 1.6×, instead of leaving
 * the bottom half of the card empty. Big screens only; phones stack and scroll.
 */
function FitToSpace({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const box = el?.parentElement
    if (!el || !box) return
    let frame = 0
    let last = ''
    const fit = (force: boolean) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const w = box.clientWidth
        const h = box.clientHeight
        const key = `${Math.round(w / 2)}x${Math.round(h / 2)}`
        if (!force && key === last) return
        last = key
        el.style.zoom = ''
        if (!window.matchMedia('(min-width: 961px)').matches) return
        const natural = el.getBoundingClientRect().height
        if (natural <= 0 || h < natural * 1.25) return
        const fits = (z: number) => {
          el.style.zoom = String(z)
          return el.getBoundingClientRect().height <= h - 8 && el.scrollWidth <= el.clientWidth + 1
        }
        let lo = 1
        let hi = Math.min(1.6, h / natural)
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) / 2
          if (fits(mid)) lo = mid
          else hi = mid
        }
        el.style.zoom = lo >= 1.05 ? String(Math.floor(lo * 100) / 100) : ''
      })
    }
    fit(true)
    const ro = new ResizeObserver(() => fit(false))
    ro.observe(box)
    let timer: ReturnType<typeof setTimeout> | undefined
    const mo = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => fit(true), 200) })
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); ro.disconnect(); mo.disconnect() }
  }, [])
  return <div ref={ref} className="fit">{children}</div>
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
    case 'pit-schedule': return <PitSchedule ctx={ctx} />
    case 'batteries': return <Batteries ctx={ctx} />
    case 'opponents': return <Opponents ctx={ctx} />
    case 'trend': return <Trend ctx={ctx} />
    case 'specs': return <Specs ctx={ctx} />
  }
}

/**
 * Slowly scrolls overflowing content so a wall-mounted screen shows all of it.
 * Stops while the pointer or keyboard focus is inside. With reduced motion it
 * pages instead of gliding.
 */

export { QrCode }
