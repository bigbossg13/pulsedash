'use client'
// Settings for one team's display. Every change applies immediately (so the
// display behind the dialog previews it) and is saved on this device.
// This file is the dialog and its tabs; each tab lives in its own file.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { sanitizePrefs, type PitPrefs } from '@/lib/settings'
import type { SettingsProps } from './types'
import { CloseIcon } from '../icons'
import { LayoutTab } from './LayoutTab'
import { LookTab } from './LookTab'
import { TeamTab } from './TeamTab'
import { ContentTab } from './ContentTab'
import { TimingTab } from './TimingTab'
import { RemoteTab } from './RemoteTab'
import { ShareTab } from './ShareTab'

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
          <div className="settings-nav-head">
            <h2 id={`${baseId}-title`}>Settings</h2>
            <button type="button" className="btn ghost settings-close" aria-label="Close settings" onClick={onClose}><CloseIcon /></button>
          </div>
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
    </dialog>
  )
}
