'use client'
// Small form controls shared by the settings tabs: radio groups, toggles,
// number fields and hex color fields.
import { useEffect, useId, useState } from 'react'
import { parseHex } from '@/lib/settings'

export function Radio<T extends string>({ legend, name, value, options, onChange, hint }: {
  legend: string
  name: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  hint?: string
}) {
  const id = useId()
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend>{legend}</legend>
      <div className="seg">
        {options.map(o => (
          <label key={o.value}>
            <input type="radio" name={`${name}-${id}`} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint ? <p className="hint" id={`${id}-hint`}>{hint}</p> : null}
    </fieldset>
  )
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId()
  return (
    <div>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-describedby={hint ? id : undefined} />
        <span>{label}</span>
      </label>
      {hint ? <p className="hint" id={id} style={{ marginLeft: '2rem' }}>{hint}</p> : null}
    </div>
  )
}


export function NumberField({ label, value, min, max, step = 1, onChange, hint, suffix }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; hint?: string; suffix?: string
}) {
  const id = useId()
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const valid = (v: number) => Number.isFinite(v) && v >= min && v <= max
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
        <input id={id} type="number" min={min} max={max} step={step} value={draft} style={{ maxWidth: '8rem' }}
          onChange={e => {
            setDraft(e.target.value)
            const v = Number(e.target.value)
            if (e.target.value !== '' && valid(v)) onChange(v)
          }}
          onBlur={() => setDraft(String(value))}
          aria-describedby={hint ? `${id}-h` : undefined} />
        {suffix ? <span>{suffix}</span> : null}
      </div>
      {hint ? <p className="hint" id={`${id}-h`}>{hint}</p> : null}
    </div>
  )
}


export function HexField({ value, onCommit, label = 'Hex code' }: { value: string; onCommit: (hex: string) => void; label?: string }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  useEffect(() => { setDraft(value); setError('') }, [value])
  const commit = () => {
    const hex = parseHex(draft)
    if (!draft.trim() && !value) return
    if (hex) {
      setError('')
      onCommit(hex)
    } else {
      setError('Use a hex code like #1E88E5 or #18E.')
    }
  }
  const preview = parseHex(draft)
  return (
    <div className="field" style={{ maxWidth: '20rem' }}>
      <label htmlFor={id}>{label}</label>
      <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
        <span className="swatch" aria-hidden style={{ background: preview ?? 'transparent', flexShrink: 0 }} />
        <input id={id} type="text" inputMode="text" autoComplete="off" spellCheck={false} maxLength={7} value={draft}
          onChange={e => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit() } }}
          aria-invalid={!!error} aria-describedby={`${id}-h`} style={{ fontFamily: 'var(--mono)' }} />
      </div>
      <p className={error ? 'notice error' : 'hint'} id={`${id}-h`} role={error ? 'alert' : undefined}>
        {error || 'Type your team\u2019s exact color, e.g. #1E88E5. Press Enter to apply.'}
      </p>
    </div>
  )
}
