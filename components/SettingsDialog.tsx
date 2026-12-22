'use client'
// Settings for one team's display. Every change applies immediately (so the
// display behind the dialog previews it) and is saved on this device.
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  BRAND_ORANGE, LAYOUT_PRESETS, MAX_LOGO_BYTES, WIDGET_IDS, defaultPrefs, encodePrefs, isSafeLogo, isSafeProxy,
  MAX_PAGES, pagesOf, parseHex, sanitizeColumns, sanitizePrefs, type PitPrefs, type WidgetId,
  COLUMN_WIDTHS, MAX_COLUMNS, MAX_SLIDE_LINKS, isSafeImageUrl, widthsOf, type ColumnWidth, type WidgetOpts, type WidgetSize, type WidgetText,
} from '@/lib/settings'
import { DEFAULT_PROXY } from '@/lib/ftcevents'
import { parseVideoList } from '@/lib/video'
import { playChime } from '@/lib/chime'
import { MAX_MEDIA, MEDIA_CHANGED, deleteMedia, listMedia, mediaChanged, newMediaId, saveMedia, shrinkImage as shrinkMedia, type MediaItem, type MediaKind } from '@/lib/media'
import { MAX_QR, isSafeQrUrl, type QrItem } from '@/lib/qr'
import { REMOTE_CHANGED, formatRoom, loadRoom, newRoomCode, pairingUrl, relayBase, saveRoom } from '@/lib/remote'
import { QrCode } from './widgets'
import { CAD_ACCEPT, CAD_CHANGED, CAD_FORMATS, MAX_CAD_BYTES, cadFormatOf, deleteCad, isSafeCadUrl, loadCad, saveCad, type StoredCad } from '@/lib/cad'
import type { SourceStatus } from '@/lib/types'
import { WIDGETS } from './widgets'
import { ArrowIcon, TrashIcon } from './icons'

const TABS = [
  { id: 'team', label: 'Team', desc: 'Number, name, logo, colors' },
  { id: 'layout', label: 'Layout', desc: 'Pages, columns, widgets' },
  { id: 'content', label: 'Widget content', desc: 'Video, photos, robot, QR…' },
  { id: 'look', label: 'Readability', desc: 'Theme, text size, motion' },
  { id: 'timing', label: 'Timing & data', desc: 'Queue alerts, ratings' },
  { id: 'remote', label: 'Phone remote', desc: 'Control it from a phone' },
  { id: 'share', label: 'Share & backup', desc: 'Other screens, backups' },
] as const
type TabId = (typeof TABS)[number]['id']

const WIDTH_LABEL: Record<ColumnWidth, string> = { 1: 'Normal', 1.5: 'Wide', 2: 'Extra wide' }

const TEAM_COLORS = ['#ff9b25', '#c62828', '#1d5fd1', '#2e7d32', '#6a1b9a', '#00838f', '#f9a825', '#37474f', '#d81b60', '#000000']

export interface SettingsProps {
  open: boolean
  onClose: () => void
  prefs: PitPrefs
  onChange: (p: PitPrefs) => void
  team: number | null
  season: number
  eventCode: string
  demo: boolean
  ftcEvents: SourceStatus
  onSwitchTeam: (team: number | null) => void
  changeEventHref: string
}

export default function SettingsDialog(props: SettingsProps) {
  const { open, onClose, prefs, onChange, team } = props
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<TabId>('team')
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const baseId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const set = <K extends keyof PitPrefs>(key: K, value: PitPrefs[K]) => onChange(sanitizePrefs({ ...prefs, [key]: value }, team))

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    let next = i + delta
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = TABS.length - 1
    if (next === i) return
    e.preventDefault()
    const t = TABS[(next + TABS.length) % TABS.length]
    setTab(t.id)
    tabRefs.current[t.id]?.focus()
  }

  return (
    <dialog
      ref={ref}
      className="settings"
      aria-labelledby={`${baseId}-title`}
      onClose={onClose}
      onCancel={onClose}
      onClick={e => { if (e.target === ref.current) onClose() }}
    >
      <div className="settings-inner">
        <div className="settings-nav">
          <h2 id={`${baseId}-title`}>Settings</h2>
          <div className="settings-tabs" role="tablist" aria-orientation="vertical" aria-labelledby={`${baseId}-title`}>
            {TABS.map((t, i) => (
              <button
                key={t.id}
                ref={el => { tabRefs.current[t.id] = el }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`${baseId}-panel`}
                tabIndex={tab === t.id ? 0 : -1}
                aria-describedby={`${baseId}-desc-${t.id}`}
                onClick={() => setTab(t.id)}
                onKeyDown={e => onTabKey(e, i)}
              >
                <span className="tab-label">{t.label}</span>
                <span className="tab-desc" id={`${baseId}-desc-${t.id}`} aria-hidden>{t.desc}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="settings-body">
          <div className="settings-panel" role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`} tabIndex={0}>
            {tab === 'team' && <TeamTab {...props} set={set} />}
            {tab === 'layout' && <LayoutTab {...props} set={set} />}
            {tab === 'content' && <ContentTab {...props} set={set} />}
            {tab === 'look' && <LookTab {...props} set={set} />}
            {tab === 'timing' && <TimingTab {...props} set={set} />}
            {tab === 'remote' && <RemoteTab {...props} set={set} />}
            {tab === 'share' && <ShareTab {...props} />}
          </div>
          <div className="settings-foot">
            <span className="hint">
              {props.demo ? 'Demo settings are saved on this device.' : `Saved automatically on this device${team != null ? ` for team ${team}` : ''}.`}
            </span>
            <button type="button" className="btn primary" onClick={onClose}>Done</button>
          </div>
        </div>
      </div>
      <button type="button" className="sr-only" onClick={onClose}>Close settings</button>
    </dialog>
  )
}

type TabProps = SettingsProps & { set: <K extends keyof PitPrefs>(key: K, value: PitPrefs[K]) => void }

function Radio<T extends string>({ legend, name, value, options, onChange, hint }: {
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

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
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

// ── Layout ───────────────────────────────────────────────────────────────────

function LayoutTab({ prefs, onChange, team }: TabProps) {
  const [focusTarget, setFocusTarget] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const pages = pagesOf(prefs)
  const [pageIdx, setPageIdx] = useState(0)
  const page = Math.min(pageIdx, pages.length - 1)
  const cols = pages[page]
  /** Writes one page's columns back to page 1 or the extra pages. */
  const writePage = (p: PitPrefs, index: number, columns: WidgetId[][]): PitPrefs =>
    index === 0 ? { ...p, columns } : { ...p, morePages: p.morePages.map((c, i) => (i === index - 1 ? columns : c)) }
  const addPage = () => {
    if (pages.length >= MAX_PAGES) return
    onChange(sanitizePrefs({ ...prefs, morePages: [...prefs.morePages, [['rankings'], ['upcoming']]] }, team))
    setPageIdx(pages.length)
    setStatus(`Page ${pages.length + 1} added. The display now rotates between pages.`)
  }
  const removePage = () => {
    if (page === 0) return
    onChange(sanitizePrefs({ ...prefs, morePages: prefs.morePages.filter((_, i) => i !== page - 1), colWidths: prefs.colWidths.filter((_, i) => i !== page) }, team))
    setPageIdx(page - 1)
    setStatus(`Page ${page + 1} removed.`)
  }
  const widths = widthsOf(prefs, page)
  const setWidth = (ci: number, w: ColumnWidth) => {
    const all = pages.map((_, i) => [...(prefs.colWidths[i] ?? [])])
    const mine = widthsOf(prefs, page)
    mine[ci] = w
    all[page] = mine
    onChange(sanitizePrefs({ ...prefs, colWidths: all }, team))
    setStatus(`Column ${ci + 1} is now ${WIDTH_LABEL[w].toLowerCase()}.`)
  }
  const setOpts = (id: WidgetId, patch: WidgetOpts) =>
    onChange(sanitizePrefs({ ...prefs, widgetOpts: { ...prefs.widgetOpts, [id]: { ...prefs.widgetOpts[id], ...patch } } }, team))
  const shown = new Set(cols.flat())
  const hidden = WIDGET_IDS.filter(id => !shown.has(id))
  const presetId = LAYOUT_PRESETS.find(p => JSON.stringify(p.columns) === JSON.stringify(cols))?.id

  useEffect(() => {
    if (!focusTarget) return
    const el = document.getElementById(focusTarget) as HTMLButtonElement | null
    if (el && !el.disabled) el.focus()
    else (document.getElementById(focusTarget.replace(/-(up|down|left|right)$/, '-remove')) as HTMLElement | null)?.focus()
    setFocusTarget(null)
  }, [focusTarget, cols])

  const apply = (next: WidgetId[][], msg: string, focus?: string) => {
    const clean = sanitizeColumns(next.filter(c => c.length))
    if (!clean) return
    onChange(sanitizePrefs(writePage(prefs, page, clean), team))
    setStatus(msg)
    if (focus) setFocusTarget(focus)
  }
  const move = (id: WidgetId, dir: 'up' | 'down' | 'left' | 'right') => {
    const next = cols.map(c => [...c])
    const ci = next.findIndex(c => c.includes(id))
    const wi = next[ci].indexOf(id)
    if (dir === 'up' || dir === 'down') {
      const to = wi + (dir === 'up' ? -1 : 1)
      if (to < 0 || to >= next[ci].length) return
      ;[next[ci][wi], next[ci][to]] = [next[ci][to], next[ci][wi]]
    } else {
      const to = ci + (dir === 'left' ? -1 : 1)
      if (to < 0 || to >= next.length) return
      next[ci].splice(wi, 1)
      next[to].push(id)
    }
    apply(next, `${WIDGETS[id].title} moved ${dir}.`, `w-${id}-${dir}`)
  }
  // Drag and drop: drop `id` into column `ci` before position `wi` (a new column if ci is past the end).
  const [dragging, setDragging] = useState<WidgetId | null>(null)
  const [dropAt, setDropAt] = useState<{ ci: number; wi: number } | null>(null)
  const moveTo = (id: WidgetId, ci: number, wi: number) => {
    const next = cols.map(c => [...c])
    const from = next.findIndex(c => c.includes(id))
    const fi = next[from].indexOf(id)
    if (ci >= next.length) next.push([])
    next[from].splice(fi, 1)
    const at = from === ci && fi < wi ? wi - 1 : wi
    next[ci].splice(Math.min(at, next[ci].length), 0, id)
    apply(next, `${WIDGETS[id].title} moved to column ${Math.min(ci + 1, next.filter(c => c.length).length)}.`)
  }
  const endDrag = () => { setDragging(null); setDropAt(null) }
  const remove = (id: WidgetId) => {
    if (cols.flat().length <= 1) return
    apply(cols.map(c => c.filter(w => w !== id)), `${WIDGETS[id].title} removed.`)
  }
  const add = (ci: number, id: WidgetId) => {
    const next = cols.map(c => [...c])
    if (ci >= next.length) next.push([id])
    else next[ci].push(id)
    apply(next, `${WIDGETS[id].title} added.`, `w-${id}-remove`)
  }

  return (
    <>
      <h3>Layout</h3>
      <fieldset>
        <legend>Pages</legend>
        <p className="hint">Add pages and the display rotates between them, so one TV can show more without small text.</p>
        <div className="row" style={{ alignItems: 'center' }}>
          <div className="seg" role="radiogroup" aria-label="Page to edit">
            {pages.map((_, i) => (
              <label key={i}>
                <input type="radio" name="page-to-edit" checked={i === page} onChange={() => setPageIdx(i)} />
                <span>Page {i + 1}</span>
              </label>
            ))}
          </div>
          {pages.length < MAX_PAGES ? <button type="button" className="btn outline small" onClick={addPage}>Add page</button> : null}
          {page > 0 ? <button type="button" className="btn ghost small" onClick={removePage}>Remove page {page + 1}</button> : null}
        </div>
        {pages.length > 1 ? (
          <div className="grid-2">
            <NumberField label="Show each page for" suffix="seconds" value={prefs.rotateSeconds} min={5} max={600} step={5}
              onChange={v => onChange(sanitizePrefs({ ...prefs, rotateSeconds: v }, team))} />
            <Toggle label="Jump to my match when it’s time to queue" checked={prefs.queueJump}
              onChange={v => onChange(sanitizePrefs({ ...prefs, queueJump: v }, team))}
              hint="Shows the page with Next match and holds it until your match is over." />
          </div>
        ) : null}
      </fieldset>
      <fieldset>
        <legend>{pages.length > 1 ? `Start page ${page + 1} from a preset` : 'Start from a preset'}</legend>
        <div className="preset-grid">
          {LAYOUT_PRESETS.map(p => (
            <button key={p.id} type="button" className="preset" aria-pressed={presetId === p.id} onClick={() => onChange(sanitizePrefs(writePage(prefs, page, p.columns), team))}>
              <strong>{p.name}</strong>
              <span>{p.description}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <h3 style={{ fontSize: '1rem', marginBottom: '0.25rem' }}>{pages.length > 1 ? `Page ${page + 1} columns` : 'Columns'}</h3>
        <p className="hint" style={{ marginBottom: '0.75rem' }}>Up to four columns. Widgets stack top to bottom; drag them by the handle, or use the arrow buttons. Make a column wider for a video or the rankings.</p>
        <div className="col-editor">
          {[...cols, ...(cols.length < MAX_COLUMNS ? [[] as WidgetId[]] : [])].map((col, ci) => (
            <div key={ci} className={`col-box ${dragging && dropAt?.ci === ci ? 'drop-target' : ''}`} role="group" aria-label={ci < cols.length ? `Column ${ci + 1}` : 'New column'}
              onDragOver={e => { if (!dragging) return; e.preventDefault(); if (e.target === e.currentTarget || !(e.target as HTMLElement).closest('.col-item')) setDropAt({ ci, wi: col.length }) }}
              onDrop={e => { e.preventDefault(); if (dragging && dropAt) moveTo(dragging, dropAt.ci, dropAt.wi); endDrag() }}>
              <h4>{ci < cols.length ? `Column ${ci + 1}` : 'New column'}</h4>
              {ci < cols.length ? (
                <div className="field col-width">
                  <label htmlFor={`colw-${page}-${ci}`}>Width</label>
                  <select id={`colw-${page}-${ci}`} value={widths[ci]} onChange={e => setWidth(ci, Number(e.target.value) as ColumnWidth)}>
                    {COLUMN_WIDTHS.map(w => <option key={w} value={w}>{WIDTH_LABEL[w]}</option>)}
                  </select>
                </div>
              ) : null}
              {col.map((id, wi) => (
                <div key={id} className={`col-item ${dragging === id ? 'dragging' : ''} ${dragging && dragging !== id && dropAt?.ci === ci && dropAt.wi === wi ? 'drop-before' : ''}`}
                  draggable onDragStart={e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragging(id) }}
                  onDragEnd={endDrag}
                  onDragOver={e => { if (!dragging) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropAt({ ci, wi: e.clientY > r.top + r.height / 2 ? wi + 1 : wi }) }}>
                  <span className="grip" aria-hidden title="Drag to move">
                    <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor"><circle cx="2.5" cy="3" r="1.4" /><circle cx="7.5" cy="3" r="1.4" /><circle cx="2.5" cy="8" r="1.4" /><circle cx="7.5" cy="8" r="1.4" /><circle cx="2.5" cy="13" r="1.4" /><circle cx="7.5" cy="13" r="1.4" /></svg>
                  </span>
                  <span>{WIDGETS[id].title}</span>
                  <button type="button" id={`w-${id}-up`} aria-label={`Move ${WIDGETS[id].title} up`} disabled={wi === 0} onClick={() => move(id, 'up')}><ArrowIcon dir="up" /></button>
                  <button type="button" id={`w-${id}-down`} aria-label={`Move ${WIDGETS[id].title} down`} disabled={wi === col.length - 1} onClick={() => move(id, 'down')}><ArrowIcon dir="down" /></button>
                  <button type="button" id={`w-${id}-left`} aria-label={`Move ${WIDGETS[id].title} to the left column`} disabled={ci === 0} onClick={() => move(id, 'left')}><ArrowIcon dir="left" /></button>
                  <button type="button" id={`w-${id}-right`} aria-label={`Move ${WIDGETS[id].title} to the right column`} disabled={ci >= cols.length - 1} onClick={() => move(id, 'right')}><ArrowIcon dir="right" /></button>
                  <button type="button" id={`w-${id}-remove`} aria-label={`Remove ${WIDGETS[id].title}`} disabled={cols.flat().length <= 1} onClick={() => remove(id)}><TrashIcon /></button>
                </div>
              ))}
              {hidden.length ? (
                <AddWidget hidden={hidden} onAdd={id => add(ci, id)} label={ci < cols.length ? `Add a widget to column ${ci + 1}` : 'Add a widget in a new column'} />
              ) : null}
            </div>
          ))}
        </div>
        <p className="sr-only" role="status">{status}</p>
      </div>
      <details className="section">
        <summary>{pages.length > 1 ? `Widget sizes, text and headings on page ${page + 1}` : 'Widget sizes, text and headings'}</summary>
        <div className="section-body">
        <p className="hint">Make a widget taller or more compact than the others in its column, change its text size, or give it your own heading.</p>
        <div className="widget-opts">
          {cols.flat().map(id => {
            const o = prefs.widgetOpts[id] ?? {}
            return (
              <div key={id} className="widget-opt" role="group" aria-label={WIDGETS[id].title}>
                <strong>{WIDGETS[id].title}</strong>
                <div className="field">
                  <label htmlFor={`wo-${id}-size`}>Height</label>
                  <select id={`wo-${id}-size`} value={o.size ?? 'normal'} onChange={e => setOpts(id, { size: e.target.value as WidgetSize })}>
                    <option value="compact">Compact</option><option value="normal">Normal</option><option value="tall">Tall</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`wo-${id}-text`}>Text</label>
                  <select id={`wo-${id}-text`} value={o.text ?? 'm'} onChange={e => setOpts(id, { text: e.target.value as WidgetText })}>
                    <option value="s">Smaller</option><option value="m">Normal</option><option value="l">Larger</option><option value="xl">Largest</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`wo-${id}-title`}>Heading</label>
                  <input id={`wo-${id}-title`} type="text" maxLength={40} placeholder={WIDGETS[id].title} value={o.title ?? ''} onChange={e => setOpts(id, { title: e.target.value })} />
                </div>
              </div>
            )
          })}
        </div>
        </div>
      </details>
      {team == null ? <p className="notice">Widgets about your team need a team number (Team tab).</p> : null}
      <details className="section">
        <summary>What each widget shows</summary>
        <div className="section-body">
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.375rem 1rem', margin: 0, fontSize: '0.9375rem' }}>
          {WIDGET_IDS.map(id => (
            <div key={id} style={{ display: 'contents' }}>
              <dt style={{ fontWeight: 600 }}>{WIDGETS[id].title}</dt>
              <dd style={{ margin: 0, color: 'var(--muted)' }}>{WIDGETS[id].description}</dd>
            </div>
          ))}
        </dl>
        </div>
      </details>
    </>
  )
}

function AddWidget({ hidden, onAdd, label }: { hidden: WidgetId[]; onAdd: (id: WidgetId) => void; label: string }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value="" onChange={e => { if (e.target.value) onAdd(e.target.value as WidgetId) }}>
        <option value="">+ Add widget…</option>
        {hidden.map(w => <option key={w} value={w}>{WIDGETS[w].title}</option>)}
      </select>
    </div>
  )
}

// ── Look ─────────────────────────────────────────────────────────────────────

function LookTab({ prefs, set, onChange, team }: TabProps) {
  const [status, setStatus] = useState('')
  const easy = prefs.theme === 'contrast' && prefs.textSize === 'xl' && prefs.font === 'readable' && prefs.motion === 'reduce'
  const applyEasy = (on: boolean) => {
    onChange(sanitizePrefs(on
      ? { ...prefs, theme: 'contrast', textSize: 'xl', font: 'readable', motion: 'reduce' }
      : { ...prefs, theme: 'auto', textSize: 'm', font: 'brand', motion: 'auto' }, team))
    setStatus(on ? 'Easiest-to-read settings are on.' : 'Back to the standard look.')
  }
  return (
    <>
      <h3>Readability</h3>
      <div className="quick-card">
        <div>
          <strong>Easiest to read</strong>
          <p className="hint">High contrast, extra-large text, the Atkinson Hyperlegible font and no moving lists, in one step. You can still change each one below.</p>
        </div>
        <button type="button" className={`btn ${easy ? 'outline' : 'primary'}`} onClick={() => applyEasy(!easy)}>
          {easy ? 'Go back to the standard look' : 'Use the easiest-to-read settings'}
        </button>
        <p className="sr-only" role="status">{status}</p>
      </div>
      <Radio legend="Theme" name="theme" value={prefs.theme} onChange={v => set('theme', v)}
        options={[{ value: 'auto', label: 'Match device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'contrast', label: 'High contrast' }]}
        hint="High contrast uses black, white and yellow with thicker outlines." />
      <Radio legend="Text size" name="text" value={prefs.textSize} onChange={v => set('textSize', v)}
        options={[{ value: 'm', label: 'Standard' }, { value: 'l', label: 'Large' }, { value: 'xl', label: 'Extra large' }, { value: 'xxl', label: 'Huge' }]}
        hint="Text already grows with the screen; this makes everything larger still for reading from a distance. Single widgets can be made larger under Layout." />
      <Radio legend="Font" name="font" value={prefs.font} onChange={v => set('font', v)}
        options={[{ value: 'brand', label: 'PulseDash' }, { value: 'readable', label: 'Atkinson Hyperlegible' }]}
        hint="Atkinson Hyperlegible was designed for low-vision readers: every letter and number is easy to tell apart." />
      <Radio legend="Motion" name="motion" value={prefs.motion} onChange={v => set('motion', v)}
        options={[{ value: 'auto', label: 'Match device' }, { value: 'reduce', label: 'Reduce motion' }]}
        hint="Reduced motion turns off smooth scrolling; long lists flip pages every 12 seconds instead." />
      <Toggle label="Scroll long lists automatically" checked={prefs.autoScroll} onChange={v => set('autoScroll', v)}
        hint="Rankings and the field queue scroll slowly so a mounted screen shows every row. Each list has a pause button." />
      <fieldset>
        <legend>Header and footer</legend>
        <Toggle label="Show the clock" checked={prefs.showClock} onChange={v => set('showClock', v)} />
        {prefs.showClock ? (
          <Radio legend="Clock" name="clock" value={prefs.clock} onChange={v => set('clock', v)}
            options={[{ value: 'auto', label: 'Match device' }, { value: '12h', label: '12-hour' }, { value: '24h', label: '24-hour' }]} />
        ) : null}
        <Toggle label="Show what’s on the field" checked={prefs.showField} onChange={v => set('showField', v)}
          hint="The next match on the field and how far behind the event is running." />
        <Radio legend="Footer" name="footer" value={prefs.footer} onChange={v => set('footer', v)}
          options={[{ value: 'full', label: 'Everything' }, { value: 'minimal', label: 'Page controls only' }, { value: 'hidden', label: 'Hidden' }]}
          hint="Data sources always come back if one of them has a problem, so you know the data may be out of date." />
      </fieldset>
      <fieldset>
        <legend>Screen</legend>
        <Toggle label="Keep the screen awake" checked={prefs.keepAwake} onChange={v => set('keepAwake', v)}
          hint="Stops laptops and tablets from sleeping while the display is open (supported browsers only)." />
        <Toggle label="Hide the mouse pointer when idle" checked={prefs.hideCursor} onChange={v => set('hideCursor', v)} />
      </fieldset>
    </>
  )
}

// ── Team ─────────────────────────────────────────────────────────────────────

function TeamTab({ prefs, set, team, onSwitchTeam, changeEventHref, demo }: TabProps) {
  const ids = { team: useId(), name: useId(), logo: useId(), upload: useId(), watch: useId(), color: useId(), color2: useId() }
  const accent = prefs.accent || BRAND_ORANGE
  const [teamInput, setTeamInput] = useState(team?.toString() ?? '')
  const [logoInput, setLogoInput] = useState(prefs.logo.startsWith('data:') ? '' : prefs.logo)
  const [logoError, setLogoError] = useState('')
  const [watch, setWatch] = useState(prefs.watch.join(', '))

  const upload = async (file: File | undefined) => {
    setLogoError('')
    if (!file) return
    try {
      const url = await shrinkImage(file)
      if (url.length > MAX_LOGO_BYTES || !isSafeLogo(url)) throw new Error('too big')
      set('logo', url)
    } catch {
      setLogoError('That image could not be used. Try a PNG or JPEG under 2 MB.')
    }
  }

  return (
    <>
      <h3>Team</h3>
      {!demo ? (
        <form className="row" onSubmit={e => {
          e.preventDefault()
          const n = Number(teamInput)
          onSwitchTeam(teamInput.trim() === '' ? null : Number.isInteger(n) && n > 0 ? n : team)
        }}>
          <div className="field">
            <label htmlFor={ids.team}>Team number</label>
            <input id={ids.team} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={teamInput} onChange={e => setTeamInput(e.target.value.replace(/\D/g, ''))} aria-describedby={`${ids.team}-h`} />
          </div>
          <button type="submit" className="btn outline">Switch team</button>
          <Link className="btn ghost" href={changeEventHref}>Change event</Link>
          <p className="hint" id={`${ids.team}-h`} style={{ flexBasis: '100%' }}>Each team keeps its own settings. Leave empty to show the whole event without a team.</p>
        </form>
      ) : null}
      <div className="field">
        <label htmlFor={ids.name}>Name on the display</label>
        <input id={ids.name} type="text" maxLength={60} value={prefs.displayName} placeholder="Uses your registered team name" onChange={e => set('displayName', e.target.value)} />
      </div>
      <fieldset>
        <legend>Logo</legend>
        <div className="row">
          <div className="field">
            <label htmlFor={ids.logo}>Image link (https)</label>
            <input id={ids.logo} type="url" value={logoInput} placeholder="https://…" onChange={e => setLogoInput(e.target.value)}
              onBlur={() => { if (!logoInput) { if (!prefs.logo.startsWith('data:')) set('logo', '') } else if (isSafeLogo(logoInput)) set('logo', logoInput); else setLogoError('Use a link that starts with https://') }} />
          </div>
          <div className="field">
            <label htmlFor={ids.upload}>…or upload</label>
            <input id={ids.upload} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => upload(e.target.files?.[0])} />
          </div>
        </div>
        {logoError ? <p className="notice error" role="alert">{logoError}</p> : null}
        {prefs.logo ? (
          <div className="row" style={{ alignItems: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={prefs.logo} alt="Current logo" className="logo-preview" />
            <button type="button" className="btn ghost small" onClick={() => { set('logo', ''); setLogoInput('') }}>Remove logo</button>
          </div>
        ) : null}
        <p className="hint">Uploaded logos stay on this device and aren’t included in share links. Use an image link to share it.</p>
      </fieldset>
      <fieldset>
        <legend>Team color</legend>
        <p className="hint">Highlights your team everywhere on the display. Pick a preset, use the color picker, or type any hex code. Text on it switches between black and white automatically so it stays readable.</p>
        <div className="swatches">
          {TEAM_COLORS.map(c => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-pressed={accent === c}
              aria-label={c === BRAND_ORANGE ? 'PulseDash orange' : `Color ${c}`} onClick={() => set('accent', c === BRAND_ORANGE ? '' : c)} />
          ))}
          <label htmlFor={ids.color} className="sr-only">Pick a team color</label>
          <input id={ids.color} type="color" value={accent} onChange={e => set('accent', e.target.value)} />
        </div>
        <HexField value={accent} onCommit={hex => set('accent', hex === BRAND_ORANGE ? '' : hex)} />
        <Toggle label="Color the whole display with team colors" checked={prefs.teamTheme} onChange={v => set('teamTheme', v)}
          hint="Header, buttons, links and a light tint on the background. Text stays readable whatever the colors. High contrast keeps its own black, white and yellow." />
        <details className="section">
          <summary>Second team color (optional)</summary>
          <div className="section-body">
            <p className="hint">Used for buttons and links. Leave it off to use your team color for everything.</p>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <label htmlFor={ids.color2} className="sr-only">Pick a second team color</label>
              <input id={ids.color2} type="color" value={prefs.accent2 || accent} onChange={e => set('accent2', e.target.value)} />
              <HexField label="Second color hex code" value={prefs.accent2} onCommit={hex => set('accent2', hex)} />
              {prefs.accent2 ? <button type="button" className="btn ghost small" onClick={() => set('accent2', '')}>Remove second color</button> : null}
            </div>
          </div>
        </details>
      </fieldset>
      <div className="field">
        <label htmlFor={ids.watch}>Teams to highlight</label>
        <input id={ids.watch} type="text" inputMode="numeric" value={watch} placeholder="e.g. 12345, 6789"
          onChange={e => setWatch(e.target.value)}
          onBlur={() => set('watch', watch.split(/[^0-9]+/).filter(Boolean).map(Number))} aria-describedby={`${ids.watch}-h`} />
        <p className="hint" id={`${ids.watch}-h`}>Alliance partners, friends or teams you’re scouting. They’re marked with ★ and a tint.</p>
      </div>
    </>
  )
}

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
          else if (/^https:\/\//.test(v)) { setError(''); set('streamUrl', v) }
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

/** Scales an uploaded image down to at most 480px and returns a data URL. */
async function shrinkImage(file: File): Promise<string> {
  if (file.size > 2_000_000) throw new Error('too big')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const webp = canvas.toDataURL('image/webp', 0.85)
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ── Timing ───────────────────────────────────────────────────────────────────

function NumberField({ label, value, min, max, step = 1, onChange, hint, suffix }: {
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

function TimingTab({ prefs, set, ftcEvents }: TabProps) {
  const [chimeMsg, setChimeMsg] = useState('')
  return (
    <>
      <h3>Timing &amp; data</h3>
      <fieldset>
        <legend>When to queue</legend>
        <p className="hint">“Queue now” shows when either rule is met. Set a rule to 0 to turn it off.</p>
        <div className="grid-2">
          <NumberField label="Queue before the match" suffix="minutes" value={prefs.queueMinutes} min={0} max={60} onChange={v => set('queueMinutes', v)}
            hint="Based on the estimated start time." />
          <NumberField label="…or when this many matches are ahead" suffix="matches" value={prefs.queueMatches} min={0} max={10} onChange={v => set('queueMatches', v)}
            hint="Many events call teams to queue a few matches early." />
        </div>
        <Toggle label="Adjust times when the event runs late" checked={prefs.adjustForDelay} onChange={v => set('adjustForDelay', v)}
          hint="Uses the actual start of recent matches to estimate when yours will start. Breaks in the schedule soak up the delay." />
        <Toggle label="Play a chime when it’s time to queue" checked={prefs.queueChime} onChange={v => set('queueChime', v)}
          hint="Browsers only allow sound after someone clicks the display once." />
        {prefs.queueChime ? (
          <div className="row" style={{ alignItems: 'center' }}>
            <button type="button" className="btn outline small" onClick={async () => setChimeMsg((await playChime()) ? 'Chime played.' : 'This browser blocked the sound. Click the display once, then try again.')}>Test the chime</button>
            <span className="hint" role="status">{chimeMsg}</span>
          </div>
        ) : null}
      </fieldset>
      <fieldset>
        <legend>Ratings</legend>
        <Radio legend="Team rating" name="rating" value={prefs.rating} onChange={v => set('rating', v)}
          options={[{ value: 'epa', label: 'EPA' }, { value: 'opr', label: 'OPR' }]}
          hint="EPA (expected points added) updates after every match, so it means something from a team’s first match, and it powers the match predictions. If EPA isn’t available for an event, OPR is used." />
        {prefs.rating === 'opr' ? (
          <Radio legend="OPR to show and predict with" name="opr" value={prefs.opr} onChange={v => set('opr', v)}
            options={[{ value: 'np', label: 'No-penalty OPR' }, { value: 'total', label: 'Total OPR' }]}
            hint="No-penalty OPR leaves out points from the other alliance’s fouls, so it predicts better." />
        ) : null}
      </fieldset>
      <NexusFields prefs={prefs} set={set} />
      <details className="section">
        <summary>Advanced: refresh rate and data proxy</summary>
        <div className="section-body">
          <NumberField label="Refresh every" suffix="seconds" value={prefs.refresh} min={15} max={300} step={5} onChange={v => set('refresh', v)}
            hint="FTCScout updates about once a minute. With the FTC Events API connected, new results show within seconds." />
          <ProxyField prefs={prefs} set={set} ftcEvents={ftcEvents} />
        </div>
      </details>
    </>
  )
}

// ── Data & screen ────────────────────────────────────────────────────────────

function ProxyField({ prefs, set, ftcEvents }: Pick<TabProps, 'prefs' | 'set' | 'ftcEvents'>) {
  const id = useId()
  const [proxy, setProxy] = useState(prefs.proxy)
  const [error, setError] = useState('')
  const effective = prefs.proxy || DEFAULT_PROXY
  return (
    <div className="field">
      <label htmlFor={id}>FTC Events API proxy</label>
      <input id={id} type="url" value={proxy} placeholder={DEFAULT_PROXY || 'https://your-proxy.workers.dev'} onChange={e => setProxy(e.target.value)}
        onBlur={() => {
          setError('')
          if (!proxy.trim()) set('proxy', '')
          else if (isSafeProxy(proxy.trim())) set('proxy', proxy.trim())
          else setError('Use an https:// address.')
        }} aria-describedby={`${id}-h`} />
      {error ? <p className="notice error" role="alert">{error}</p> : null}
      <p className="hint" id={`${id}-h`}>
        {effective
          ? `Status: ${ftcEvents.state === 'ok' ? 'connected' : ftcEvents.state === 'error' ? `not reachable (${ftcEvents.message ?? 'error'})` : ftcEvents.state === 'loading' ? 'connecting…' : 'off'}. `
          : 'Not set: the display uses FTCScout only. '}
        {DEFAULT_PROXY ? 'This site already has one, so leave this empty unless you run your own.' : 'The official API needs a key, so it’s reached through a small proxy you can host for free. See proxy/README.md in the PulseDash repository.'}
      </p>
    </div>
  )
}

// ── Share & backup ───────────────────────────────────────────────────────────

function ShareTab({ prefs, onChange, team }: SettingsProps) {
  const linkId = useId()
  const fileId = useId()
  const [copied, setCopied] = useState('')
  const [importError, setImportError] = useState('')
  const link = typeof window === 'undefined' ? '' : `${window.location.href.split('#')[0]}#prefs=${encodePrefs(prefs, team)}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied('Link copied.')
    } catch {
      ;(document.getElementById(linkId) as HTMLInputElement | null)?.select()
      setCopied('Press Ctrl+C (or ⌘C) to copy the selected link.')
    }
  }
  const download = () => {
    const { nexusKey: _key, ...shareable } = prefs // eslint-disable-line @typescript-eslint/no-unused-vars
    const blob = new Blob([JSON.stringify({ app: 'pulsedash', team, prefs: shareable }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `pulsedash-${team ?? 'event'}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const load = async (file: File | undefined) => {
    setImportError('')
    if (!file) return
    try {
      const json = JSON.parse(await file.text())
      onChange(sanitizePrefs({ ...(json.prefs ?? json), nexusKey: prefs.nexusKey }, team))
      setCopied('Settings imported.')
    } catch {
      setImportError('That file isn’t a PulseDash settings file.')
    }
  }
  return (
    <>
      <h3>Share &amp; backup</h3>
      <div className="field">
        <label htmlFor={linkId}>Share link</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id={linkId} type="text" readOnly value={link} onFocus={e => e.target.select()} />
          <button type="button" className="btn primary" onClick={copy}>Copy</button>
        </div>
        <p className="hint">Open this link on the pit TV, a teammate’s laptop or a tablet to get the same display and settings.</p>
      </div>
      <div className="row">
        <button type="button" className="btn outline" onClick={download}>Download settings file</button>
        <div className="field" style={{ flex: '1 1 14rem' }}>
          <label htmlFor={fileId}>Load a settings file</label>
          <input id={fileId} type="file" accept="application/json,.json" onChange={e => load(e.target.files?.[0])} />
        </div>
      </div>
      {importError ? <p className="notice error" role="alert">{importError}</p> : null}
      <p className="toast" role="status">{copied}</p>
      <div>
        <button type="button" className="btn ghost" onClick={() => {
          if (window.confirm('Reset every setting for this team to the defaults?')) onChange({ ...defaultPrefs(team), nexusKey: prefs.nexusKey })
        }}>
          Reset to defaults
        </button>
      </div>
    </>
  )
}


function NexusFields({ prefs, set }: { prefs: PitPrefs; set: TabProps['set'] }) {
  const ids = { key: useId(), event: useId() }
  const [key, setKey] = useState(prefs.nexusKey)
  const [event, setEvent] = useState(prefs.nexusEvent)
  return (
    <fieldset>
      <legend>FTC Nexus (live queuing)</legend>
      <p className="hint">
        At events that use <a href="https://ftc.nexus/" target="_blank" rel="noreferrer">FTC Nexus</a>, the display takes queue calls,
        time estimates, announcements and parts requests straight from the queue crew. Get a free API key at{' '}
        <a href="https://ftc.nexus/en/api" target="_blank" rel="noreferrer">ftc.nexus/en/api</a>.
      </p>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={ids.key}>Nexus API key</label>
          <input id={ids.key} type="password" autoComplete="off" spellCheck={false} value={key}
            onChange={e => setKey(e.target.value)} onBlur={() => set('nexusKey', key.trim())} aria-describedby={`${ids.key}-h`} />
          <p className="hint" id={`${ids.key}-h`}>Saved on this device only. Never included in share links or settings files you share.</p>
        </div>
        <div className="field">
          <label htmlFor={ids.event}>Nexus event key</label>
          <input id={ids.event} type="text" autoComplete="off" spellCheck={false} value={event} placeholder="Automatic"
            onChange={e => setEvent(e.target.value)} onBlur={() => set('nexusEvent', event.trim())} aria-describedby={`${ids.event}-h`} />
          <p className="hint" id={`${ids.event}-h`}>Leave empty to use season + event code (e.g. 2026usxxq1). Set it only if Nexus uses a different key.</p>
        </div>
      </div>
    </fieldset>
  )
}

function HexField({ value, onCommit, label = 'Hex code' }: { value: string; onCommit: (hex: string) => void; label?: string }) {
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

// ── Robot CAD ────────────────────────────────────────────────────────────────

function RobotFields({ prefs, set, team }: Pick<TabProps, 'prefs' | 'set' | 'team'>) {
  const ids = { file: useId(), url: useId(), caption: useId() }
  const [stored, setStored] = useState<StoredCad | null>(null)
  const [url, setUrl] = useState(prefs.cadUrl)
  const [caption, setCaption] = useState(prefs.cadCaption)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  useEffect(() => { loadCad(team).then(setStored) }, [team])
  const changed = () => window.dispatchEvent(new Event(CAD_CHANGED))

  const upload = async (file: File | undefined) => {
    setMsg(null)
    if (!file) return
    const format = cadFormatOf(file.name)
    if (!format) return setMsg({ kind: 'error', text: `Use one of: ${CAD_FORMATS.map(f => f.ext).join(', ')}.` })
    if (file.size > MAX_CAD_BYTES) {
      return setMsg({ kind: 'error', text: `That file is ${(file.size / 1e6).toFixed(0)} MB. Keep it under ${MAX_CAD_BYTES / 1024 / 1024} MB: hide fasteners and small parts, or export at a coarser resolution.` })
    }
    try {
      const cad = { name: file.name, format, data: file }
      await saveCad(team, cad)
      setStored(cad)
      changed()
      setMsg({ kind: 'ok', text: `${file.name} saved on this device.` })
    } catch {
      setMsg({ kind: 'error', text: 'This browser couldn’t store the file (private browsing or storage full).' })
    }
  }
  const remove = async () => {
    await deleteCad(team)
    setStored(null)
    changed()
    setMsg({ kind: 'ok', text: 'Uploaded model removed.' })
  }

  return (
    <>
      <p className="hint">Export from your CAD tool in one of these formats:</p>
      <ul className="hint" style={{ margin: 0, paddingLeft: '1.25rem' }}>
        {CAD_FORMATS.map(f => <li key={f.format}>{f.label}</li>)}
      </ul>
      <p className="hint">
        Onshape: right-click the assembly tab → Export → GLTF (binary .glb). Fusion: File → Export → OBJ or 3MF.
        SolidWorks and Inventor: save as STL or 3MF. Hiding screws, bearings and other small parts keeps the file small and the display smooth.
      </p>
      <fieldset>
        <legend>Upload a model</legend>
        <div className="field">
          <label htmlFor={ids.file}>Model file (up to {MAX_CAD_BYTES / 1024 / 1024} MB)</label>
          <input id={ids.file} type="file" accept={CAD_ACCEPT} onChange={e => upload(e.target.files?.[0])} />
        </div>
        {stored ? (
          <div className="row" style={{ alignItems: 'center' }}>
            <span>Current: <strong>{stored.name}</strong> ({(stored.data.size / 1e6).toFixed(1)} MB)</span>
            <button type="button" className="btn ghost small" onClick={remove}>Remove</button>
          </div>
        ) : null}
        <p className="hint">Uploaded models stay on this device and aren’t included in share links. For other screens, use a link below.</p>
      </fieldset>
      <div className="field">
        <label htmlFor={ids.url}>…or link to a model (https)</label>
        <input id={ids.url} type="url" value={url} placeholder="https://raw.githubusercontent.com/you/robot/main/robot.glb"
          onChange={e => setUrl(e.target.value)}
          onBlur={() => {
            setMsg(null)
            if (!url.trim()) set('cadUrl', '')
            else if (isSafeCadUrl(url.trim())) set('cadUrl', url.trim())
            else setMsg({ kind: 'error', text: 'Use an https link ending in .glb, .gltf, .stl, .obj or .3mf.' })
          }} aria-describedby={`${ids.url}-h`} />
        <p className="hint" id={`${ids.url}-h`}>
          Works on every screen and travels in share links. The file’s host must allow other sites to load it: GitHub raw links and GitHub Pages do.
          {stored ? ' An uploaded model is shown instead while there is one.' : ''}
        </p>
      </div>
      <div className="field">
        <label htmlFor={ids.caption}>Caption</label>
        <input id={ids.caption} type="text" maxLength={120} value={caption} placeholder="e.g. 2-stage lift, swerve drive, 18 lbs"
          onChange={e => setCaption(e.target.value)} onBlur={() => set('cadCaption', caption)} />
      </div>
      {msg ? <p className={msg.kind === 'error' ? 'notice error' : 'toast'} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p> : null}
    </>
  )
}

// ── Phone remote ─────────────────────────────────────────────────────────────

function RemoteTab({ prefs }: TabProps) {
  const [room, setRoom] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  useEffect(() => {
    const read = () => setRoom(loadRoom())
    read()
    setOrigin(window.location.origin)
    window.addEventListener(REMOTE_CHANGED, read)
    return () => window.removeEventListener(REMOTE_CHANGED, read)
  }, [])
  const base = relayBase(prefs.proxy)
  const link = room ? pairingUrl(origin, room, prefs.proxy) : ''

  return (
    <>
      <h3>Phone remote</h3>
      <p>
        Change pages, pause rotation, switch theme or text size, refresh, or put a short message on this screen
        (“Back in 5 minutes”) from a phone, without touching the display.
      </p>
      {!base ? (
        <p className="notice">
          The phone remote goes through the FTC Events proxy, and this site doesn’t have one set up yet.
          Add a proxy link under Timing &amp; data → Advanced to turn it on.
        </p>
      ) : !room ? (
        <button type="button" className="btn primary" onClick={() => saveRoom(newRoomCode())}>Turn on the phone remote</button>
      ) : (
        <>
          <div className="remote-pair">
            <QrCode text={link} size={180} label="QR code that opens the phone remote for this display" />
            <div>
              <p style={{ marginTop: 0 }}>Scan with a phone camera, or open this link:</p>
              <p className="qr-url"><a href={link} target="_blank" rel="noreferrer">{link}</a></p>
              <p>Pairing code: <strong className="num">{formatRoom(room)}</strong></p>
            </div>
          </div>
          <p className="hint">
            Anyone with the code can control this screen until you make a new one. The code stays on this device and
            isn’t part of share links. Commands go through the proxy’s relay and are forgotten after a minute.
          </p>
          <div className="row">
            <button type="button" className="btn outline" onClick={() => saveRoom(newRoomCode())}>New code (unpairs phones)</button>
            <button type="button" className="btn ghost" onClick={() => saveRoom(null)}>Turn off</button>
          </div>
        </>
      )}
    </>
  )
}

// ── Video & photos ───────────────────────────────────────────────────────────

function VideoFields({ prefs, set }: Pick<TabProps, 'prefs' | 'set'>) {
  const id = useId()
  const [videos, setVideos] = useState(prefs.videos)
  const parsed = parseVideoList(videos)
  return (
    <>
      <div className="field">
        <label htmlFor={id}>YouTube links</label>
        <textarea id={id} value={videos} placeholder={'https://www.youtube.com/watch?v=…\nhttps://www.youtube.com/playlist?list=…'}
          onChange={e => setVideos(e.target.value)} onBlur={() => set('videos', videos)} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>
          One per line, or a single playlist link. They loop, muted; turn the sound on from the widget or the phone remote.
          {parsed.playlist ? ' Playlist found.' : parsed.videos.length ? ` ${parsed.videos.length} video${parsed.videos.length > 1 ? 's' : ''} found.` : ''}
        </p>
        {parsed.rejected.length ? <p className="notice error" role="alert">Not a YouTube link: {parsed.rejected.slice(0, 3).join(', ')}</p> : null}
      </div>
      <Toggle label="Turn the video down when it’s time to queue" checked={prefs.videoDuck} onChange={v => set('videoDuck', v)}
        hint="Drops to a fifth of the volume until your match is over, so nobody misses the call." />
      <p className="hint">Music in the pit: keep it at a volume your neighbors are happy with, and check your event’s rules.</p>
    </>
  )
}

function PhotoFields({ prefs, set, team }: Pick<TabProps, 'prefs' | 'set' | 'team'>) {
  const id = useId()
  const [links, setLinks] = useState(prefs.slideLinks.map(l => (l.caption ? `${l.url} | ${l.caption}` : l.url)).join('\n'))
  const commitLinks = () => {
    const rows = links.split('\n').map(r => r.trim()).filter(Boolean).map(r => {
      const [url, ...cap] = r.split('|')
      return { url: url.trim(), caption: cap.join('|').trim() }
    })
    set('slideLinks', rows)
  }
  const badLinks = links.split('\n').map(r => r.split('|')[0].trim()).filter(u => u && !isSafeImageUrl(u))
  return (
    <>
      <MediaUploads team={team} kind="photo" />
      <div className="field">
        <label htmlFor={id}>…or image links (https), with an optional caption after a |</label>
        <textarea id={id} value={links} placeholder="https://example.com/team.jpg | Our team at States"
          onChange={e => setLinks(e.target.value)} onBlur={commitLinks} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>Linked photos also show on other screens through share links. Up to {MAX_SLIDE_LINKS}.</p>
        {badLinks.length ? <p className="notice error" role="alert">These need to start with https://: {badLinks.slice(0, 3).join(', ')}</p> : null}
      </div>
      <div className="grid-2">
        <NumberField label="Show each photo for" suffix="seconds" value={prefs.slideSeconds} min={3} max={120} onChange={v => set('slideSeconds', v)} />
        <Radio legend="Photo size" name="fit" value={prefs.slideFit} onChange={v => set('slideFit', v)}
          options={[{ value: 'cover', label: 'Fill the frame' }, { value: 'contain', label: 'Show whole photo' }]} />
      </div>
    </>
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

function ContentTab({ prefs, set, team, onChange }: TabProps) {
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

function MediaUploads({ team, kind }: { team: number | null; kind: MediaKind }) {
  const id = useId()
  const [items, setItems] = useState<(MediaItem & { url: string })[]>([])
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let urls: string[] = []
    let stopped = false
    const load = async () => {
      const list = await listMedia(team, kind)
      if (stopped) return
      urls.forEach(u => URL.revokeObjectURL(u))
      urls = list.map(i => URL.createObjectURL(i.data))
      setItems(list.map((i, n) => ({ ...i, url: urls[n] })))
    }
    void load()
    window.addEventListener(MEDIA_CHANGED, load)
    return () => {
      stopped = true
      window.removeEventListener(MEDIA_CHANGED, load)
      urls.forEach(u => URL.revokeObjectURL(u))
    }
  }, [team, kind])

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setMsg(null)
    let added = 0
    const failed: string[] = []
    for (const f of Array.from(files).slice(0, MAX_MEDIA - items.length)) {
      try {
        const data = await shrinkMedia(f, kind === 'photo' ? 1920 : 800, kind === 'sponsor')
        await saveMedia(team, { id: newMediaId(), kind, caption: kind === 'sponsor' ? f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80) : '', data, added: Date.now() + added })
        added++
      } catch {
        failed.push(f.name)
      }
    }
    setBusy(false)
    mediaChanged()
    setMsg(failed.length
      ? { kind: 'error', text: `${added} added. These couldn’t be used: ${failed.slice(0, 3).join(', ')}. Use JPEG, PNG or WebP images under 20 MB.` }
      : { kind: 'ok', text: `${added} added.` })
  }
  const update = async (item: MediaItem, caption: string) => {
    await saveMedia(team, { id: item.id, kind: item.kind, caption: caption.slice(0, 80), data: item.data, added: item.added })
    mediaChanged()
  }
  const remove = async (item: MediaItem) => {
    await deleteMedia(team, item.id)
    mediaChanged()
    setMsg({ kind: 'ok', text: `Removed${item.caption ? ` “${item.caption}”` : ''}.` })
  }

  return (
    <div className="media-uploads">
      <div className="field">
        <label htmlFor={id}>{kind === 'photo' ? 'Upload photos' : 'Upload logos'} (up to {MAX_MEDIA})</label>
        <input id={id} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={busy || items.length >= MAX_MEDIA}
          onChange={e => { void upload(e.target.files); e.target.value = '' }} aria-describedby={`${id}-h`} />
        <p className="hint" id={`${id}-h`}>
          {kind === 'photo' ? 'Scaled down and kept on this device only, like an uploaded CAD model.' : 'Logos keep transparent backgrounds and show on white tiles. The name under each logo is also what screen readers read.'}
        </p>
      </div>
      <p role="status" className={msg?.kind === 'error' ? 'notice error' : 'hint'}>{busy ? 'Adding…' : msg?.text ?? ''}</p>
      {items.length ? (
        <ul className="media-list">
          {items.map((it, n) => (
            <li key={it.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.url} alt="" />
              <div className="field">
                <label htmlFor={`${id}-c${n}`}>{kind === 'photo' ? `Caption for photo ${n + 1}` : `Name of sponsor ${n + 1}`}</label>
                <input id={`${id}-c${n}`} type="text" maxLength={80} defaultValue={it.caption} onBlur={e => { if (e.target.value !== it.caption) void update(it, e.target.value) }} />
              </div>
              <button type="button" className="btn ghost small" onClick={() => void remove(it)}>
                Remove<span className="sr-only"> {kind === 'photo' ? `photo ${n + 1}` : `logo ${n + 1}`}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
