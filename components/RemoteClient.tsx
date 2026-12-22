'use client'
// The phone remote: a big-button page that sends commands to a pit display
// through the proxy's relay and shows what the display last reported.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { DEFAULT_PROXY } from '@/lib/ftcevents'
import { formatRoom, parseRoom, sendCommand, viewRoom, type RemoteCommand, type RemoteState } from '@/lib/remote'
import { formatDuration } from '@/lib/time'
import type { TextSize, Theme } from '@/lib/settings'
import { PulseLogo } from './icons'

const PHONE_KEY = 'pulsedash:remote-phone'
const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'contrast', label: 'High contrast' },
]
const SIZES: { value: TextSize; label: string }[] = [
  { value: 'm', label: 'Normal' }, { value: 'l', label: 'Large' }, { value: 'xl', label: 'Larger' }, { value: 'xxl', label: 'Largest' },
]

const safeProxy = (v: string | null | undefined) => {
  const p = (v ?? '').trim().replace(/\/+$/, '')
  return /^https:\/\/[^\s]+$/.test(p) || /^http:\/\/localhost(:\d+)?$/.test(p) ? p : ''
}

export default function RemoteClient() {
  const params = useSearchParams()
  const [pair, setPair] = useState<{ room: string; proxy: string } | null | undefined>(undefined)

  // A scanned link wins; otherwise the last display this phone paired with.
  useEffect(() => {
    const room = parseRoom(params.get('room'))
    if (room) {
      const p = { room, proxy: safeProxy(params.get('proxy')) || safeProxy(DEFAULT_PROXY) }
      try { localStorage.setItem(PHONE_KEY, JSON.stringify(p)) } catch { /* ignore */ }
      setPair(p)
      return
    }
    try {
      const saved = JSON.parse(localStorage.getItem(PHONE_KEY) ?? 'null')
      if (saved && parseRoom(saved.room)) return setPair({ room: parseRoom(saved.room)!, proxy: safeProxy(saved.proxy) || safeProxy(DEFAULT_PROXY) })
    } catch { /* ignore */ }
    setPair(null)
  }, [params])

  const unpair = () => {
    try { localStorage.removeItem(PHONE_KEY) } catch { /* ignore */ }
    setPair(null)
  }

  return (
    <main className="remote" id="remote">
      <header className="remote-head">
        <PulseLogo size={28} />
        <h1>PulseDash remote</h1>
      </header>
      {pair === undefined ? <p>Loading…</p>
        : pair === null ? <PairForm onPair={room => setPair({ room, proxy: safeProxy(DEFAULT_PROXY) })} />
        : !pair.proxy ? (
          <p className="notice">This link doesn’t say which relay to use. Scan the code on the display again.</p>
        ) : <Controls room={pair.room} base={pair.proxy} onUnpair={unpair} />}
      <p className="hint"><Link href="/">Set up a display</Link></p>
    </main>
  )
}

function PairForm({ onPair }: { onPair: (room: string) => void }) {
  const id = useId()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const room = parseRoom(code)
    if (!room) return setError('That code should be 12 letters and numbers, like abcd-efgh-2345.')
    if (!DEFAULT_PROXY) return setError('This site has no relay set up. Scan the QR code on the display instead.')
    onPair(room)
  }
  return (
    <form onSubmit={submit} className="remote-card">
      <h2>Pair with a display</h2>
      <p>On the display, open Settings → Phone remote and scan the QR code with your camera, or type its pairing code here.</p>
      <div className="field">
        <label htmlFor={id}>Pairing code</label>
        <input id={id} type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code}
          onChange={e => setCode(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} />
      </div>
      {error ? <p className="notice error" id={`${id}-e`} role="alert">{error}</p> : null}
      <button type="submit" className="btn primary big">Pair</button>
    </form>
  )
}

function Controls({ room, base, onUnpair }: { room: string; base: string; onUnpair: () => void }) {
  const msgId = useId()
  const [view, setView] = useState<{ state: RemoteState | null; age: number | null } | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      try {
        const r = await viewRoom(base, room)
        if (stopped) return
        setView({ state: r.state, age: r.stateAt ? r.now - r.stateAt : null })
        setError('')
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : 'Can’t reach the relay.')
      }
      if (!stopped && document.visibilityState === 'visible') timer = setTimeout(tick, 3000)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') { clearTimeout(timer); void tick() } }
    void tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [base, room])

  const send = async (cmd: RemoteCommand, done: string) => {
    setBusy(true)
    setStatus('Sending…')
    try {
      await sendCommand(base, room, cmd)
      setStatus(`${done} The display picks it up in a few seconds.`)
      if (view?.state) {
        // Show the expected result straight away; the next status check confirms it.
        const s = { ...view.state }
        if (cmd.cmd === 'theme') s.theme = cmd.value
        if (cmd.cmd === 'text') s.textSize = cmd.value
        if (cmd.cmd === 'rotate') s.paused = !cmd.on
        if (cmd.cmd === 'message') s.message = cmd.text
        if (cmd.cmd === 'clear') s.message = ''
        if (cmd.cmd === 'page') s.page = cmd.n
        if (cmd.cmd === 'video' && s.video) {
          const v = { ...s.video }
          if (cmd.action === 'play') v.playing = true
          if (cmd.action === 'pause') v.playing = false
          if (cmd.action === 'mute') v.muted = true
          if (cmd.action === 'unmute') v.muted = false
          if (cmd.action === 'volume' && cmd.value != null) v.volume = cmd.value
          s.video = v
        }
        setView({ ...view, state: s })
      }
    } catch (e) {
      setStatus(`Not sent: ${e instanceof Error ? e.message : 'the relay can’t be reached.'}`)
    } finally {
      setBusy(false)
    }
  }

  const s = view?.state ?? null
  const online = view?.age != null && view.age < 45_000
  return (
    <>
      <section className="remote-card" aria-labelledby={`${msgId}-st`}>
        <h2 id={`${msgId}-st`} className="sr-only">Display status</h2>
        {s ? (
          <>
            <p className="remote-who"><strong>{s.name}</strong><span>{s.event}</span></p>
            <p className={`remote-online ${online ? 'ok' : 'off'}`}>
              {online ? `Connected · page ${s.page} of ${s.pages}${s.held ? ' · held for your match' : s.pages > 1 && s.paused ? ' · paused' : ''}`
                : `The display last checked in ${formatDuration(view!.age ?? 0)} ago. Is it on?`}
            </p>
          </>
        ) : (
          <p className="remote-online off">{error || 'Waiting for the display to check in. It can take up to 15 seconds.'}</p>
        )}
        <p className="hint">Pairing code {formatRoom(room)}</p>
      </section>

      <div className="sr-only" role="status" aria-live="polite">{status}</div>
      {status ? <p className="remote-status" aria-hidden>{status}</p> : null}

      <section className="remote-card" aria-label="Pages">
        <h2>Pages</h2>
        <div className="remote-grid two">
          <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'prev' }, 'Previous page sent.')}>‹ Previous</button>
          <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'next' }, 'Next page sent.')}>Next ›</button>
        </div>
        {s && s.pages > 1 ? (
          <div className="remote-grid" role="group" aria-label="Go to page">
            {Array.from({ length: s.pages }, (_, i) => (
              <button key={i} type="button" className="btn ghost big" aria-pressed={s.page === i + 1} disabled={busy}
                onClick={() => send({ cmd: 'page', n: i + 1 }, `Page ${i + 1} sent.`)}>Page {i + 1}</button>
            ))}
          </div>
        ) : null}
        <button type="button" className="btn outline big" disabled={busy}
          onClick={() => send({ cmd: 'rotate', on: !!s?.paused }, s?.paused ? 'Resume rotating sent.' : 'Pause rotating sent.')}>
          {s?.paused ? 'Resume rotating' : 'Pause rotating'}
        </button>
      </section>

      {s?.video ? (
        <section className="remote-card" aria-label="Video">
          <h2>Video</h2>
          {s.video.title ? <p className="hint" style={{ margin: 0 }}>Now: {s.video.title}</p> : null}
          <div className="remote-grid two">
            <button type="button" className="btn outline big" disabled={busy}
              onClick={() => send({ cmd: 'video', action: s.video!.playing ? 'pause' : 'play' }, s.video!.playing ? 'Pause sent.' : 'Play sent.')}>
              {s.video.playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'video', action: 'next' }, 'Next video sent.')}>Next video</button>
          </div>
          <button type="button" className="btn ghost big" disabled={busy}
            onClick={() => send({ cmd: 'video', action: s.video!.muted ? 'unmute' : 'mute' }, s.video!.muted ? 'Sound on sent.' : 'Sound off sent.')}>
            {s.video.muted ? 'Turn sound on' : 'Turn sound off'}
          </button>
          <div className="remote-grid two" role="group" aria-label={`Volume, now ${s.video.volume}%`}>
            <button type="button" className="btn ghost big" disabled={busy || s.video.volume <= 0}
              onClick={() => send({ cmd: 'video', action: 'volume', value: Math.max(0, s.video!.volume - 10) }, 'Quieter sent.')}>Quieter</button>
            <button type="button" className="btn ghost big" disabled={busy || s.video.volume >= 100}
              onClick={() => send({ cmd: 'video', action: 'volume', value: Math.min(100, s.video!.volume + 10) }, 'Louder sent.')}>Louder</button>
          </div>
          <p className="hint" style={{ margin: 0 }}>Volume {s.video.volume}%. If the sound won’t come on, click the display once: browsers block sound until someone does.</p>
        </section>
      ) : null}

      <section className="remote-card" aria-labelledby={msgId}>
        <h2 id={msgId}>Message on screen</h2>
        <form onSubmit={e => { e.preventDefault(); if (message.trim()) void send({ cmd: 'message', text: message.trim() }, 'Message sent.') }}>
          <div className="field">
            <label htmlFor={`${msgId}-t`}>Message (up to 140 characters)</label>
            <input id={`${msgId}-t`} type="text" maxLength={140} value={message} placeholder="Back in 5 minutes – at the practice field" onChange={e => setMessage(e.target.value)} />
          </div>
          <div className="remote-grid two">
            <button type="submit" className="btn primary big" disabled={busy || !message.trim()}>Show message</button>
            <button type="button" className="btn ghost big" disabled={busy || !s?.message} onClick={() => send({ cmd: 'clear' }, 'Clear sent.')}>Clear message</button>
          </div>
        </form>
        {s?.message ? <p className="hint">Showing now: “{s.message}”</p> : null}
      </section>

      <section className="remote-card" aria-label="Look">
        <h2>Theme</h2>
        <div className="remote-grid" role="group" aria-label="Theme">
          {THEMES.map(t => (
            <button key={t.value} type="button" className="btn ghost big" aria-pressed={s?.theme === t.value} disabled={busy}
              onClick={() => send({ cmd: 'theme', value: t.value }, `${t.label} theme sent.`)}>{t.label}</button>
          ))}
        </div>
        <h2>Text size</h2>
        <div className="remote-grid" role="group" aria-label="Text size">
          {SIZES.map(t => (
            <button key={t.value} type="button" className="btn ghost big" aria-pressed={s?.textSize === t.value} disabled={busy}
              onClick={() => send({ cmd: 'text', value: t.value }, `${t.label} text sent.`)}>{t.label}</button>
          ))}
        </div>
      </section>

      <section className="remote-card" aria-label="More">
        <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'refresh' }, 'Refresh sent.')}>Refresh the data now</button>
        <button type="button" className="btn ghost" onClick={onUnpair}>Unpair this phone</button>
      </section>
    </>
  )
}
