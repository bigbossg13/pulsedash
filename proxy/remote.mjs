// Phone remote relay. A pit display and a phone that scanned its pairing code
// share a random room code. The phone posts commands; the display picks them
// up when it syncs (and reports what it's showing, so the phone can show it).
//
// Nothing here can reach data or the FTC APIs: rooms only hold a short list of
// display commands and the display's last status, in memory, and are dropped
// after a day without use. The Cloudflare Worker keeps each room in a Durable
// Object (worker.mjs); the Node server keeps them in a Map (createMemoryRooms).

export const ROOM = /^[a-z0-9]{12}$/
const MAX_CMDS = 30
const CMD_TTL = 60_000
const STATE_BYTES = 2048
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
    this.state = null
    this.stateAt = 0
    this.phoneAt = 0
    this.usedAt = 0
    this.hits = { cmd: [], sync: [], view: [] }
  }

  limited(kind, now) {
    const h = this.hits[kind].filter(t => now - t < RATE.windowMs)
    this.hits[kind] = h
    if (h.length >= RATE[kind]) return true
    h.push(now)
    return false
  }

  apply(msg, now) {
    this.usedAt = now
    const kind = msg.op === 'cmd' ? 'cmd' : msg.op === 'sync' ? 'sync' : 'view'
    if (this.limited(kind, now)) return { status: 429, body: { error: 'Too many requests. Slow down a little.' } }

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
        this.state = msg.state
        this.stateAt = now
      }
      const after = Number.isInteger(msg.after) ? msg.after : null
      const cmds = after == null ? [] : this.cmds.filter(c => c.seq > after && now - c.at < CMD_TTL)
      return { status: 200, body: { seq: this.seq, cmds, phoneAt: this.phoneAt, now } }
    }

    // The phone: what the display last reported.
    this.phoneAt = now
    return { status: 200, body: { state: this.state, stateAt: this.stateAt || null, now } }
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
