'use client'
// Phone remote tab: pairing QR code and code management.
import { useEffect, useState } from 'react'
import { REMOTE_CHANGED, formatRoom, loadRoom, newRoomCode, pairingUrl, relayBase, saveRoom } from '@/lib/remote'
import { QrCode } from '../widgets'
import type { TabProps } from './types'

export function RemoteTab({ prefs }: TabProps) {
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
        <button type="button" className="btn primary" onClick={() => saveRoom(newRoomCode())}>Turn on the phone remote</button>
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
        </>
      )}
    </>
  )
}
