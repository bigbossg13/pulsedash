// Hooks used by the pit display: clock, media queries, screen-reader
// announcements, wake lock, full screen, idle cursor, page rotation, the
// phone remote, the video widget's state and the queue chime.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NexusEvent } from '@/lib/nexus'
import { resultFor } from '@/lib/derive'
import { pagesOf, type PitPrefs } from '@/lib/settings'
import { playChime } from '@/lib/chime'
import { REMOTE_CHANGED, VIDEO_STATE, loadRoom, relayBase, screenId, syncDisplay, type RemoteCommand, type RemoteState, type VideoState } from '@/lib/remote'
import type { EventSnapshot } from '@/lib/types'
import { matchName, ordinalIn, translate, type Vars } from '@/lib/i18n'
import type { Language } from '@/lib/settings'

export function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

export function useMedia(query: string) {
  const [match, setMatch] = useState(false)
  useEffect(() => {
    const m = window.matchMedia(query)
    setMatch(m.matches)
    const on = () => setMatch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

/** Short spoken updates for screen-reader users: queue calls, new results and rank changes. */
export function useAnnouncements(snapshot: EventSnapshot, team: number | null, queueKind: string | null, queueLabel: string | null, hasData: boolean, lang: Language = 'en') {
  const [message, setMessage] = useState('')
  const prev = useRef<{ kind: string | null; result: string | null; rank: number | null } | null>(null)
  const lastResult = useMemo(() => {
    if (team == null) return null
    const m = [...snapshot.matches].reverse().find(x => x.played && x.red && x.blue && x.teams.some(t => t.team === team))
    return m ?? null
  }, [snapshot.matches, team])
  const rank = team != null ? snapshot.rankings.find(r => r.team === team)?.rank ?? null : null

  useEffect(() => {
    if (!hasData || team == null) return
    const cur = { kind: queueKind, result: lastResult?.key ?? null, rank }
    const before = prev.current
    prev.current = cur
    if (!before) return
    const parts: string[] = []
    if (cur.result && cur.result !== before.result && lastResult?.red && lastResult.blue) {
      const res = resultFor(lastResult, team)
      const t = (x: string, v?: Vars) => translate(lang, x, v)
      parts.push(t('{match} final: red {red}, blue {blue}.', { match: matchName(lang, lastResult.longLabel), red: lastResult.red.total, blue: lastResult.blue.total })
        + (res ? ` ${res === 'win' ? t('You won.') : res === 'loss' ? t('You lost.') : t('Tie.')}` : ''))
    }
    if (cur.rank != null && before.rank != null && cur.rank !== before.rank) parts.push(translate(lang, 'You are now ranked {n}.', { n: ordinalIn(lang, cur.rank) }))
    if (cur.kind !== before.kind && queueLabel) {
      const label = matchName(lang, queueLabel)
      if (cur.kind === 'now') parts.push(translate(lang, 'Time to queue for {match}.', { match: label }))
      if (cur.kind === 'on-field') parts.push(translate(lang, '{match} is on the field.', { match: label }))
    }
    if (parts.length) setMessage(parts.join(' '))
  }, [hasData, team, queueKind, queueLabel, lastResult, rank, lang])
  return message
}

export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    if (!enabled || !nav.wakeLock) return
    let lock: { release: () => Promise<void> } | null = null
    let stopped = false
    const acquire = async () => {
      try {
        lock = await nav.wakeLock!.request('screen')
        if (stopped) void lock.release()
      } catch { /* not allowed right now */ }
    }
    void acquire()
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => {})
    }
  }, [enabled])
}

export function useFullscreen() {
  const [active, setActive] = useState(false)
  useEffect(() => {
    const on = () => setActive(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])
  return { active, toggle }
}

export function useIdleCursor(enabled: boolean) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (!enabled) {
      setHidden(false)
      return
    }
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      setHidden(false)
      clearTimeout(timer)
      timer = setTimeout(() => setHidden(true), 4000)
    }
    wake()
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [enabled])
  return hidden
}

/** Reads out announcements that arrive after the display opened. */
export function useNexusNews(nexus: NexusEvent | null) {
  const [text, setText] = useState('')
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!nexus) return
    const ids = nexus.announcements.map(a => a.id)
    if (!seen.current) {
      seen.current = new Set(ids)
      return
    }
    const fresh = nexus.announcements.filter(a => !seen.current!.has(a.id))
    fresh.forEach(a => seen.current!.add(a.id))
    if (fresh.length) setText(`Announcement: ${fresh.map(a => a.text).join(' ')}`)
  }, [nexus])
  return text
}

/**
 * Rotates between the display's pages. Rotation stops while the settings are
 * open or someone paused it, and (with queueJump) the page with Next match is
 * shown and held while the team should be queuing or is on the field.
 */
export function usePages(prefs: PitPrefs, queueKind: string | null, settingsOpen: boolean) {
  const pages = useMemo(() => pagesOf(prefs), [prefs])
  const [page, setPage] = useState(0)
  const [paused, setPaused] = useState(false)
  const matchPage = pages.findIndex(p => p.flat().includes('next-match'))
  const held = prefs.queueJump && pages.length > 1 && matchPage >= 0 && (queueKind === 'now' || queueKind === 'on-field')
  const current = Math.min(page, pages.length - 1)

  useEffect(() => {
    if (held) setPage(matchPage)
  }, [held, matchPage])

  const rotating = pages.length > 1 && !paused && !held && !settingsOpen
  useEffect(() => {
    if (!rotating) return
    const t = setTimeout(() => setPage(p => (p + 1) % pages.length), prefs.rotateSeconds * 1000)
    return () => clearTimeout(t)
  }, [rotating, current, pages.length, prefs.rotateSeconds])

  const n = pages.length
  const go = useCallback((to: number) => setPage(((to % n) + n) % n), [n])
  // Relative to the latest page, so two quick "next" presses move two pages.
  const step = useCallback((d: number) => setPage(p => (((Math.min(p, n - 1) + d) % n) + n) % n), [n])
  return {
    pages,
    page: current,
    paused,
    held,
    setPaused,
    go,
    next: () => step(1),
    prev: () => step(-1),
  }
}

/**
 * Syncs with the phone remote's relay while this device has a room code:
 * reports what's on screen and runs the phone's commands. Polls every 2 s
 * while a phone was used in the last two minutes, otherwise every 12 s, to
 * keep the relay's request count low.
 */
export function useRemote(proxy: string, state: RemoteState, onCommand: (c: RemoteCommand) => void) {
  const [room, setRoom] = useState<string | null>(null)
  const [status, setStatus] = useState<'off' | 'ok' | 'error'>('off')
  const [screens, setScreens] = useState(0)
  const stateRef = useRef(state)
  stateRef.current = state
  const cmdRef = useRef(onCommand)
  cmdRef.current = onCommand
  const base = relayBase(proxy)

  useEffect(() => {
    const read = () => setRoom(loadRoom())
    read()
    window.addEventListener(REMOTE_CHANGED, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(REMOTE_CHANGED, read)
      window.removeEventListener('storage', read)
    }
  }, [])

  useEffect(() => {
    if (!room || !base) {
      setStatus('off')
      return
    }
    let stopped = false
    let after: number | null = null
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      let fast = false
      let linked = false
      try {
        const r = await syncDisplay(base, room, after, stateRef.current, screenId())
        if (stopped) return
        // The first sync only learns where the queue is, so old commands aren't replayed.
        if (after != null) for (const c of r.cmds) cmdRef.current(c)
        after = r.seq
        // Fast while a phone is in use, or while other screens are linked (so a sent layout arrives quickly).
        fast = r.now - r.phoneAt < 120_000
        linked = (r.screens ?? 1) > 1
        setScreens(r.screens ?? 1)
        setStatus('ok')
      } catch {
        if (!stopped) setStatus('error')
      }
      if (!stopped) timer = setTimeout(tick, fast ? 2000 : linked ? 5000 : 12_000)
    }
    void tick()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [room, base])

  return { room, status, screens, base }
}

/** What the Video widget reports, for the phone remote. */
export function useVideoState() {
  const [state, setState] = useState<VideoState | null>(null)
  useEffect(() => {
    const on = (e: Event) => setState((e as CustomEvent<VideoState | null>).detail)
    window.addEventListener(VIDEO_STATE, on)
    return () => window.removeEventListener(VIDEO_STATE, on)
  }, [])
  return state
}

/** Plays a chime when it becomes time to queue. */
/** Chimes when `key` becomes a new non-null value (a new pit appointment coming up). */
export function useChimeOnChange(enabled: boolean, key: string | null) {
  const prev = useRef(key)
  useEffect(() => {
    if (enabled && key != null && key !== prev.current) void playChime()
    prev.current = key
  }, [enabled, key])
}

export function useQueueChime(enabled: boolean, kind: string | null) {
  const prev = useRef(kind)
  useEffect(() => {
    if (enabled && kind === 'now' && prev.current != null && prev.current !== 'now') void playChime()
    prev.current = kind
  }, [enabled, kind])
}
