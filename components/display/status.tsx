// Status pieces of the pit display: data-source labels, what's on the field,
// staleness warnings and the loading/error screen.
import Link from 'next/link'
import { nexusDelay, nexusOnField, type NexusEvent } from '@/lib/nexus'
import { nextOnField, type Timing } from '@/lib/derive'
import type { PitPrefs } from '@/lib/settings'
import { formatClock, formatDuration, seasonLabel } from '@/lib/time'
import type { EventSnapshot, SourceStatus } from '@/lib/types'

export function SourceLabel({ name, status, now }: { name: string; status: SourceStatus; now: number }) {
  const text =
    status.state === 'off' ? 'not connected'
    : status.state === 'loading' ? 'connecting…'
    : status.state === 'error' ? (status.at ? `problem, last update ${formatDuration(now - status.at)} ago` : 'unreachable')
    : status.at ? `updated ${formatDuration(now - status.at)} ago` : 'ok'
  return <span className={`src ${status.state}`} title={status.message}>{name}: {text}</span>
}

/** "Qualification 12" → "Q12", "Playoff 3" → "M3", "Final 2" → "F2". */
export function shortNexusLabel(label: string): string {
  return label
    .replace(/^Qualification\s+/i, 'Q').replace(/^Practice\s+/i, 'P')
    .replace(/^Playoff\s+/i, 'M').replace(/^Final\s+/i, 'F').replace(/\s+Replay$/i, ' replay')
}

export function nexusField(nexus: NexusEvent) {
  const onField = nexusOnField(nexus)
  const d = nexusDelay(nexus)
  return {
    onField: onField ? shortNexusLabel(onField.label) : '–',
    queuing: shortNexusLabel(nexus.nowQueuing ?? ''),
    delay: d == null || Math.abs(d) < 2 * 60_000 ? (d == null ? '' : 'on schedule') : d > 0 ? `${formatDuration(d)} behind` : `${formatDuration(d)} ahead`,
  }
}

export function fieldStatus(snapshot: EventSnapshot, timing: Timing, now: number, tz: string | null, prefs: PitPrefs) {
  const ms = snapshot.matches
  if (!ms.length) return { k: 'Field', v: 'No schedule yet', s: '' }
  const next = nextOnField(ms)
  if (!next) return { k: 'Field', v: 'All matches played', s: '' }
  const started = ms.some(m => m.played)
  if (!started && next.scheduled != null && next.scheduled > now) {
    return { k: 'First match', v: next.label, s: `Starts ${formatClock(next.scheduled, tz, prefs.clock)}` }
  }
  const d = timing.delay
  const s = d == null ? '' : Math.abs(d) < 2 * 60_000 ? 'On schedule' : d > 0 ? `${formatDuration(d)} behind` : `${formatDuration(d)} ahead`
  return { k: 'Up next on field', v: next.label, s }
}

const ago = (t: number, now: number) => (now - t < 60_000 ? 'less than a minute ago' : `${formatDuration(now - t)} ago`)

export function staleness(sources: Record<string, SourceStatus>, restoredAt: number | null, now: number): string | null {
  const live = Object.values(sources).filter(s => s.state !== 'off')
  if (!live.length || !live.every(s => s.state === 'error')) return null
  const last = Math.max(restoredAt ?? 0, ...live.map(s => s.at ?? 0))
  return last ? `Offline: showing data from ${ago(last, now)}. Retrying…` : 'Can’t reach the data sources. Retrying…'
}

export function LoadingOrError({ sources, code, season, changeEventHref }: { sources: Record<string, SourceStatus>; code: string; season: number; changeEventHref: string }) {
  const failed = Object.values(sources).filter(s => s.state !== 'off').every(s => s.state === 'error')
  if (!failed) {
    return (
      <div className="widget" style={{ maxWidth: '40rem', margin: '2rem auto' }} role="status">
        <h2 style={{ fontSize: '1.5rem' }}>Loading {code}…</h2>
        <p className="muted">Getting the schedule, rankings and stats.</p>
      </div>
    )
  }
  return (
    <div className="widget" style={{ maxWidth: '40rem', margin: '2rem auto', gap: '0.75rem' }} role="alert">
      <h2 style={{ fontSize: '1.5rem' }}>Couldn’t load {code} ({seasonLabel(season)})</h2>
      <p style={{ margin: 0 }}>{sources.ftcscout?.message ?? 'The data sources could not be reached.'}</p>
      <p className="muted" style={{ margin: 0 }}>Check the event code and season, and the internet connection. The display keeps retrying.</p>
      <p style={{ margin: 0 }}><Link className="btn outline" href={changeEventHref}>Choose a different event</Link></p>
    </div>
  )
}
