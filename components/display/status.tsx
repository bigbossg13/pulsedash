// Status pieces of the pit display: data-source labels, what's on the field,
// staleness warnings and the loading/error screen.
import Link from 'next/link'
import { nexusDelay, nexusOnField, type NexusEvent } from '@/lib/nexus'
import { nextOnField, type Timing } from '@/lib/derive'
import type { PitPrefs } from '@/lib/settings'
import { formatClock, formatDuration, seasonLabel } from '@/lib/time'
import type { EventSnapshot, SourceStatus } from '@/lib/types'
import { useT, type TFn } from '@/lib/i18n'

export function SourceLabel({ name, status, now }: { name: string; status: SourceStatus; now: number }) {
  const t = useT()
  const text =
    status.state === 'off' ? t('not connected')
    : status.state === 'loading' ? t('connecting…')
    : status.state === 'error' ? (status.at ? t('problem, last update {d} ago', { d: formatDuration(now - status.at) }) : t('unreachable'))
    : status.at ? t('updated {d} ago', { d: formatDuration(now - status.at) }) : 'ok'
  return <span className={`src ${status.state}`} title={status.message}>{name}: {text}</span>
}

/** "Qualification 12" → "Q12", "Playoff 3" → "M3", "Final 2" → "F2". */
export function shortNexusLabel(label: string): string {
  return label
    .replace(/^Qualification\s+/i, 'Q').replace(/^Practice\s+/i, 'P')
    .replace(/^Playoff\s+/i, 'M').replace(/^Final\s+/i, 'F').replace(/\s+Replay$/i, ' replay')
}

const offset = (t: TFn, d: number) => (d > 0 ? t('{d} behind', { d: formatDuration(d) }) : t('{d} ahead', { d: formatDuration(d) }))

export function nexusField(nexus: NexusEvent, t: TFn) {
  const onField = nexusOnField(nexus)
  const d = nexusDelay(nexus)
  return {
    onField: onField ? shortNexusLabel(onField.label) : '–',
    queuing: shortNexusLabel(nexus.nowQueuing ?? ''),
    delay: d == null || Math.abs(d) < 2 * 60_000 ? (d == null ? '' : t('on schedule')) : offset(t, d),
  }
}

export function fieldStatus(snapshot: EventSnapshot, timing: Timing, now: number, tz: string | null, prefs: PitPrefs, t: TFn) {
  const ms = snapshot.matches
  if (!ms.length) return { k: t('Field'), v: t('No schedule yet'), s: '' }
  const next = nextOnField(ms)
  if (!next) return { k: t('Field'), v: t('All matches played'), s: '' }
  const started = ms.some(m => m.played)
  if (!started && next.scheduled != null && next.scheduled > now) {
    return { k: t('First match'), v: next.label, s: t('Starts {time}', { time: formatClock(next.scheduled, tz, prefs.clock) }) }
  }
  const d = timing.delay
  const s = d == null ? '' : Math.abs(d) < 2 * 60_000 ? t('On schedule') : offset(t, d)
  return { k: t('Up next on field'), v: next.label, s }
}

const ago = (t: TFn, at: number, now: number) => (now - at < 60_000 ? t('less than a minute ago') : t('{d} ago', { d: formatDuration(now - at) }))

export function staleness(sources: Record<string, SourceStatus>, restoredAt: number | null, now: number, t: TFn): string | null {
  const live = Object.values(sources).filter(s => s.state !== 'off')
  if (!live.length || !live.every(s => s.state === 'error')) return null
  const last = Math.max(restoredAt ?? 0, ...live.map(s => s.at ?? 0))
  return last ? t('Offline: showing data from {ago}. Retrying…', { ago: ago(t, last, now) }) : t('Can’t reach the data sources. Retrying…')
}

export function LoadingOrError({ sources, code, season, changeEventHref }: { sources: Record<string, SourceStatus>; code: string; season: number; changeEventHref: string }) {
  const t = useT()
  const failed = Object.values(sources).filter(s => s.state !== 'off').every(s => s.state === 'error')
  if (!failed) {
    return (
      <div className="widget" style={{ maxWidth: '40rem', margin: '2rem auto' }} role="status">
        <h2 style={{ fontSize: '1.5rem' }}>{t('Loading {code}…', { code })}</h2>
        <p className="muted">{t('Getting the schedule, rankings and stats.')}</p>
      </div>
    )
  }
  return (
    <div className="widget" style={{ maxWidth: '40rem', margin: '2rem auto', gap: '0.75rem' }} role="alert">
      <h2 style={{ fontSize: '1.5rem' }}>{t('Couldn’t load {code} ({season})', { code, season: seasonLabel(season) })}</h2>
      <p style={{ margin: 0 }}>{sources.ftcscout?.message ?? t('The data sources could not be reached.')}</p>
      <p className="muted" style={{ margin: 0 }}>{t('Check the event code and season, and the internet connection. The display keeps retrying.')}</p>
      <p style={{ margin: 0 }}><Link className="btn outline" href={changeEventHref}>{t('Choose a different event')}</Link></p>
    </div>
  )
}
