// Phone remote relay. Pit displays and the phones that scanned a pairing code
// share a random room code. Phones post commands; every display in the room
// picks them up when it syncs (commands are numbered, so linked screens each
// see all of them) and reports what it's showing, so the phone can show it.
//
// Nothing here can reach data or the FTC APIs: rooms only hold a short list of
// display commands and the display's last status, in memory, and are dropped
// after a day without use. The Cloudflare Worker keeps each room in a Durable
// Object (worker.mjs); the Node server keeps them in a Map (createMemoryRooms).

export const ROOM = /^[a-z0-9]{12}$/
const MAX_CMDS = 30
const CMD_TTL = 60_000
const STATE_BYTES = 3072
const MAX_SCREENS = 8
/** A screen that hasn't synced for this long no longer counts as linked. */
const SCREEN_TTL = 120_000
const SCREEN = /^[a-z0-9]{6,16}$/
const LAYOUT = /^[A-Za-z0-9_-]{1,12000}$/
export const BATTERY_STATUSES = ['charged', 'charging', 'robot', 'resting', 'check']
export const MAX_BATTERIES = 12
const RATE = { windowMs: 60_000, cmd: 60, sync: 40, view: 60 }

const THEMES = ['auto', 'light', 'dark', 'contrast']
const SIZES = ['m', 'l', 'xl', 'xxl']
const VIDEO = ['play', 'pause', 'next', 'prev', 'mute', 'unmute', 'volume']

/** Checks a phone command. Returns the cleaned command, or null if it isn't one. */
export function cleanCommand(c) {
  if (!c || typeof c !== 'object') return null
  switch (c.cmd) {
    case 'next': case 'prev': case 'refresh': case 'clear':
      return { cmd: c.cmd }
    case 'page':
      return Number.isInteger(c.n) && c.n >= 1 && c.n <= 4 ? { cmd: 'page', n: c.n } : null
    case 'rotate':
      return typeof c.on === 'boolean' ? { cmd: 'rotate', on: c.on } : null
    case 'theme':
      return THEMES.includes(c.value) ? { cmd: 'theme', value: c.value } : null
    case 'text':
      return SIZES.includes(c.value) ? { cmd: 'text', value: c.value } : null
    case 'video':
      if (!VIDEO.includes(c.action)) return null
      if (c.action !== 'volume') return { cmd: 'video', action: c.action }
      return Number.isFinite(c.value) && c.value >= 0 && c.value <= 100 ? { cmd: 'video', action: 'volume', value: Math.round(c.value) } : null
    case 'battery':
      return Number.isInteger(c.i) && c.i >= 0 && c.i < MAX_BATTERIES && BATTERY_STATUSES.includes(c.status)
        ? { cmd: 'battery', i: c.i, status: c.status } : null
    case 'layout':
      // A display sending its layout and settings to the other linked screens (a share-link string).
      return typeof c.prefs === 'string' && LAYOUT.test(c.prefs) && typeof c.from === 'string' && SCREEN.test(c.from)
        ? { cmd: 'layout', prefs: c.prefs, from: c.from } : null
    case 'message': {
      if (typeof c.text !== 'string') return null
      // eslint-disable-next-line no-control-regex
      const text = c.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 140)
      return text ? { cmd: 'message', text } : { cmd: 'clear' }
    }
    default:
      return null
  }
}

/** One room's state. `apply` takes a checked message and returns { status, body }. */
export class Room {
  constructor() {
    this.seq = 0
    this.cmds = []
    /** screen id → { state, at } for each display in the room. */
    this.screens = new Map()
    this.phoneAt = 0
    this.usedAt = 0
    /** Recent request times by kind (sync counts per screen, so linked screens don't starve each other). */
    this.hits = new Map()
  }

  limited(kind, now, who = '') {
    const key = `${kind}:${who}`
    const h = (this.hits.get(key) ?? []).filter(t => now - t < RATE.windowMs)
    this.hits.set(key, h)
    if (this.hits.size > 3 + MAX_SCREENS * 2) for (const [k, v] of this.hits) if (!v.some(t => now - t < RATE.windowMs)) this.hits.delete(k)
    if (h.length >= RATE[kind]) return true
    h.push(now)
    return false
  }

  apply(msg, now) {
    this.usedAt = now
    const kind = msg.op === 'cmd' ? 'cmd' : msg.op === 'sync' ? 'sync' : 'view'
    const screen = typeof msg.screen === 'string' && SCREEN.test(msg.screen) ? msg.screen : 'display'
    if (this.limited(kind, now, kind === 'sync' ? screen : '')) return { status: 429, body: { error: 'Too many requests. Slow down a little.' } }

    if (msg.op === 'cmd') {
      const cmd = cleanCommand(msg.cmd)
      if (!cmd) return { status: 400, body: { error: 'Unknown command' } }
      this.phoneAt = now
      this.cmds.push({ ...cmd, seq: ++this.seq, at: now })
      if (this.cmds.length > MAX_CMDS) this.cmds.shift()
      return { status: 200, body: { seq: this.seq } }
    }

    if (msg.op === 'sync') {
      // The display: report what it shows, collect commands newer than `after`.
      if (msg.state && typeof msg.state === 'object' && JSON.stringify(msg.state).length <= STATE_BYTES) {
        this.screens.delete(screen)
        this.screens.set(screen, { state: msg.state, at: now })
        while (this.screens.size > MAX_SCREENS) this.screens.delete(this.screens.keys().next().value)
      }
      const after = Number.isInteger(msg.after) ? msg.after : null
      const cmds = after == null ? [] : this.cmds.filter(c => c.seq > after && now - c.at < CMD_TTL)
      return { status: 200, body: { seq: this.seq, cmds, phoneAt: this.phoneAt, screens: this.liveScreens(now).length, now } }
    }

    // The phone: what the most recently synced display reported, and how many screens are linked.
    this.phoneAt = now
    const live = this.liveScreens(now)
    const latest = live[live.length - 1]
    return { status: 200, body: { state: latest?.state ?? null, stateAt: latest?.at ?? null, screens: live.length, now } }
  }

  liveScreens(now) {
    return [...this.screens.values()].filter(s => now - s.at < SCREEN_TTL)
  }
}

/** In-memory rooms for the Node server and tests. */
export function createMemoryRooms({ maxRooms = 2000, idleMs = 24 * 3600_000 } = {}) {
  const rooms = new Map()
  return async function remote(room, msg, now) {
    let r = rooms.get(room)
    if (!r) {
      for (const [k, v] of rooms) if (now - v.usedAt > idleMs) rooms.delete(k)
      if (rooms.size >= maxRooms) rooms.delete(rooms.keys().next().value)
      r = new Room()
      rooms.set(room, r)
    }
    return r.apply(msg, now)
  }
}
