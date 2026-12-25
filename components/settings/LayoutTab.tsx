'use client'
// Layout tab: pages, presets, columns and widget sizes.
import { useEffect, useId, useState } from 'react'
import { LAYOUT_PRESETS, WIDGET_IDS, MAX_PAGES, pagesOf, sanitizeColumns, sanitizePrefs, type PitPrefs, type WidgetId, COLUMN_WIDTHS, MAX_COLUMNS, widthsOf, type ColumnWidth, type WidgetOpts, type WidgetSize, type WidgetText } from '@/lib/settings'
import { WIDGETS } from '../widgets'
import { ArrowIcon, TrashIcon } from '../icons'
import type { TabProps } from './types'
import { NumberField, Toggle } from './fields'

const WIDTH_LABEL: Record<ColumnWidth, string> = { 1: 'Normal', 1.5: 'Wide', 2: 'Extra wide' }

export function LayoutTab({ prefs, onChange, team }: TabProps) {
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
