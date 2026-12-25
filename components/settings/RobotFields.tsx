'use client'
// Robot model settings for the Widget content tab: upload a CAD file (kept
// on this device) or link to one.
import { useEffect, useId, useState } from 'react'
import { CAD_ACCEPT, CAD_CHANGED, CAD_FORMATS, MAX_CAD_BYTES, cadFormatOf, deleteCad, isSafeCadUrl, loadCad, saveCad, type StoredCad } from '@/lib/cad'
import type { TabProps } from './types'

export function RobotFields({ prefs, set, team }: Pick<TabProps, 'prefs' | 'set' | 'team'>) {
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
