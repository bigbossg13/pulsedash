'use client'
// Phone remote tab: pairing QR code and code management.
import { useEffect, useId, useState } from 'react'
import { REMOTE_CHANGED, formatRoom, loadRoom, newRoomCode, pairingUrl, parseRoom, relayBase, saveRoom } from '@/lib/remote'
import { QrCode } from '../widgets'
import type { TabProps } from './types'

export function RemoteTab({ prefs, linkedScreens, onSendLayout }: TabProps) {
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
        <>
          <button type="button" className="btn primary" onClick={() => saveRoom(newRoomCode())}>Turn on the phone remote</button>
          <JoinScreens />
        </>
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
          <LinkedScreens count={linkedScreens} onSend={onSendLayout} />
          <JoinScreens />
        </>
      )}
    </>
  )
}

/** Several screens on one code: a phone controls them all, and one can send its layout to the rest. */
function LinkedScreens({ count, onSend }: { count: number; onSend: () => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const send = async () => {
    setState('sending')
    try { await onSend(); setState('sent') } catch { setState('error') }
  }
  return (
    <section aria-labelledby="linked-h">
      <h4 id="linked-h">Linked screens</h4>
      <p aria-live="polite">
        {count > 1 ? `${count} screens use this code, this one included. Phone commands reach all of them.` : count === 1 ? 'Only this screen uses this code so far.' : 'Connecting to the relay…'}
      </p>
      <p className="hint">To link another TV, open its Settings → Phone remote and enter this screen’s pairing code under “Use another screen’s code”.</p>
      {count > 1 ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <button type="button" className="btn outline" onClick={send} disabled={state === 'sending'}>Send this layout to the other screens</button>
          <span role="status">
            {state === 'sending' ? 'Sending…' : state === 'sent' ? 'Sent. The other screens update within a few seconds.' : state === 'error' ? 'Couldn’t send. Check the connection and try again.' : ''}
          </span>
        </div>
      ) : null}
      {count > 1 ? <p className="hint">Sends the layout, widgets, colors and content. Each screen keeps its own Nexus key and uploaded files.</p> : null}
    </section>
  )
}

function JoinScreens() {
  const id = useId()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  return (
    <form className="field" style={{ marginTop: '1.25rem' }} onSubmit={e => {
      e.preventDefault()
      const room = parseRoom(value)
      if (!room) return setError('That isn’t a pairing code. It has 12 letters and numbers, like abcd-efgh-ijkl.')
      setError('')
      setValue('')
      saveRoom(room)
    }}>
      <label htmlFor={id}>Use another screen’s code</label>
      <div className="row">
        <input id={id} type="text" autoComplete="off" spellCheck={false} value={value} placeholder="abcd-efgh-ijkl" onChange={e => setValue(e.target.value)}
          aria-describedby={`${id}-h`} aria-invalid={error ? true : undefined} style={{ maxWidth: '14rem' }} />
        <button type="submit" className="btn outline">Link this screen</button>
      </div>
      {error ? <p className="notice error" role="alert">{error}</p> : null}
      <p className="hint" id={`${id}-h`}>Links this screen to that one, so one phone controls both.</p>
    </form>
  )
}
