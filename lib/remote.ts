// Phone remote, display side and phone side. The display and the phone talk
// through the FTC Events proxy's relay (proxy/remote.mjs) using a random room
// code that only this device and the phones that scanned its code know.
import { DEFAULT_PROXY } from './ftcevents'
import type { TextSize, Theme } from './settings'
import type { BatteryStatus } from './batteries'

export const ROOM = /^[a-z0-9]{12}$/
const KEY = 'pulsedash:remote'
export const REMOTE_CHANGED = 'pulsedash:remote-changed'
export const MESSAGE_KEY = 'pulsedash:remote-message'

export type VideoAction = 'play' | 'pause' | 'next' | 'prev' | 'mute' | 'unmute' | 'volume'
export interface VideoState {
  playing: boolean
  muted: boolean
  /** 0–100 */
  volume: number
  title: string
}
/** Display-internal events between the remote and the Video widget. */
export const VIDEO_COMMAND = 'pulsedash:video-command'
export const VIDEO_STATE = 'pulsedash:video-state'

export type RemoteCommand =
  | { cmd: 'video'; action: VideoAction; value?: number }
  | { cmd: 'next' | 'prev' | 'refresh' | 'clear' }
  | { cmd: 'page'; n: number }
  | { cmd: 'rotate'; on: boolean }
  | { cmd: 'theme'; value: Theme }
  | { cmd: 'text'; value: TextSize }
  | { cmd: 'message'; text: string }
  | { cmd: 'battery'; i: number; status: BatteryStatus }
  /** Another linked screen's layout and settings, as a share-link string. */
  | { cmd: 'layout'; prefs: string; from: string }

/** What the display reports to the phone. */
export interface RemoteState {
  name: string
  event: string
  page: number
  pages: number
  paused: boolean
  held: boolean
  theme: Theme
  textSize: TextSize
  message: string
  /** The Video widget, when one is on the display. */
  video?: VideoState | null
  /** The battery tracker, when the team has named batteries. */
  batteries?: { name: string; status: BatteryStatus }[]
  language?: 'en' | 'es'
}

const SCREEN_KEY = 'pulsedash:screen'

/** A random id for this display, so linked screens can tell each other apart. */
export function screenId(): string {
  try {
    const v = localStorage.getItem(SCREEN_KEY)
    if (v && /^[a-z0-9]{6,16}$/.test(v)) return v
    const id = newRoomCode().slice(0, 10)
    localStorage.setItem(SCREEN_KEY, id)
    return id
  } catch {
    return 'display'
  }
}

export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
}

/** This device's room code, or null when the remote is off. */
export function loadRoom(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return v && typeof v.room === 'string' && ROOM.test(v.room) ? v.room : null
  } catch {
    return null
  }
}

export function saveRoom(room: string | null) {
  try {
    if (room) localStorage.setItem(KEY, JSON.stringify({ room }))
    else localStorage.removeItem(KEY)
  } catch { /* storage blocked: the remote just won't survive a reload */ }
  window.dispatchEvent(new Event(REMOTE_CHANGED))
}

export function relayBase(proxy: string): string | null {
  const p = (proxy || DEFAULT_PROXY).trim().replace(/\/+$/, '')
  return /^https?:\/\//.test(p) ? p : null
}

/** The link a phone opens to control this display. Carries the proxy only when it isn't the site's own. */
export function pairingUrl(origin: string, room: string, proxy: string): string {
  const base = `${origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/remote/?room=${room}`
  const p = proxy.trim().replace(/\/+$/, '')
  return p && p !== DEFAULT_PROXY.replace(/\/+$/, '') ? `${base}&proxy=${encodeURIComponent(p)}` : base
}

/** Splits a typed or pasted code like "abcd-efgh-ijkl" into the room code. */
export function parseRoom(v: string | null | undefined): string | null {
  const c = (v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return ROOM.test(c) ? c : null
}

export const formatRoom = (room: string) => room.match(/.{1,4}/g)!.join('-')

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: 'no-store', headers: init?.body ? { 'content-type': 'application/json' } : undefined })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `The relay answered ${res.status}`)
  return body as T
}

export function syncDisplay(base: string, room: string, after: number | null, state: RemoteState, screen: string) {
  return call<{ seq: number; cmds: (RemoteCommand & { seq: number })[]; phoneAt: number; screens?: number; now: number }>(
    `${base}/remote/${room}/sync`, { method: 'POST', body: JSON.stringify({ after, state, screen }) },
  )
}

export function sendCommand(base: string, room: string, cmd: RemoteCommand) {
  return call<{ seq: number }>(`${base}/remote/${room}/cmd`, { method: 'POST', body: JSON.stringify(cmd) })
}

export function viewRoom(base: string, room: string) {
  return call<{ state: RemoteState | null; stateAt: number | null; screens?: number; now: number }>(`${base}/remote/${room}`)
}
