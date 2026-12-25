'use client'
// Widgets a team fills in for visitors: checklist, welcome message, robot
// model, livestream and QR codes.
import { useEffect, useState } from 'react'
import { Empty, teamName, type DisplayCtx } from '../ui'
import { PauseIcon, PlayIcon } from '../icons'
import dynamic from 'next/dynamic'
import { CAD_CHANGED, cadFormatOf, loadCad, type StoredCad } from '@/lib/cad'
import { streamView } from '@/lib/stream'
import { qrPath } from '@/lib/qr'
import { BRAND_ORANGE } from '@/lib/settings'
import { DEMO_TEAM } from '@/lib/demo'
import type { CadSource } from '../RobotViewer'
import { useT } from '@/lib/i18n'

// three.js is large: only load it when a Robot widget is on screen.
const RobotViewer = dynamic(() => import('../RobotViewer'), { ssr: false, loading: () => <LoadingViewer /> })

// ── Checklist ────────────────────────────────────────────────────────────────

export function Checklist({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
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
  if (!items.length) return <Empty title={tr('No checklist items')}><span>{tr('Add items in Settings → Widget content.')}</span></Empty>
  const count = items.filter((_, i) => done[i]).length
  return (
    <div>
      <p className="progress-text" aria-live="polite">{ctx.queue?.match ? tr('{n} of {total} done for {match}', { n: count, total: items.length, match: ctx.queue.match.label }) : tr('{n} of {total} done', { n: count, total: items.length })}</p>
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

export function Message({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const message = ctx.prefs.message.trim()
  const { logo } = ctx.prefs
  if (!message && !logo) return <Empty title={tr('Add a welcome message')}><span>{tr('Add a message in Settings → Widget content, and a logo under Team.')}</span></Empty>
  return (
    <div className="message-card">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={tr('{name} logo', { name: ctx.prefs.displayName.trim() || (ctx.team != null ? teamName(ctx, ctx.team) : '') || tr('Team') })} />
      ) : null}
      {message ? <p>{message}</p> : null}
    </div>
  )
}


// ── Robot (CAD) ──────────────────────────────────────────────────────────────

export function Robot({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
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
      <Empty title={tr('Show off your robot')}>
        <span>{tr('Export your CAD as GLB, STL, OBJ or 3MF and add it in Settings → Widget content.')}</span>
      </Empty>
    )
  }
  const caption = ctx.prefs.cadCaption.trim()
  const who = ctx.prefs.displayName.trim() || (ctx.team != null ? teamName(ctx, ctx.team) : null) || tr('the team')
  const spin = !paused && !ctx.reducedMotion
  return (
    <div className="robot">
      <RobotViewer
        source={source}
        color={ctx.prefs.accent || BRAND_ORANGE}
        spin={spin}
        label={`${tr('3D model of {who}’s robot', { who })}${caption ? `: ${caption}` : ''}. ${tr('Drag or use the arrow keys to turn it, plus and minus to zoom, 0 to reset.')}`}
      />
      <div className="robot-foot">
        {caption ? <p className="robot-caption">{caption}</p> : <span />}
        {!ctx.reducedMotion ? (
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
            {paused ? tr('Resume turning') : tr('Pause turning')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

// ── Livestream ───────────────────────────────────────────────────────────────

export function Livestream({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const url = ctx.prefs.streamUrl || ctx.snapshot.event?.liveStreamUrl || null
  const view = streamView(url, typeof window === 'undefined' ? '' : window.location.hostname)
  if (!view) {
    return (
      <Empty title={tr('No livestream for this event')}>
        <span>{tr('When the event posts one it appears here. You can also paste a stream link in Settings → Widget content.')}</span>
      </Empty>
    )
  }
  if (view.kind === 'link') {
    return (
      <Empty title={tr('This stream can’t be shown here')}>
        <a className="btn outline" href={view.href} target="_blank" rel="noreferrer">{tr('Open the livestream')}</a>
      </Empty>
    )
  }
  return (
    <div className="stream">
      <iframe
        src={view.src}
        title={tr('{event} livestream ({provider}, muted)', { event: ctx.snapshot.event?.name ?? tr('Event'), provider: view.provider })}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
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

export function QrCodes({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const items = ctx.prefs.qrCodes
  if (!items.length) {
    return <Empty title={tr('Add a QR code')}><span>{tr('Add up to three in Settings → Widget content: your website, socials or a donation page.')}</span></Empty>
  }
  return (
    <ul className="qr-list">
      {items.map((q, i) => (
        <li key={i}>
          <QrCode text={q.url} label={`QR code: ${q.label || q.url}`} />
          <strong>{q.label || tr('Scan me')}</strong>
          <span className="qr-url">{q.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
        </li>
      ))}
    </ul>
  )
}

function LoadingViewer() {
  const tr = useT()
  return <p className="robot-msg">{tr('Loading the 3D viewer…')}</p>
}
