'use client'
// Timing & data tab: queue rules and chime, ratings, FTC Nexus, and the
// advanced refresh rate and data proxy.
import { useId, useState } from 'react'
import { isSafeProxy, type PitPrefs } from '@/lib/settings'
import { DEFAULT_PROXY } from '@/lib/ftcevents'
import { playChime } from '@/lib/chime'
import type { TabProps } from './types'
import { NumberField, Radio, Toggle } from './fields'

export function TimingTab({ prefs, set, ftcEvents }: TabProps) {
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
