'use client'
// Settings for the pit tools: pit schedule, batteries and robot specs.
import { useId, useState } from 'react'
import { MAX_PIT_ITEMS, MAX_SPECS, PIT_KINDS, type PitItem, type PitPrefs, type SpecItem } from '@/lib/settings'
import { MAX_BATTERIES } from '@/lib/batteries'
import { PIT_KIND_LABEL } from '@/lib/pitSchedule'
import { NumberField } from './fields'
import type { TabProps } from './types'

type Props = { prefs: PitPrefs; set: TabProps['set'] }

export function PitScheduleFields({ prefs, set }: Props) {
  const baseId = useId()
  const [rows, setRows] = useState<PitItem[]>(prefs.pitSchedule)
  const commit = (next: PitItem[]) => set('pitSchedule', next.filter(r => /^\d{2}:\d{2}$/.test(r.time)))
  const edit = (i: number, patch: Partial<PitItem>) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...patch } : r))
    setRows(next)
    return next
  }
  return (
    <fieldset>
      <legend>Pit appointments</legend>
      <p className="hint">Times at the event. Leave the day empty for something that happens every day. Up to {MAX_PIT_ITEMS}.</p>
      {rows.map((r, i) => (
        <div className="row pit-row" key={i} role="group" aria-label={`Appointment ${i + 1}`}>
          <div className="field">
            <label htmlFor={`${baseId}-k${i}`}>What</label>
            <select id={`${baseId}-k${i}`} value={r.kind} onChange={e => commit(edit(i, { kind: e.target.value as PitItem['kind'] }))}>
              {PIT_KINDS.map(k => <option key={k} value={k}>{PIT_KIND_LABEL[k]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${baseId}-l${i}`}>Name <span className="hint">(optional)</span></label>
            <input id={`${baseId}-l${i}`} type="text" maxLength={60} value={r.label} placeholder={PIT_KIND_LABEL[r.kind]}
              onChange={e => edit(i, { label: e.target.value })} onBlur={() => commit(rows)} />
          </div>
          <div className="field">
            <label htmlFor={`${baseId}-d${i}`}>Day</label>
            <input id={`${baseId}-d${i}`} type="date" value={r.day} onChange={e => commit(edit(i, { day: e.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor={`${baseId}-t${i}`}>Time</label>
            <input id={`${baseId}-t${i}`} type="time" value={r.time} required onChange={e => commit(edit(i, { time: e.target.value }))} />
          </div>
          <div className="field">
            <label htmlFor={`${baseId}-m${i}`}>Minutes</label>
            <input id={`${baseId}-m${i}`} type="number" min={0} max={480} value={r.minutes} style={{ maxWidth: '6rem' }}
              onChange={e => edit(i, { minutes: Number(e.target.value) })} onBlur={() => commit(rows)} />
          </div>
          <button type="button" className="btn ghost small" onClick={() => { const next = rows.filter((_, j) => j !== i); setRows(next); commit(next) }}>
            Remove<span className="sr-only"> appointment {i + 1}</span>
          </button>
        </div>
      ))}
      {rows.length < MAX_PIT_ITEMS ? (
        <button type="button" className="btn outline small" onClick={() => setRows([...rows, { kind: 'judging', label: '', day: '', time: '', minutes: 10 }])}>
          Add an appointment
        </button>
      ) : null}
      <NumberField label="Remind the pit" value={prefs.pitRemind} min={0} max={60} suffix="minutes before" onChange={v => set('pitRemind', v)}
        hint="Shows a banner on the display (and plays the chime when it’s on). 0 turns the reminder off." />
    </fieldset>
  )
}

export function BatteryFields({ prefs, set }: Props) {
  const id = useId()
  const [names, setNames] = useState(prefs.batteries.join('\n'))
  return (
    <>
      <div className="field">
        <label htmlFor={id}>Battery names</label>
        <textarea id={id} value={names} onChange={e => setNames(e.target.value)} onBlur={() => set('batteries', names.split('\n'))} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>One per line, up to {MAX_BATTERIES}, e.g. “A”, “B”, “2024 #3”. Their status is kept on this display, and the phone remote can change it.</p>
      </div>
      <NumberField label="Charge time" value={prefs.chargeMinutes} min={10} max={240} suffix="minutes" onChange={v => set('chargeMinutes', v)}
        hint="After this long on the charger, a battery shows “probably full”." />
    </>
  )
}

export function SpecFields({ prefs, set }: Props) {
  const baseId = useId()
  const [rows, setRows] = useState<SpecItem[]>(prefs.specs.length ? prefs.specs : [
    { label: 'Drivetrain', value: '' }, { label: 'Intake', value: '' }, { label: 'Scoring', value: '' }, { label: 'Autos', value: '' },
  ])
  const commit = (next: SpecItem[]) => set('specs', next)
  const edit = (i: number, key: keyof SpecItem, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)))
  return (
    <fieldset>
      <legend>Robot specs</legend>
      <p className="hint">Short lines for judges and visitors. Empty rows aren’t shown. Up to {MAX_SPECS}.</p>
      {rows.map((r, i) => (
        <div className="row" key={i} role="group" aria-label={`Spec ${i + 1}`}>
          <div className="field">
            <label htmlFor={`${baseId}-l${i}`}>Label</label>
            <input id={`${baseId}-l${i}`} type="text" maxLength={40} value={r.label} onChange={e => edit(i, 'label', e.target.value)} onBlur={() => commit(rows)} />
          </div>
          <div className="field" style={{ flex: 2 }}>
            <label htmlFor={`${baseId}-v${i}`}>Details</label>
            <input id={`${baseId}-v${i}`} type="text" maxLength={200} value={r.value} placeholder="e.g. Mecanum, 312 rpm" onChange={e => edit(i, 'value', e.target.value)} onBlur={() => commit(rows)} />
          </div>
          <button type="button" className="btn ghost small" onClick={() => { const next = rows.filter((_, j) => j !== i); setRows(next); commit(next) }}>
            Remove<span className="sr-only"> spec {i + 1}</span>
          </button>
        </div>
      ))}
      {rows.length < MAX_SPECS ? <button type="button" className="btn outline small" onClick={() => setRows([...rows, { label: '', value: '' }])}>Add a line</button> : null}
    </fieldset>
  )
}
