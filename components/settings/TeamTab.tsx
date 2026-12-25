'use client'
// Team tab: team number and event, name, logo, colors and teams to highlight.
import Link from 'next/link'
import { useId, useState } from 'react'
import { BRAND_ORANGE, MAX_LOGO_BYTES, isSafeLogo } from '@/lib/settings'
import { scaleToDataUrl } from '@/lib/image'
import type { TabProps } from './types'
import { HexField, Toggle } from './fields'

const TEAM_COLORS = ['#ff9b25', '#c62828', '#1d5fd1', '#2e7d32', '#6a1b9a', '#00838f', '#f9a825', '#37474f', '#d81b60', '#000000']

export function TeamTab({ prefs, set, team, onSwitchTeam, changeEventHref, demo }: TabProps) {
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
      const url = await scaleToDataUrl(file, { max: 480, maxBytes: 2_000_000 })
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
          <label className="swatch custom" data-on={!TEAM_COLORS.includes(accent)} style={TEAM_COLORS.includes(accent) ? undefined : { background: accent }}
            title="Any other color">
            <span className="sr-only">Pick any other team color</span>
            <input id={ids.color} type="color" value={accent} onChange={e => set('accent', e.target.value)} />
          </label>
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
