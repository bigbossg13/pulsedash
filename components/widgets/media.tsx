'use client'
// Media widgets: the YouTube video player, the photo slideshow and the
// sponsor logo wall. Uploads come from this device's IndexedDB (lib/media).
import { useEffect, useRef, useState } from 'react'
import { Empty, type DisplayCtx } from '../ui'
import { PauseIcon, PlayIcon } from '../icons'
import { parseVideoList } from '@/lib/video'
import { useMediaList, type MediaKind } from '@/lib/media'
import { VIDEO_COMMAND, VIDEO_STATE, type VideoAction, type VideoState } from '@/lib/remote'
import { useT } from '@/lib/i18n'

// ── Video (YouTube player) ───────────────────────────────────────────────────

/** The parts of YouTube's IFrame player API that the Video widget uses. */
interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  nextVideo(): void
  previousVideo(): void
  mute(): void
  unMute(): void
  isMuted?(): boolean
  setVolume(volume: number): void
  setLoop?(loop: boolean): void
  getVideoData?(): { title?: string }
  getIframe?(): HTMLIFrameElement
  destroy(): void
}
interface YTPlayerEvent { target: YTPlayer; data: number }
interface YTApi {
  Player: new (el: HTMLElement, options: {
    host: string
    width: string
    height: string
    videoId?: string
    playerVars: Record<string, string | number>
    events: {
      onReady: (e: YTPlayerEvent) => void
      onStateChange: (e: YTPlayerEvent) => void
      onError: () => void
    }
  }) => YTPlayer
}
type YTWindow = Window & { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }

let ytApi: Promise<YTApi> | null = null

/** Loads YouTube's player API once. */
function loadYouTube(): Promise<YTApi> {
  const w = window as YTWindow
  if (w.YT?.Player) return Promise.resolve(w.YT)
  ytApi ??= new Promise((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      prev?.()
      if (w.YT) resolve(w.YT)
      else reject(new Error('YouTube did not load'))
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => {
      ytApi = null
      reject(new Error('YouTube could not be reached'))
    }
    document.head.appendChild(s)
  })
  return ytApi
}

export function Video({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const list = parseVideoList(ctx.prefs.videos)
  const key = list.playlist ?? list.videos.join(',')
  const host = useRef<HTMLDivElement>(null)
  /** The YouTube player, once it is ready. */
  const player = useRef<YTPlayer | null>(null)
  const [state, setState] = useState<VideoState>({ playing: false, muted: true, volume: 50, title: '' })
  const [error, setError] = useState('')
  const stateRef = useRef(state)
  stateRef.current = state
  const ducked = ctx.prefs.videoDuck && (ctx.queue?.kind === 'now' || ctx.queue?.kind === 'on-field')
  const duckedRef = useRef(ducked)
  duckedRef.current = ducked

  // Create the player for this list.
  useEffect(() => {
    if (!key || !host.current) return
    let stopped = false
    let created: YTPlayer | null = null
    const el = document.createElement('div')
    host.current.replaceChildren(el)
    setError('')
    loadYouTube().then(YT => {
      if (stopped) return
      const vars: Record<string, string | number> = { autoplay: 1, mute: 1, playsinline: 1, rel: 0, loop: 1 }
      if (list.playlist) Object.assign(vars, { listType: 'playlist', list: list.playlist })
      else vars.playlist = list.videos.join(',')
      created = new YT.Player(el, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId: list.playlist ? undefined : list.videos[0],
        playerVars: vars,
        events: {
          onReady: e => {
            // YouTube adds the player's methods only now, so it is usable from here on.
            if (stopped) return
            const p = e.target
            player.current = p
            p.mute()
            p.setVolume(duckedRef.current ? Math.round(stateRef.current.volume * 0.2) : stateRef.current.volume)
            p.setLoop?.(true)
            p.playVideo()
            const frame = p.getIframe?.()
            if (frame) frame.title = 'Team video (YouTube)'
          },
          onStateChange: e => {
            const p = e.target
            setState(s => ({ ...s, playing: e.data === 1, muted: p.isMuted?.() ?? s.muted, title: p.getVideoData?.()?.title ?? s.title }))
          },
          onError: () => setError('One of the videos can’t be played here. Its owner may not allow embedding.'),
        },
      })
    }).catch(() => { if (!stopped) setError('Couldn’t reach YouTube.') })
    return () => {
      stopped = true
      try { created?.destroy() } catch { /* already gone */ }
      player.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Turn it down while it's time to queue.
  useEffect(() => {
    const p = player.current
    if (!p) return
    p.setVolume(ducked ? Math.round(state.volume * 0.2) : state.volume)
  }, [ducked, state.volume])

  const act = (action: VideoAction, value?: number) => {
    const p = player.current
    if (!p) return
    switch (action) {
      case 'play': p.playVideo(); break
      case 'pause': p.pauseVideo(); break
      case 'next': p.nextVideo(); break
      case 'prev': p.previousVideo(); break
      case 'mute': p.mute(); setState(s => ({ ...s, muted: true })); break
      case 'unmute': p.unMute(); setState(s => ({ ...s, muted: false })); break
      case 'volume':
        if (value != null) setState(s => ({ ...s, volume: Math.max(0, Math.min(100, Math.round(value))) }))
        break
    }
  }
  const actRef = useRef(act)
  actRef.current = act

  // Phone remote commands, and the state it shows.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ action: VideoAction; value?: number }>).detail
      actRef.current(d.action, d.value)
    }
    window.addEventListener(VIDEO_COMMAND, on)
    return () => window.removeEventListener(VIDEO_COMMAND, on)
  }, [])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(VIDEO_STATE, { detail: key ? state : null }))
  }, [state, key])
  useEffect(() => () => { window.dispatchEvent(new CustomEvent(VIDEO_STATE, { detail: null })) }, [])

  if (!key) {
    return (
      <Empty title={tr('Add your videos')}>
        <span>{tr('Paste YouTube links or a playlist in Settings → Widget content. They loop, muted until you turn the sound on.')}</span>
      </Empty>
    )
  }
  return (
    <div className="video">
      <div className="video-frame" ref={host} />
      {error ? <p className="notice error" role="alert">{tr(error)}</p> : null}
      <div className="video-controls" role="group" aria-label={tr('Video controls')}>
        <button type="button" className="btn ghost small" onClick={() => act(state.playing ? 'pause' : 'play')}>
          {state.playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}{state.playing ? tr('Pause') : tr('Play')}
        </button>
        {list.playlist || list.videos.length > 1 ? <button type="button" className="btn ghost small" onClick={() => act('next')}>{tr('Next video')}</button> : null}
        <button type="button" className="btn ghost small" aria-pressed={!state.muted} onClick={() => act(state.muted ? 'unmute' : 'mute')}>
          {state.muted ? tr('Sound on') : tr('Sound off')}
        </button>
        <span className="video-title muted" aria-live="off">{ducked && !state.muted ? `${tr('Quieter while it’s time to queue')} · ` : ''}{state.title}</span>
      </div>
    </div>
  )
}

// ── Photos and sponsors ──────────────────────────────────────────────────────

interface Slide { src: string; caption: string }

/** Uploaded images for `kind` plus, for photos, the linked images. */
function useSlides(ctx: DisplayCtx, kind: MediaKind): Slide[] | null {
  const uploaded = useMediaList(ctx.team, kind)
  if (!uploaded) return null
  const slides = uploaded.map(i => ({ src: i.url, caption: i.caption }))
  return kind === 'photo' ? [...slides, ...ctx.prefs.slideLinks.map(l => ({ src: l.url, caption: l.caption }))] : slides
}

/** Advances 0..count-1 every `seconds` while running. */
function useTicker(count: number, seconds: number, running: boolean) {
  const [i, setI] = useState(0)
  const at = count ? i % count : 0
  useEffect(() => {
    if (!running || count < 2) return
    const t = setTimeout(() => setI(n => (n + 1) % count), seconds * 1000)
    return () => clearTimeout(t)
  }, [running, count, seconds, at])
  return { at, go: (n: number) => setI(((n % count) + count) % count) }
}

export function Photos({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const slides = useSlides(ctx, 'photo')
  const [paused, setPaused] = useState(false)
  const { at, go } = useTicker(slides?.length ?? 0, ctx.prefs.slideSeconds, !paused)
  if (!slides) return null
  if (!slides.length) {
    return <Empty title={tr('Add your photos')}><span>{tr('Upload team photos, or link to them, in Settings → Widget content.')}</span></Empty>
  }
  const s = slides[at]
  return (
    <div className="slides">
      <figure className={`slide fit-${ctx.prefs.slideFit}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={s.src} src={s.src} alt={s.caption || tr('Team photo {n}', { n: at + 1 })} className={ctx.reducedMotion ? '' : 'fade-in'} />
        {s.caption ? <figcaption>{s.caption}</figcaption> : null}
      </figure>
      {slides.length > 1 ? (
        <div className="slide-controls" role="group" aria-label={tr('Slideshow')}>
          <button type="button" className="btn ghost small" onClick={() => go(at - 1)} aria-label={tr('Previous photo')}>‹</button>
          <span className="num">{at + 1} / {slides.length}</span>
          <button type="button" className="btn ghost small" onClick={() => go(at + 1)} aria-label={tr('Next photo')}>›</button>
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}{paused ? tr('Play') : tr('Pause')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** How many logo tiles fit the wall: columns and rows from its size (min tile about 8.5rem × 5.5rem). */
function useLogoGrid(present: boolean) {
  const ref = useRef<HTMLUListElement>(null)
  const [grid, setGrid] = useState({ cols: 2, rows: 2 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const rem = parseFloat(getComputedStyle(el).fontSize) || 16
      const r = el.getBoundingClientRect()
      const zoom = r.width / (el.offsetWidth || r.width) || 1
      const w = el.offsetWidth || r.width / zoom
      const h = el.offsetHeight || r.height / zoom
      const cols = Math.max(1, Math.min(4, Math.floor((w + 0.625 * rem) / (8.5 * rem + 0.625 * rem))))
      const rows = Math.max(1, Math.min(4, Math.floor((h + 0.625 * rem) / (5.5 * rem + 0.625 * rem))))
      setGrid(g => (g.cols === cols && g.rows === rows ? g : { cols, rows }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [present])
  return { ref, ...grid }
}

export function Sponsors({ ctx }: { ctx: DisplayCtx }) {
  const tr = useT()
  const logos = useSlides(ctx, 'sponsor')
  const [paused, setPaused] = useState(false)
  const { ref, cols, rows } = useLogoGrid(!!logos?.length)
  const perPage = cols * rows
  const pages = logos ? Math.max(1, Math.ceil(logos.length / perPage)) : 1
  const { at } = useTicker(pages, ctx.prefs.slideSeconds, !paused)
  if (logos && !logos.length) {
    return <Empty title={tr('Thank your sponsors')}><span>{tr('Upload sponsor logos in Settings → Widget content.')}</span></Empty>
  }
  const shown = (logos ?? []).slice(at * perPage, (at + 1) * perPage)
  // Fewer logos than spaces: use fewer, bigger tiles.
  const c = Math.min(cols, Math.max(1, shown.length))
  const r = Math.min(rows, Math.max(1, Math.ceil(shown.length / c)))
  return (
    <div className="sponsors">
      <ul ref={ref} className="logo-wall" style={{ gridTemplateColumns: `repeat(${c}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${r}, minmax(0, 1fr))` }}>
        {shown.map((l, i) => (
          <li key={l.src}>
            {/* The visible name below is the logo's name for screen readers too. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.src} alt={l.caption ? '' : tr('Sponsor {n}', { n: at * perPage + i + 1 })} />
            {l.caption ? <span>{l.caption}</span> : null}
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <div className="slide-controls">
          <span className="num">{tr('Page {n} of {total}', { n: at + 1, total: pages })}</span>
          <button type="button" className="btn ghost small" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
            {paused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}{paused ? tr('Play') : tr('Pause')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
