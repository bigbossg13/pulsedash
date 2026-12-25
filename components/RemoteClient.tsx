'use client'
// The phone remote: a big-button page that sends commands to a pit display
// through the proxy's relay and shows what the display last reported.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { DEFAULT_PROXY } from '@/lib/ftcevents'
import { BATTERY_LABEL, BATTERY_STATUSES, type BatteryStatus } from '@/lib/batteries'
import { formatRoom, parseRoom, sendCommand, viewRoom, type RemoteCommand, type RemoteState } from '@/lib/remote'
import { formatDuration } from '@/lib/time'
import type { TextSize, Theme } from '@/lib/settings'
import { PulseLogo } from './icons'
import { LanguageContext, translate, useT, type Vars } from '@/lib/i18n'
import type { Language } from '@/lib/settings'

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
  // The phone's own language until a display reports the one it is set to.
  const [lang, setLang] = useState<Language>('en')
  useEffect(() => { if (/^es\b/i.test(navigator.language)) setLang('es') }, [])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const tr = (x: string, v?: Vars) => translate(lang, x, v)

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
    <LanguageContext.Provider value={lang}>
    <main className="remote" id="remote">
      <header className="remote-head">
        <PulseLogo size={28} />
        <h1>{tr('PulseDash remote')}</h1>
      </header>
      {pair === undefined ? <p>{tr('Loading…')}</p>
        : pair === null ? <PairForm onPair={room => setPair({ room, proxy: safeProxy(DEFAULT_PROXY) })} />
        : !pair.proxy ? (
          <p className="notice">{tr('This link doesn’t say which relay to use. Scan the code on the display again.')}</p>
        ) : <Controls room={pair.room} base={pair.proxy} onUnpair={unpair} onLanguage={setLang} />}
      <p className="hint"><Link href="/">{tr('Set up a display')}</Link></p>
    </main>
    </LanguageContext.Provider>
  )
}

function PairForm({ onPair }: { onPair: (room: string) => void }) {
  const tr = useT()
  const id = useId()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const room = parseRoom(code)
    if (!room) return setError(tr('That code should be 12 letters and numbers, like abcd-efgh-2345.'))
    if (!DEFAULT_PROXY) return setError(tr('This site has no relay set up. Scan the QR code on the display instead.'))
    onPair(room)
  }
  return (
    <form onSubmit={submit} className="remote-card">
      <h2>{tr('Pair with a display')}</h2>
      <p>{tr('On the display, open Settings → Phone remote and scan the QR code with your camera, or type its pairing code here.')}</p>
      <div className="field">
        <label htmlFor={id}>{tr('Pairing code')}</label>
        <input id={id} type="text" className="pair-code" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code}
          placeholder={tr('e.g. abcd-efgh')} aria-describedby={error ? `${id}-e ${id}-h` : `${id}-h`}
          onChange={e => setCode(e.target.value)} aria-invalid={error ? true : undefined} />
        <p className="hint" id={`${id}-h`}>{tr('Letters and numbers, shown under the QR code on the display.')}</p>
      </div>
      {error ? <p className="notice error" id={`${id}-e`} role="alert">{error}</p> : null}
      <button type="submit" className="btn primary big">{tr('Pair')}</button>
    </form>
  )
}

const BATTERY_QUICK: readonly BatteryStatus[] = BATTERY_STATUSES

function Controls({ room, base, onUnpair, onLanguage }: { room: string; base: string; onUnpair: () => void; onLanguage: (l: Language) => void }) {
  const tr = useT()
  const msgId = useId()
  const [view, setView] = useState<{ state: RemoteState | null; age: number | null; screens: number } | null>(null)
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
        setView({ state: r.state, age: r.stateAt ? r.now - r.stateAt : null, screens: r.screens ?? (r.state ? 1 : 0) })
        if (r.state?.language === 'en' || r.state?.language === 'es') onLanguage(r.state.language)
        setError('')
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : tr('Can’t reach the relay.'))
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, room])

  const send = async (cmd: RemoteCommand, done: string) => {
    setBusy(true)
    setStatus(tr('Sending…'))
    try {
      await sendCommand(base, room, cmd)
      setStatus(`${done} ${tr('The display picks it up in a few seconds.')}`)
      if (view?.state) {
        // Show the expected result straight away; the next status check confirms it.
        const s = { ...view.state }
        if (cmd.cmd === 'theme') s.theme = cmd.value
        if (cmd.cmd === 'text') s.textSize = cmd.value
        if (cmd.cmd === 'rotate') s.paused = !cmd.on
        if (cmd.cmd === 'message') s.message = cmd.text
        if (cmd.cmd === 'clear') s.message = ''
        if (cmd.cmd === 'page') s.page = cmd.n
        if (cmd.cmd === 'battery' && s.batteries) s.batteries = s.batteries.map((b, i) => (i === cmd.i ? { ...b, status: cmd.status } : b))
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
      setStatus(tr('Not sent: {why}', { why: e instanceof Error ? e.message : tr('the relay can’t be reached.') }))
    } finally {
      setBusy(false)
    }
  }

  const s = view?.state ?? null
  const online = view?.age != null && view.age < 45_000
  return (
    <>
      <section className="remote-card" aria-labelledby={`${msgId}-st`}>
        <h2 id={`${msgId}-st`} className="sr-only">{tr('Display status')}</h2>
        {s ? (
          <>
            <p className="remote-who"><strong>{s.name}</strong><span>{s.event}</span></p>
            <p className={`remote-online ${online ? 'ok' : 'off'}`}>
              {online ? `${tr('Connected · page {n} of {total}', { n: s.page, total: s.pages })}${s.held ? ` · ${tr('held for your match')}` : s.pages > 1 && s.paused ? ` · ${tr('paused')}` : ''}`
                : tr('The display last checked in {d} ago. Is it on?', { d: formatDuration(view!.age ?? 0) })}
            </p>
            {view && view.screens > 1 ? <p className="hint" style={{ margin: 0 }}>{tr('{n} linked screens get every command.', { n: view.screens })}</p> : null}
          </>
        ) : (
          <p className="remote-online off">{error || tr('Waiting for the display to check in. It can take up to 15 seconds.')}</p>
        )}
        <p className="hint">{tr('Pairing code')} {formatRoom(room)}</p>
      </section>

      <div className="sr-only" role="status" aria-live="polite">{status}</div>
      {status ? <p className="remote-status" aria-hidden>{status}</p> : null}

      <section className="remote-card" aria-label={tr('Pages')}>
        <h2>{tr('Pages')}</h2>
        <div className="remote-grid two">
          <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'prev' }, tr('Previous page sent.'))}>‹ {tr('Previous')}</button>
          <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'next' }, tr('Next page sent.'))}>{tr('Next')} ›</button>
        </div>
        {s && s.pages > 1 ? (
          <div className="remote-grid" role="group" aria-label={tr('Go to page')}>
            {Array.from({ length: s.pages }, (_, i) => (
              <button key={i} type="button" className="btn ghost big" aria-pressed={s.page === i + 1} disabled={busy}
                onClick={() => send({ cmd: 'page', n: i + 1 }, tr('Page {n} sent.', { n: i + 1 }))}>{tr('Page {n}', { n: i + 1 })}</button>
            ))}
          </div>
        ) : null}
        <button type="button" className="btn outline big" disabled={busy}
          onClick={() => send({ cmd: 'rotate', on: !!s?.paused }, s?.paused ? tr('Resume rotating sent.') : tr('Pause rotating sent.'))}>
          {s?.paused ? tr('Resume rotating') : tr('Pause rotating')}
        </button>
      </section>

      {s?.video ? (
        <section className="remote-card" aria-label={tr('Video')}>
          <h2>{tr('Video')}</h2>
          {s.video.title ? <p className="hint" style={{ margin: 0 }}>{tr('Now: {what}', { what: s.video.title })}</p> : null}
          <div className="remote-grid two">
            <button type="button" className="btn outline big" disabled={busy}
              onClick={() => send({ cmd: 'video', action: s.video!.playing ? 'pause' : 'play' }, s.video!.playing ? tr('Pause sent.') : tr('Play sent.'))}>
              {s.video.playing ? tr('Pause') : tr('Play')}
            </button>
            <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'video', action: 'next' }, tr('Next video sent.'))}>{tr('Next video')}</button>
          </div>
          <button type="button" className="btn ghost big" disabled={busy}
            onClick={() => send({ cmd: 'video', action: s.video!.muted ? 'unmute' : 'mute' }, s.video!.muted ? tr('Sound on sent.') : tr('Sound off sent.'))}>
            {s.video.muted ? tr('Turn sound on') : tr('Turn sound off')}
          </button>
          <div className="remote-grid two" role="group" aria-label={tr('Volume, now {n}%', { n: s.video.volume })}>
            <button type="button" className="btn ghost big" disabled={busy || s.video.volume <= 0}
              onClick={() => send({ cmd: 'video', action: 'volume', value: Math.max(0, s.video!.volume - 10) }, tr('Quieter sent.'))}>{tr('Quieter')}</button>
            <button type="button" className="btn ghost big" disabled={busy || s.video.volume >= 100}
              onClick={() => send({ cmd: 'video', action: 'volume', value: Math.min(100, s.video!.volume + 10) }, tr('Louder sent.'))}>{tr('Louder')}</button>
          </div>
          <p className="hint" style={{ margin: 0 }}>{tr('Volume {n}%. If the sound won’t come on, click the display once: browsers block sound until someone does.', { n: s.video.volume })}</p>
        </section>
      ) : null}

      {s?.batteries?.length ? (
        <section className="remote-card" aria-labelledby={`${msgId}-b`}>
          <h2 id={`${msgId}-b`}>{tr('Batteries')}</h2>
          <ul className="remote-batteries">
            {s.batteries.map((b, i) => (
              <li key={b.name}>
                <span className="b-name">{b.name}</span>
                <div className="remote-grid" role="group" aria-label={tr('Battery {name}', { name: b.name })}>
                  {BATTERY_QUICK.map(st => (
                    <button key={st} type="button" className="btn ghost" aria-pressed={b.status === st} disabled={busy}
                      onClick={() => send({ cmd: 'battery', i, status: st }, tr('Battery {name}: {status} sent.', { name: b.name, status: tr(BATTERY_LABEL[st]).toLowerCase() }))}>
                      {tr(BATTERY_LABEL[st])}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="remote-card" aria-labelledby={msgId}>
        <h2 id={msgId}>{tr('Message on screen')}</h2>
        <form onSubmit={e => { e.preventDefault(); if (message.trim()) void send({ cmd: 'message', text: message.trim() }, tr('Message sent.')) }}>
          <div className="field">
            <label htmlFor={`${msgId}-t`}>{tr('Message (up to 140 characters)')}</label>
            <input id={`${msgId}-t`} type="text" maxLength={140} value={message} placeholder={tr('Back in 5 minutes – at the practice field')} onChange={e => setMessage(e.target.value)} />
          </div>
          <div className="remote-grid two">
            <button type="submit" className="btn primary big" disabled={busy || !message.trim()}>{tr('Show message')}</button>
            <button type="button" className="btn ghost big" disabled={busy || !s?.message} onClick={() => send({ cmd: 'clear' }, tr('Clear sent.'))}>{tr('Clear message')}</button>
          </div>
        </form>
        {s?.message ? <p className="hint">{tr('Showing now: “{text}”', { text: s.message })}</p> : null}
      </section>

      <section className="remote-card" aria-label={tr('Look')}>
        <h2>{tr('Theme')}</h2>
        <div className="remote-grid" role="group" aria-label={tr('Theme')}>
          {THEMES.map(t => (
            <button key={t.value} type="button" className="btn ghost big" aria-pressed={s?.theme === t.value} disabled={busy}
              onClick={() => send({ cmd: 'theme', value: t.value }, tr('{name} theme sent.', { name: tr(t.label) }))}>{tr(t.label)}</button>
          ))}
        </div>
        <h2>{tr('Text size')}</h2>
        <div className="remote-grid" role="group" aria-label={tr('Text size')}>
          {SIZES.map(t => (
            <button key={t.value} type="button" className="btn ghost big" aria-pressed={s?.textSize === t.value} disabled={busy}
              onClick={() => send({ cmd: 'text', value: t.value }, tr('{name} text sent.', { name: tr(t.label) }))}>{tr(t.label)}</button>
          ))}
        </div>
      </section>

      <section className="remote-card" aria-label={tr('More')}>
        <button type="button" className="btn outline big" disabled={busy} onClick={() => send({ cmd: 'refresh' }, tr('Refresh sent.'))}>{tr('Refresh the data now')}</button>
        <button type="button" className="btn ghost" onClick={onUnpair}>{tr('Unpair this phone')}</button>
      </section>
    </>
  )
}
