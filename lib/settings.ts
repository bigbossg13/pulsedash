import { isSafeCadUrl } from './cad'
import { MAX_QR, isSafeQrUrl, type QrItem } from './qr'
import { isHttpsUrl } from './url'
import { MAX_BATTERIES } from './batteries'

// Display preferences. Each team keeps its own profile on the device
// (localStorage, keyed by team number) and can move it to another screen
// with a share link or a JSON file. Everything read from storage, links or
// files goes through sanitizePrefs(), so a bad value can't break the display.

export const WIDGET_IDS = [
  'next-match', 'team-status', 'match-preview', 'our-schedule', 'last-result',
  'rankings', 'upcoming', 'alliances', 'checklist', 'message', 'announcements', 'robot', 'livestream', 'bracket', 'qr',
  'video', 'slides', 'sponsors', 'pit-schedule', 'batteries', 'opponents', 'trend', 'specs',
] as const
export type WidgetId = (typeof WIDGET_IDS)[number]

export type Theme = 'auto' | 'light' | 'dark' | 'contrast'
export type TextSize = 'm' | 'l' | 'xl' | 'xxl'
export type FontChoice = 'brand' | 'readable'
export type MotionPref = 'auto' | 'reduce'
export type Clock = 'auto' | '12h' | '24h'
/** Height of a widget compared to the others in its column. */
export type WidgetSize = 'compact' | 'normal' | 'tall'
/** Text size of one widget, on top of the display's text size. */
export type WidgetText = 's' | 'm' | 'l' | 'xl'
export interface WidgetOpts {
  size?: WidgetSize
  text?: WidgetText
  /** Replaces the widget's heading. */
  title?: string
}
/** Column width: 1 = normal, 1.5 = wide, 2 = extra wide. */
export const COLUMN_WIDTHS = [1, 1.5, 2] as const
export type ColumnWidth = (typeof COLUMN_WIDTHS)[number]
export const MAX_COLUMNS = 4
export const WIDGET_TEXT_SCALE: Record<WidgetText, number> = { s: 0.85, m: 1, l: 1.2, xl: 1.4 }
export interface SlideLink {
  url: string
  caption: string
}
export const MAX_SLIDE_LINKS = 20

export const PIT_KINDS = ['judging', 'inspection', 'practice', 'photo', 'meeting', 'other'] as const
export type PitKind = (typeof PIT_KINDS)[number]
/** Something the team has to be at that isn't a match. Times are wall-clock times at the event. */
export interface PitItem {
  kind: PitKind
  /** Shown instead of the kind's name when set, e.g. "Judging: Innovate". */
  label: string
  /** YYYY-MM-DD, or empty for every day of the event. */
  day: string
  /** HH:MM, 24-hour. */
  time: string
  /** How long it lasts, in minutes. */
  minutes: number
}
export const MAX_PIT_ITEMS = 16
export interface SpecItem {
  label: string
  value: string
}
export const MAX_SPECS = 12
export type Language = 'en' | 'es'

export interface PitPrefs {
  v: 1
  /** Up to three columns of widgets, left to right, top to bottom. This is page 1. */
  columns: WidgetId[][]
  /** Pages 2–4, each laid out like `columns`. With any, the display rotates between pages. */
  morePages: WidgetId[][][]
  /** Column widths for each page (same order as the pages), 1 when missing. */
  colWidths: ColumnWidth[][]
  /** Per-widget height, text size and heading. */
  widgetOpts: Partial<Record<WidgetId, WidgetOpts>>
  /** Show the clock, the field status and the team block in the header. */
  showClock: boolean
  showField: boolean
  /** Footer: data sources and pager ('full'), pager only ('minimal'), or nothing ('hidden'). */
  footer: 'full' | 'minimal' | 'hidden'
  /** YouTube videos and playlists for the Video widget, one link per line. */
  videos: string
  /** Turn the video down while it's time to queue or the team is on the field. */
  videoDuck: boolean
  /** Play a chime when it's time to queue. */
  queueChime: boolean
  /** Seconds per photo in the Photos widget and per page of logos in Sponsors. */
  slideSeconds: number
  /** Image links (https) for the Photos widget, so they can be shared. */
  slideLinks: SlideLink[]
  /** Fill the frame (crop) or fit the whole photo. */
  slideFit: 'cover' | 'contain'
  /** Seconds each page stays up when rotating. */
  rotateSeconds: number
  /** Go to the page with "Next match" and hold it while it's time to queue or on the field. */
  queueJump: boolean
  theme: Theme
  textSize: TextSize
  font: FontChoice
  motion: MotionPref
  /** Team color as #rrggbb; empty for PulseDash orange. */
  accent: string
  /** Optional second team color for buttons and links (#rrggbb or empty). */
  accent2: string
  /** Theme the whole display (header, buttons, background tint) with the team colors. */
  teamTheme: boolean
  clock: Clock
  /** Overrides the team name in the header. */
  displayName: string
  /** https:// image URL or an uploaded data: URL. */
  logo: string
  /** Link to the robot CAD (https, .glb/.gltf/.stl/.obj/.3mf). An uploaded model is kept in IndexedDB instead. */
  cadUrl: string
  /** Caption under the robot model. */
  cadCaption: string
  /** Livestream link to use instead of the event's own (YouTube, Twitch or any page). */
  streamUrl: string
  /** Codes for the QR code widget: website, socials, donations. */
  qrCodes: QrItem[]
  message: string
  checklist: string[]
  /** Teams to highlight (partners, rivals, friends). */
  watch: number[]
  queueMinutes: number
  queueMatches: number
  adjustForDelay: boolean
  /** Seconds between refreshes. */
  refresh: number
  /** FTC Events proxy URL; empty uses the site default. */
  proxy: string
  /** Personal FTC Nexus API key. Stays on this device: never in share links. */
  nexusKey: string
  /** Nexus event key when it isn't season + event code. */
  nexusEvent: string
  opr: 'np' | 'total'
  /** Rating shown for teams and used for predictions: EPA when available, or OPR. */
  rating: 'epa' | 'opr'
  autoScroll: boolean
  keepAwake: boolean
  hideCursor: boolean
  /** A TV mounted on its side whose input can't rotate: the display turns itself. */
  rotate: 'none' | 'cw' | 'ccw'
  /** Judging, inspection and other pit appointments. */
  pitSchedule: PitItem[]
  /** Minutes before a pit appointment to show the reminder (and chime). */
  pitRemind: number
  /** Battery names for the battery tracker. */
  batteries: string[]
  /** Minutes a battery takes to charge, for the "probably full" hint. */
  chargeMinutes: number
  /** Robot spec card: drivetrain, mechanisms, auto routines... */
  specs: SpecItem[]
  /** Language of the display and the phone remote. */
  language: Language
}

export interface LayoutPreset {
  id: string
  name: string
  description: string
  columns: WidgetId[][]
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: 'overview',
    name: 'Pit overview',
    description: 'Next match, standing, schedule and rankings side by side.',
    columns: [['next-match', 'match-preview'], ['team-status', 'our-schedule'], ['rankings']],
  },
  {
    id: 'focus',
    name: 'Match focus',
    description: 'Big next-match card with the pre-match checklist. Good for the drive team.',
    columns: [['next-match', 'checklist'], ['our-schedule', 'announcements']],
  },
  {
    id: 'scouting',
    name: 'Scouting',
    description: 'Predictions, the field queue and full rankings.',
    columns: [['match-preview', 'upcoming'], ['rankings', 'alliances']],
  },
  {
    id: 'visitors',
    name: 'Visitors',
    description: 'Your robot in 3D and your message for people stopping by, plus how you are doing.',
    columns: [['robot', 'message'], ['next-match', 'team-status']],
  },
  {
    id: 'event',
    name: 'Whole event',
    description: 'No team selected: what is on the field and the standings.',
    columns: [['upcoming', 'alliances'], ['rankings']],
  },
]

export const DEFAULT_PREFS: PitPrefs = {
  v: 1,
  columns: LAYOUT_PRESETS[0].columns,
  morePages: [],
  colWidths: [],
  widgetOpts: {},
  showClock: true,
  showField: true,
  footer: 'full',
  videos: '',
  videoDuck: true,
  queueChime: false,
  slideSeconds: 8,
  slideLinks: [],
  slideFit: 'cover',
  rotateSeconds: 20,
  queueJump: true,
  theme: 'auto',
  textSize: 'm',
  font: 'brand',
  motion: 'auto',
  accent: '',
  accent2: '',
  teamTheme: true,
  clock: 'auto',
  displayName: '',
  logo: '',
  cadUrl: '',
  cadCaption: '',
  streamUrl: '',
  qrCodes: [],
  message: '',
  checklist: ['Battery charged and strapped in', 'Controllers paired and charged', 'Robot powered on and initialized', 'Correct autonomous selected'],
  watch: [],
  queueMinutes: 10,
  queueMatches: 2,
  adjustForDelay: true,
  refresh: 30,
  proxy: '',
  nexusKey: '',
  nexusEvent: '',
  opr: 'np',
  rating: 'epa',
  autoScroll: true,
  keepAwake: true,
  hideCursor: true,
  rotate: 'none',
  pitSchedule: [],
  pitRemind: 10,
  batteries: [],
  chargeMinutes: 45,
  specs: [],
  language: 'en',
}

export function defaultPrefs(team: number | null): PitPrefs {
  return team == null ? { ...DEFAULT_PREFS, columns: LAYOUT_PRESETS.find(p => p.id === 'event')!.columns } : { ...DEFAULT_PREFS }
}

const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
// Not trimmed: values are sanitized on every keystroke, so trimming would eat the space being typed.
const text = (v: unknown, max: number, newlines = false) =>
  typeof v === 'string'
    ? Array.from(v, c => ((c < ' ' && !(newlines && c === '\n')) || c === '\u007f' ? ' ' : c)).join('').slice(0, max)
    : ''

export const MAX_LOGO_BYTES = 400_000

export function isSafeLogo(v: string): boolean {
  if (v.startsWith('data:')) return /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= MAX_LOGO_BYTES
  return isHttpsUrl(v)
}

export function isSafeProxy(v: string): boolean {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))
  } catch {
    return false
  }
}

export const MAX_PAGES = 4

/** Page 1 and the extra pages, in order. */
export function pagesOf(prefs: Pick<PitPrefs, 'columns' | 'morePages'>): WidgetId[][][] {
  return [prefs.columns, ...prefs.morePages]
}

/** Widths of one page's columns, one per column. */
export function widthsOf(prefs: Pick<PitPrefs, 'columns' | 'morePages' | 'colWidths'>, page: number): ColumnWidth[] {
  const cols = pagesOf(prefs)[page] ?? []
  return cols.map((_, i) => prefs.colWidths[page]?.[i] ?? 1)
}

export const isSafeImageUrl = (v: string) => isHttpsUrl(v, 500)

function sanitizeWidgetOpts(v: unknown): Partial<Record<WidgetId, WidgetOpts>> {
  const out: Partial<Record<WidgetId, WidgetOpts>> = {}
  if (!v || typeof v !== 'object') return out
  for (const [id, o] of Object.entries(v as Record<string, unknown>)) {
    if (!(WIDGET_IDS as readonly string[]).includes(id) || !o || typeof o !== 'object') continue
    const r = o as Record<string, unknown>
    const opts: WidgetOpts = {}
    const size = oneOf(r.size, ['compact', 'normal', 'tall'], 'normal')
    const t = oneOf(r.text, ['s', 'm', 'l', 'xl'], 'm')
    const title = text(r.title, 40)
    if (size !== 'normal') opts.size = size
    if (t !== 'm') opts.text = t
    if (title.trim()) opts.title = title
    if (Object.keys(opts).length) out[id as WidgetId] = opts
  }
  return out
}

export function sanitizeColumns(v: unknown): WidgetId[][] | null {
  if (!Array.isArray(v)) return null
  const seen = new Set<WidgetId>()
  const cols = v.slice(0, MAX_COLUMNS).map(col =>
    (Array.isArray(col) ? col : []).filter((id): id is WidgetId => {
      if (!(WIDGET_IDS as readonly unknown[]).includes(id) || seen.has(id as WidgetId)) return false
      seen.add(id as WidgetId)
      return true
    }),
  )
  const nonEmpty = cols.filter(c => c.length)
  return nonEmpty.length ? nonEmpty : null
}

export function sanitizePrefs(input: unknown, team: number | null = null): PitPrefs {
  const d = defaultPrefs(team)
  if (!input || typeof input !== 'object') return d
  const p = input as Record<string, unknown>
  const accent = typeof p.accent === 'string' && /^#[0-9a-f]{6}$/i.test(p.accent) ? p.accent.toLowerCase() : ''
  const logo = typeof p.logo === 'string' && isSafeLogo(p.logo) ? p.logo : ''
  const proxy = typeof p.proxy === 'string' && isSafeProxy(p.proxy) ? p.proxy.trim() : ''
  return {
    v: 1,
    columns: sanitizeColumns(p.columns) ?? d.columns,
    morePages: Array.isArray(p.morePages)
      ? p.morePages.slice(0, MAX_PAGES - 1).map(sanitizeColumns).filter((c): c is WidgetId[][] => c != null)
      : d.morePages,
    colWidths: Array.isArray(p.colWidths)
      ? p.colWidths.slice(0, MAX_PAGES).map(ws => (Array.isArray(ws) ? ws.slice(0, MAX_COLUMNS) : []).map(w => (COLUMN_WIDTHS as readonly unknown[]).includes(w) ? (w as ColumnWidth) : 1))
      : d.colWidths,
    widgetOpts: sanitizeWidgetOpts(p.widgetOpts),
    showClock: bool(p.showClock, d.showClock),
    showField: bool(p.showField, d.showField),
    footer: oneOf(p.footer, ['full', 'minimal', 'hidden'], d.footer),
    videos: text(p.videos, 2000, true),
    videoDuck: bool(p.videoDuck, d.videoDuck),
    queueChime: bool(p.queueChime, d.queueChime),
    slideSeconds: clampInt(p.slideSeconds, 3, 120, d.slideSeconds),
    slideLinks: Array.isArray(p.slideLinks)
      ? p.slideLinks
        .filter((s): s is SlideLink => !!s && typeof s === 'object' && typeof (s as SlideLink).url === 'string' && isSafeImageUrl((s as SlideLink).url.trim()))
        .map(s => ({ url: s.url.trim(), caption: text(s.caption, 80).trim() }))
        .slice(0, MAX_SLIDE_LINKS)
      : d.slideLinks,
    slideFit: oneOf(p.slideFit, ['cover', 'contain'], d.slideFit),
    rotateSeconds: clampInt(p.rotateSeconds, 5, 600, d.rotateSeconds),
    queueJump: bool(p.queueJump, d.queueJump),
    theme: oneOf(p.theme, ['auto', 'light', 'dark', 'contrast'], d.theme),
    textSize: oneOf(p.textSize, ['m', 'l', 'xl', 'xxl'], d.textSize),
    font: oneOf(p.font, ['brand', 'readable'], d.font),
    motion: oneOf(p.motion, ['auto', 'reduce'], d.motion),
    accent,
    accent2: typeof p.accent2 === 'string' && /^#[0-9a-f]{6}$/i.test(p.accent2) ? p.accent2.toLowerCase() : '',
    teamTheme: bool(p.teamTheme, d.teamTheme),
    clock: oneOf(p.clock, ['auto', '12h', '24h'], d.clock),
    displayName: text(p.displayName, 60),
    logo,
    cadUrl: typeof p.cadUrl === 'string' && isSafeCadUrl(p.cadUrl.trim()) ? p.cadUrl.trim() : '',
    cadCaption: text(p.cadCaption, 120),
    streamUrl: typeof p.streamUrl === 'string' && /^https:\/\//.test(p.streamUrl.trim()) && p.streamUrl.length <= 300 ? p.streamUrl.trim() : '',
    qrCodes: Array.isArray(p.qrCodes)
      ? p.qrCodes
        .filter((q): q is QrItem => !!q && typeof q === 'object' && typeof (q as QrItem).url === 'string' && isSafeQrUrl((q as QrItem).url.trim()))
        .map(q => ({ label: text(q.label, 40).trim(), url: q.url.trim() }))
        .slice(0, MAX_QR)
      : d.qrCodes,
    message: text(p.message, 280, true),
    checklist: Array.isArray(p.checklist) ? p.checklist.map(i => text(i, 80).trim()).filter(Boolean).slice(0, 12) : d.checklist,
    watch: Array.isArray(p.watch)
      ? [...new Set(p.watch.filter((n): n is number => Number.isInteger(n) && n > 0 && n < 100000))].slice(0, 24)
      : d.watch,
    queueMinutes: clampInt(p.queueMinutes, 0, 60, d.queueMinutes),
    queueMatches: clampInt(p.queueMatches, 0, 10, d.queueMatches),
    adjustForDelay: bool(p.adjustForDelay, d.adjustForDelay),
    refresh: clampInt(p.refresh, 15, 300, d.refresh),
    proxy,
    nexusKey: typeof p.nexusKey === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(p.nexusKey.trim()) ? p.nexusKey.trim() : '',
    nexusEvent: typeof p.nexusEvent === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(p.nexusEvent.trim()) ? p.nexusEvent.trim().toLowerCase() : '',
    opr: oneOf(p.opr, ['np', 'total'], d.opr),
    rating: oneOf(p.rating, ['epa', 'opr'], d.rating),
    autoScroll: bool(p.autoScroll, d.autoScroll),
    keepAwake: bool(p.keepAwake, d.keepAwake),
    hideCursor: bool(p.hideCursor, d.hideCursor),
    rotate: oneOf(p.rotate, ['none', 'cw', 'ccw'], d.rotate),
    pitSchedule: Array.isArray(p.pitSchedule) ? p.pitSchedule.map(sanitizePitItem).filter((i): i is PitItem => i != null).slice(0, MAX_PIT_ITEMS) : d.pitSchedule,
    pitRemind: clampInt(p.pitRemind, 0, 60, d.pitRemind),
    batteries: Array.isArray(p.batteries)
      ? [...new Set(p.batteries.map(b => text(b, 24).trim()).filter(Boolean))].slice(0, MAX_BATTERIES)
      : d.batteries,
    chargeMinutes: clampInt(p.chargeMinutes, 10, 240, d.chargeMinutes),
    specs: Array.isArray(p.specs)
      ? p.specs
        .filter((x): x is SpecItem => !!x && typeof x === 'object')
        .map(x => ({ label: text(x.label, 40).trim(), value: text(x.value, 200).trim() }))
        .filter(x => x.label || x.value)
        .slice(0, MAX_SPECS)
      : d.specs,
    language: oneOf(p.language, ['en', 'es'], d.language),
  }
}

function sanitizePitItem(v: unknown): PitItem | null {
  if (!v || typeof v !== 'object') return null
  const i = v as Record<string, unknown>
  const time = typeof i.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(i.time) ? i.time : null
  if (!time) return null
  return {
    kind: oneOf(i.kind, PIT_KINDS, 'other'),
    label: text(i.label, 60).trim(),
    day: typeof i.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.day) ? i.day : '',
    time,
    minutes: clampInt(i.minutes, 0, 480, 15),
  }
}

// ── Storage ──────────────────────────────────────────────────────────────────

export const prefsKey = (team: number | null) => `pulsedash:prefs:${team ?? 'event'}`

export function loadPrefs(team: number | null): PitPrefs {
  try {
    const raw = localStorage.getItem(prefsKey(team))
    return sanitizePrefs(raw ? JSON.parse(raw) : null, team)
  } catch {
    return defaultPrefs(team)
  }
}

export function savePrefs(team: number | null, prefs: PitPrefs): boolean {
  try {
    localStorage.setItem(prefsKey(team), JSON.stringify(prefs))
    return true
  } catch {
    return false
  }
}

// ── Share links ──────────────────────────────────────────────────────────────

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

/** Only values that differ from the defaults, without uploaded logos (too big for a link) or API keys. */
export function encodePrefs(prefs: PitPrefs, team: number | null): string {
  const d = defaultPrefs(team)
  const diff: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(prefs)) {
    if (k === 'logo' && typeof v === 'string' && v.startsWith('data:')) continue
    if (k === 'nexusKey') continue
    if (JSON.stringify(v) !== JSON.stringify(d[k as keyof PitPrefs])) diff[k] = v
  }
  return toBase64Url(JSON.stringify(diff))
}

export function decodePrefs(encoded: string, team: number | null): PitPrefs | null {
  try {
    return sanitizePrefs({ ...defaultPrefs(team), ...JSON.parse(fromBase64Url(encoded)) }, team)
  } catch {
    return null
  }
}

// ── Colors ───────────────────────────────────────────────────────────────────

/** "#1e88e5", "1E88E5", "#18e" → "#1e88e5"; anything else → null. */
export function parseHex(input: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]
  return `#${h.toLowerCase()}`
}

export const BRAND_ORANGE = '#ff9b25'

function luminance(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Black or white, whichever reads better on `bg`. One of them always reaches 4.5:1. */
export function readableInk(bg: string): '#000000' | '#ffffff' {
  return contrastRatio(bg, '#000000') >= contrastRatio(bg, '#ffffff') ? '#000000' : '#ffffff'
}
