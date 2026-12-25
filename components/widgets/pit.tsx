'use client'
// Pit tools: the pit schedule (judging, inspection...), the battery tracker
// and the robot spec card.
import { Empty, type DisplayCtx } from '../ui'
import { formatClock, formatDuration, formatRelative } from '@/lib/time'
import { eventDays, pitSlots, PIT_KIND_LABEL, type PitSlot } from '@/lib/pitSchedule'
import { BATTERY_LABEL, BATTERY_STATUSES, batteriesOf, summarize, useBatteryLog, type BatteryStatus } from '@/lib/batteries'
import { useT } from '@/lib/i18n'

export function usePitSlots(ctx: DisplayCtx): PitSlot[] {
  const days = eventDays(ctx.snapshot.event?.start ?? null, ctx.snapshot.event?.end ?? null, ctx.now, ctx.timeZone)
  return pitSlots(ctx.prefs.pitSchedule, days, ctx.now, ctx.timeZone, ctx.prefs.pitRemind)
}

// ── Pit schedule ─────────────────────────────────────────────────────────────

export function PitSchedule({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const slots = usePitSlots(ctx)
  if (!ctx.prefs.pitSchedule.length) {
    return <Empty title={t('No pit appointments')}><span>{t('Add judging, inspection and other times in Settings → Widget content.')}</span></Empty>
  }
  // Earlier days' appointments are over: keep today's and what's still ahead.
  const today = new Date(ctx.now).toDateString()
  const shown = slots.filter(s => s.state !== 'done' || new Date(s.start).toDateString() === today)
  if (!shown.length) return <Empty title={t('All done')}><span>{t('Every pit appointment is over.')}</span></Empty>
  const clock = (x: number) => formatClock(x, ctx.timeZone, ctx.prefs.clock)
  const multiDay = new Set(shown.map(s => new Date(s.start).toDateString())).size > 1
  return (
    <ol className="pit-list">
      {shown.map((s, i) => (
        <li key={i} className={`pit-slot ${s.state}`}>
          <span className="pit-time">
            {multiDay ? <span className="pit-day">{new Date(s.start).toLocaleDateString(undefined, { weekday: 'short', timeZone: ctx.timeZone ?? undefined })} </span> : null}
            {clock(s.start)}
          </span>
          <span className="pit-what">
            <strong>{s.item.label || t(PIT_KIND_LABEL[s.item.kind])}</strong>
            {s.item.label ? <span className="hint">{t(PIT_KIND_LABEL[s.item.kind])}</span> : null}
          </span>
          <span className={`badge ${s.state === 'now' ? 'now' : s.state === 'soon' ? 'soon' : ''}`}>
            {s.state === 'done' ? t('Done') : s.state === 'now' ? t('Now') : formatRelative(s.start, ctx.now)}
          </span>
        </li>
      ))}
    </ol>
  )
}

// ── Batteries ────────────────────────────────────────────────────────────────

export function Batteries({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const { log, setStatus } = useBatteryLog(ctx.team)
  const names = ctx.prefs.batteries
  if (!names.length) return <Empty title={t('No batteries yet')}><span>{t('Name your batteries in Settings → Widget content.')}</span></Empty>
  const list = batteriesOf(names, log, ctx.now, ctx.prefs.chargeMinutes)
  return (
    <div>
      <p className="progress-text">{summarize(list).map(([s, n]) => `${n} ${t(BATTERY_LABEL[s]).toLowerCase()}`).join(' · ')}</p>
      <ul className="battery-list">
        {list.map(b => (
          <li key={b.name} className={`battery b-${b.status}`}>
            <span className="b-name">{b.name}</span>
            <span className="b-state">
              <strong>{t(BATTERY_LABEL[b.status])}</strong>
              <span className="hint">
                {[b.known ? formatDuration(ctx.now - b.since) : null, b.probablyFull ? t('probably full') : null, b.next ? t('use next') : null]
                  .filter(Boolean).join(' · ')}
              </span>
            </span>
            <label className="b-pick">
              <span className="sr-only">{t('Status of battery {name}', { name: b.name })}</span>
              <select value={b.status} onChange={e => setStatus(b.name, e.target.value as BatteryStatus)}>
                {BATTERY_STATUSES.map(s => <option key={s} value={s}>{t(BATTERY_LABEL[s])}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Robot specs ──────────────────────────────────────────────────────────────

export function Specs({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const specs = ctx.prefs.specs
  if (!specs.length) return <Empty title={t('No robot specs yet')}><span>{t('Add drivetrain, mechanisms and autos in Settings → Widget content.')}</span></Empty>
  return (
    <dl className="spec-list">
      {specs.map((s, i) => (
        <div key={i}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  )
}
