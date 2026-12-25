'use client'
// Share & backup tab: a share link for other screens, and settings files.
import { useId, useState } from 'react'
import { defaultPrefs, encodePrefs, sanitizePrefs } from '@/lib/settings'
import type { SettingsProps } from './types'

export function ShareTab({ prefs, onChange, team }: SettingsProps) {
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
