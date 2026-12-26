'use client'
// Readability tab: the one-step easiest-to-read setting, theme, text size,
// font, motion, header and footer, and screen options.
import { useState } from 'react'
import { sanitizePrefs } from '@/lib/settings'
import type { TabProps } from './types'
import { Radio, Toggle } from './fields'

export function LookTab({ prefs, set, onChange, team }: TabProps) {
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
      <Radio legend="Language" name="language" value={prefs.language} onChange={v => set('language', v)}
        options={[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]}
        hint="For the display and the phone remote. Settings stay in English for now. Team names and event names stay as the event wrote them." />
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
        <Radio legend="Screen on its side" name="rotate" value={prefs.rotate} onChange={v => set('rotate', v)}
          options={[
            { value: 'none', label: 'Not rotated' },
            { value: 'cw', label: 'Rotate clockwise' },
            { value: 'ccw', label: 'Rotate counter-clockwise' },
          ]}
          hint="A screen that is taller than it is wide gets a vertical layout by itself. If you turned the TV on its side but the device feeding it (a streaming stick, some laptops) can’t rotate its picture, pick the way you turned it and the dashboard turns itself. Settings open the normal way up." />
      </fieldset>
    </>
  )
}
