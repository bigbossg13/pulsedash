'use client'
// Widget content tab: each widget's settings in a folding section that says
// whether the widget is on the display and can add it.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { pagesOf, sanitizePrefs, type PitPrefs, type WidgetId } from '@/lib/settings'
import { MAX_QR, isSafeQrUrl, type QrItem } from '@/lib/qr'
import { WIDGETS } from '../widgets'
import { isHttpsUrl } from '@/lib/url'
import type { TabProps } from './types'
import { RobotFields } from './RobotFields'
import { MediaUploads, PhotoFields, VideoFields } from './MediaFields'
import { BatteryFields, PitScheduleFields, SpecFields } from './PitFields'

function StreamField({ prefs, set }: { prefs: PitPrefs; set: TabProps['set'] }) {
  const id = useId()
  const [value, setValue] = useState(prefs.streamUrl)
  const [error, setError] = useState('')
  return (
    <div className="field">
      <label htmlFor={id}>Livestream link</label>
      <input id={id} type="url" value={value} placeholder="Uses the event’s stream when empty" maxLength={300}
        onChange={e => setValue(e.target.value)}
        onBlur={() => {
          const v = value.trim()
          if (!v) { setError(''); set('streamUrl', '') }
          else if (isHttpsUrl(v)) { setError(''); set('streamUrl', v) }
          else setError('Use a link that starts with https://')
        }}
        aria-describedby={`${id}-h`} aria-invalid={error ? true : undefined} />
      {error ? <p className="notice error" role="alert">{error}</p> : null}
      <p className="hint" id={`${id}-h`}>For the Livestream widget. YouTube and Twitch links play in the display, muted.</p>
    </div>
  )
}

function QrFields({ prefs, set }: { prefs: PitPrefs; set: TabProps['set'] }) {
  const baseId = useId()
  const [rows, setRows] = useState<QrItem[]>(prefs.qrCodes.length ? prefs.qrCodes : [])
  const [error, setError] = useState('')
  const commit = (next: QrItem[]) => {
    const bad = next.find(r => r.url.trim() && !isSafeQrUrl(r.url.trim()))
    setError(bad ? `“${bad.url}” isn’t a web link. Start it with https://` : '')
    set('qrCodes', next.filter(r => r.url.trim() && isSafeQrUrl(r.url.trim())).map(r => ({ label: r.label.trim(), url: r.url.trim() })))
  }
  const edit = (i: number, key: keyof QrItem, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)))
  return (
    <fieldset>
      <legend>QR codes</legend>
      <p className="hint">For the Scan me widget: your website, socials, a sponsor page or a donation link. Up to {MAX_QR}.</p>
      {rows.map((r, i) => (
        <div className="row" key={i} role="group" aria-label={`QR code ${i + 1}`}>
          <div className="field">
            <label htmlFor={`${baseId}-l${i}`}>Label</label>
            <input id={`${baseId}-l${i}`} type="text" maxLength={40} value={r.label} placeholder="Our website" onChange={e => edit(i, 'label', e.target.value)} onBlur={() => commit(rows)} />
          </div>
          <div className="field">
            <label htmlFor={`${baseId}-u${i}`}>Link</label>
            <input id={`${baseId}-u${i}`} type="url" maxLength={300} value={r.url} placeholder="https://…" onChange={e => edit(i, 'url', e.target.value)} onBlur={() => commit(rows)} />
          </div>
          <button type="button" className="btn ghost small" onClick={() => { const next = rows.filter((_, j) => j !== i); setRows(next); commit(next) }}>
            Remove<span className="sr-only"> QR code {i + 1}</span>
          </button>
        </div>
      ))}
      {error ? <p className="notice error" role="alert">{error}</p> : null}
      {rows.length < MAX_QR ? (
        <button type="button" className="btn outline small" onClick={() => setRows([...rows, { label: '', url: '' }])}>Add a QR code</button>
      ) : null}
    </fieldset>
  )
}

function ChecklistField({ prefs, set }: Pick<TabProps, 'prefs' | 'set'>) {
  const id = useId()
  const [checklist, setChecklist] = useState(prefs.checklist.join('\n'))
  return (
    <div className="field">
      <label htmlFor={id}>Checklist items</label>
      <textarea id={id} value={checklist} onChange={e => setChecklist(e.target.value)} onBlur={() => set('checklist', checklist.split('\n'))} aria-describedby={`${id}-h`} />
      <p className="hint" id={`${id}-h`}>One item per line, up to 12. Ticks reset for every match.</p>
    </div>
  )
}

function MessageField({ prefs, set }: Pick<TabProps, 'prefs' | 'set'>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Welcome message</label>
      <textarea id={id} maxLength={280} value={prefs.message} placeholder="Welcome to our pit! Ask us about our robot." onChange={e => set('message', e.target.value)} aria-describedby={`${id}-h`} />
      <p className="hint" id={`${id}-h`}>Shown with your logo (Team tab). {280 - prefs.message.length} characters left.</p>
    </div>
  )
}

/** One widget's settings, folded away, saying whether the widget is on the display and offering to add it. */
function ContentSection({ widget, prefs, onChange, team, children }: { widget: WidgetId; prefs: PitPrefs; onChange: (p: PitPrefs) => void; team: number | null; children: ReactNode }) {
  const pages = pagesOf(prefs)
  const page = pages.findIndex(p => p.flat().includes(widget))
  const [added, setAdded] = useState(false)
  const addedRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (added) addedRef.current?.focus() }, [added])
  const add = () => {
    const cols = prefs.columns.map(c => [...c])
    const shortest = cols.reduce((best, c, i) => (c.length < cols[best].length ? i : best), 0)
    cols[shortest].push(widget)
    onChange(sanitizePrefs({ ...prefs, columns: cols }, team))
    setAdded(true)
  }
  const where = page < 0 ? 'Not on the display' : pages.length > 1 ? `On page ${page + 1}` : 'On the display'
  return (
    <details className="section">
      <summary>
        <span className="section-title">{WIDGETS[widget].title}</span>
        <span className={`section-status ${page < 0 ? '' : 'on'}`}>{where}</span>
      </summary>
      <div className="section-body">
        <p className="hint">{WIDGETS[widget].description}</p>
        {added ? (
          <p className="toast" role="status" tabIndex={-1} ref={addedRef}>Added to page 1. Move it under Layout if you like.</p>
        ) : page < 0 ? (
          <div className="add-row">
            <span>This widget isn’t on your display yet.</span>
            <button type="button" className="btn outline small" onClick={add}>Add it to page 1<span className="sr-only">: {WIDGETS[widget].title}</span></button>
          </div>
        ) : null}
        {children}
      </div>
    </details>
  )
}

export function ContentTab({ prefs, set, team, onChange }: TabProps) {
  const section = (widget: WidgetId, children: ReactNode) => (
    <ContentSection widget={widget} prefs={prefs} onChange={onChange} team={team}>{children}</ContentSection>
  )
  return (
    <>
      <h3>Widget content</h3>
      <p className="hint">What each widget shows. Open one to edit it; each says whether it’s on your display.</p>
      <div className="sections">
        {section('message', <MessageField prefs={prefs} set={set} />)}
        {section('checklist', <ChecklistField prefs={prefs} set={set} />)}
        {section('pit-schedule', <PitScheduleFields prefs={prefs} set={set} />)}
        {section('batteries', <BatteryFields prefs={prefs} set={set} />)}
        {section('specs', <SpecFields prefs={prefs} set={set} />)}
        {section('video', <VideoFields prefs={prefs} set={set} />)}
        {section('slides', <PhotoFields prefs={prefs} set={set} team={team} />)}
        {section('sponsors', <><MediaUploads team={team} kind="sponsor" /><p className="hint">When there are more logos than fit, the wall turns a page every {prefs.slideSeconds} seconds (the same time as photos).</p></>)}
        {section('robot', <RobotFields prefs={prefs} set={set} team={team} />)}
        {section('livestream', <StreamField prefs={prefs} set={set} />)}
        {section('qr', <QrFields prefs={prefs} set={set} />)}
      </div>
    </>
  )
}
