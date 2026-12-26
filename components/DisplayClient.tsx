'use client'
// The pit display: reads the URL, loads the event data and settings, and lays
// out the header, the widget pages and the footer.
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { usePitData } from '@/lib/usePitData'
import { applyNexus } from '@/lib/nexus'
import { DEMO_CODE, DEMO_TEAM } from '@/lib/demo'
import { estimateTiming, nextOnField, oprRanks, queueStatus, teamMatches } from '@/lib/derive'
import { TEAM_THEME_VARS, teamThemeVars } from '@/lib/teamTheme'
import { BRAND_ORANGE, widthsOf, decodePrefs, encodePrefs, loadPrefs, readableInk, sanitizePrefs, savePrefs, type PitPrefs } from '@/lib/settings'
import { MESSAGE_KEY, VIDEO_COMMAND, screenId, sendCommand, type RemoteCommand } from '@/lib/remote'
import { batteriesOf, setBatteryStatus, useBatteryLog } from '@/lib/batteries'
import { LanguageContext, translate } from '@/lib/i18n'
import { pitAlert } from '@/lib/pitSchedule'
import { usePitSlots } from './widgets/pit'
import { currentSeason, formatClock, formatDuration, formatRelative, seasonLabel, setTimeLanguage } from '@/lib/time'
import type { SourceStatus } from '@/lib/types'
import { ExpandIcon, PulseLogo, RefreshIcon, SettingsIcon, ShrinkIcon } from './icons'
import { Widget } from './widgets'
import SettingsDialog from './settings/SettingsDialog'
import type { DisplayCtx } from './ui'
import { useAnnouncements, useChimeOnChange, useFullscreen, useIdleCursor, useMedia, useNexusNews, useNow, usePages, useQueueChime, useRemote, useVideoState, useWakeLock } from './display/hooks'
import { LoadingOrError, SourceLabel, fieldStatus, nexusField, staleness } from './display/status'

const parseTeam = (v: string | null) => (v && /^\d{1,6}$/.test(v) && Number(v) > 0 ? Number(v) : null)
const parseCode = (v: string | null) => (v ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24)

/** Reads the URL and remounts the display whenever the season, event or team changes. */
export default function DisplayRoute() {
  const params = useSearchParams()
  const demo = params.get('demo') != null
  const season = demo ? currentSeason() : Number(params.get('season')) || currentSeason()
  const code = demo ? DEMO_CODE : parseCode(params.get('event'))
  const team = demo ? DEMO_TEAM : parseTeam(params.get('team'))
  if (!code) {
    return (
      <main className="setup-main" style={{ margin: '0 auto' }}>
        <h1>No event selected</h1>
        <p>Pick your event and team first.</p>
        <p><Link className="btn primary" href="/">Choose an event</Link></p>
      </main>
    )
  }
  return <Display key={`${season}-${code}-${team}`} season={season} code={code} team={team} demo={demo} />
}

function Display({ season, code, team, demo }: { season: number; code: string; team: number | null; demo: boolean }) {
  const router = useRouter()
  const [prefs, setPrefsState] = useState<PitPrefs>(() => loadPrefs(team))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notice, setNotice] = useState('')

  const prefsRef = useRef(prefs)
  const updatePrefs = useCallback((p: PitPrefs) => {
    prefsRef.current = p
    setPrefsState(p)
    savePrefs(team, p)
  }, [team])

  // A share link carries settings in the hash: apply them, save them for this team, tidy the URL.
  useEffect(() => {
    try { if (team != null && !demo) localStorage.setItem('pulsedash:lastTeam', String(team)) } catch { /* ignore */ }
    const m = /[#&]prefs=([A-Za-z0-9_-]+)/.exec(window.location.hash)
    if (!m) return
    const shared = decodePrefs(m[1], team)
    if (shared) {
      updatePrefs({ ...shared, logo: shared.logo || prefs.logo, nexusKey: prefs.nexusKey })
      setNotice('Settings from the shared link were applied and saved on this device.')
    }
    history.replaceState(null, '', window.location.pathname + window.location.search)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Theme, text size, font, motion and team color live on <html> so dialogs and scrollbars match.
  useEffect(() => {
    const root = document.documentElement
    root.dataset.page = 'display'
    const attr = (name: string, value: string | null) => (value ? root.setAttribute(name, value) : root.removeAttribute(name))
    attr('data-theme', prefs.theme === 'auto' ? null : prefs.theme)
    attr('data-text', prefs.textSize === 'm' ? null : prefs.textSize)
    attr('data-font', prefs.font === 'readable' ? 'readable' : null)
    attr('data-motion', prefs.motion === 'reduce' ? 'reduce' : null)
    const accent = prefs.accent || BRAND_ORANGE
    root.style.setProperty('--team', accent)
    root.style.setProperty('--team-ink', readableInk(accent))
  }, [prefs.theme, prefs.textSize, prefs.font, prefs.motion, prefs.accent])

  // Team colors theme the whole display. Not in high contrast, which keeps its
  // own black/white/yellow palette; dark or light follows the theme setting.
  const systemDark = useMedia('(prefers-color-scheme: dark)')
  useEffect(() => {
    const root = document.documentElement
    for (const v of TEAM_THEME_VARS) root.style.removeProperty(v)
    let vars: Record<string, string> = {}
    if (prefs.teamTheme && prefs.theme !== 'contrast' && (prefs.accent || prefs.accent2)) {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && systemDark)
      vars = teamThemeVars(prefs.accent || BRAND_ORANGE, prefs.accent2 || null, dark)
      for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
    }
    // Remembered so the next page load paints in team colors straight away.
    try { localStorage.setItem(`pulsedash:theme:${team ?? 'event'}`, JSON.stringify(vars)) } catch { /* ignore */ }
  }, [prefs.teamTheme, prefs.theme, prefs.accent, prefs.accent2, systemDark, team])

  const { snapshot, nexusStatus, epaStatus, refreshNow, restoredAt, hasData } = usePitData({
    season, code, refresh: prefs.refresh, proxy: prefs.proxy, nexusKey: prefs.nexusKey, nexusEvent: prefs.nexusEvent, demo,
  })
  const now = useNow(1000)
  setTimeLanguage(prefs.language)
  const t = (s: string, vars?: Record<string, string | number>) => translate(prefs.language, s, vars)
  useEffect(() => {
    document.documentElement.lang = prefs.language
    return () => { document.documentElement.lang = 'en' }
  }, [prefs.language])
  useEffect(() => {
    const root = document.documentElement
    if (prefs.rotate !== 'none') root.setAttribute('data-rotated', '')
    else root.removeAttribute('data-rotated')
    return () => root.removeAttribute('data-rotated')
  }, [prefs.rotate])
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)')
  const reducedMotion = systemReduced || prefs.motion === 'reduce'

  // Timing estimates only need to move every few seconds.
  const coarseNow = Math.floor(now / 5000) * 5000
  const timing = useMemo(() => estimateTiming(snapshot.matches, coarseNow), [snapshot.matches, coarseNow])
  const ours = useMemo(() => (team != null ? teamMatches(snapshot.matches, team) : []), [snapshot.matches, team])
  const ranks = useMemo(() => oprRanks(snapshot.stats, prefs.opr), [snapshot.stats, prefs.opr])
  const queue = team != null
    ? applyNexus(queueStatus(snapshot.matches, team, timing, now, { leadMinutes: prefs.queueMinutes, leadMatches: prefs.queueMatches, adjustForDelay: prefs.adjustForDelay }), snapshot.nexus ?? null)
    : null
  const onField = useMemo(() => nextOnField(snapshot.matches), [snapshot.matches])
  const timeZone = snapshot.event?.timezone ?? null
  const watch = useMemo(() => new Set(prefs.watch), [prefs.watch])

  const ctx: DisplayCtx = { snapshot, team, prefs, now, timing, queue, ours, onField, timeZone, oprRanks: ranks, watch, reducedMotion }

  const announcement = useAnnouncements(snapshot, team, queue?.kind ?? null, queue?.match?.longLabel ?? null, hasData, prefs.language)
  const nexusNews = useNexusNews(snapshot.nexus ?? null)
  useWakeLock(prefs.keepAwake)
  const fullscreen = useFullscreen()
  const cursorHidden = useIdleCursor(prefs.hideCursor && !settingsOpen)

  const teamInfo = team != null ? snapshot.teams[team] : null
  const title = prefs.displayName.trim() || teamInfo?.name || (team != null ? `Team ${team}` : snapshot.event?.name ?? code)
  const eventName = snapshot.event?.name ?? code
  const place = [snapshot.event?.venue, snapshot.event?.city, snapshot.event?.state].filter(Boolean).join(', ')
  const field = fieldStatus(snapshot, timing, now, timeZone, prefs, t)
  const nx = snapshot.nexus?.nowQueuing ? nexusField(snapshot.nexus, t) : null
  const portrait = usePortrait(prefs.rotate !== 'none')
  const gridFor = (widths: number[]) => widths.map(w => `minmax(0, ${w}fr)`).join(' ')
  const pager = usePages(prefs, queue?.kind ?? null, settingsOpen)

  // Phone remote: a short message shown on the display, and the commands the phone can send.
  const [remoteMessage, setRemoteMessageState] = useState('')
  useEffect(() => { try { setRemoteMessageState(localStorage.getItem(MESSAGE_KEY) ?? '') } catch { /* ignore */ } }, [])
  const setRemoteMessage = (m: string) => {
    setRemoteMessageState(m)
    try { if (m) localStorage.setItem(MESSAGE_KEY, m); else localStorage.removeItem(MESSAGE_KEY) } catch { /* ignore */ }
  }
  const onRemote = (c: RemoteCommand) => {
    switch (c.cmd) {
      case 'next': return pager.next()
      case 'prev': return pager.prev()
      case 'page': return pager.go(c.n - 1)
      case 'rotate': return pager.setPaused(!c.on)
      case 'theme': return updatePrefs(sanitizePrefs({ ...prefsRef.current, theme: c.value }, team))
      case 'text': return updatePrefs(sanitizePrefs({ ...prefsRef.current, textSize: c.value }, team))
      case 'refresh': return refreshNow()
      case 'message': return setRemoteMessage(c.text)
      case 'clear': return setRemoteMessage('')
      case 'video': return void window.dispatchEvent(new CustomEvent(VIDEO_COMMAND, { detail: { action: c.action, value: c.value } }))
      case 'battery': {
        const name = prefsRef.current.batteries[c.i]
        return name ? setBatteryStatus(team, name, c.status) : undefined
      }
      case 'layout': {
        if (c.from === screenId()) return
        const incoming = decodePrefs(c.prefs, team)
        if (!incoming) return
        // Keep what belongs to this device: its Nexus key, its proxy and an uploaded logo.
        const cur = prefsRef.current
        updatePrefs(sanitizePrefs({ ...incoming, nexusKey: cur.nexusKey, proxy: cur.proxy, logo: incoming.logo || cur.logo }, team))
        return setNotice(translate(cur.language, 'Layout updated from another linked screen.'))
      }
    }
  }
  const batteryLog = useBatteryLog(team).log
  const pitSlots = usePitSlots(ctx)
  const pit = prefs.pitRemind > 0 ? pitAlert(pitSlots) : null
  useChimeOnChange(prefs.queueChime, pit ? `${pit.title}@${pit.start}` : null)
  const videoState = useVideoState()
  useQueueChime(prefs.queueChime, queue?.kind ?? null)
  const remote = useRemote(prefs.proxy, {
    name: team != null ? `${team} · ${title}` : title, event: eventName, page: pager.page + 1, pages: pager.pages.length,
    paused: pager.paused, held: pager.held, theme: prefs.theme, textSize: prefs.textSize, message: remoteMessage, video: videoState,
    batteries: batteriesOf(prefs.batteries, batteryLog, now, prefs.chargeMinutes).map(b => ({ name: b.name, status: b.status })),
    language: prefs.language,
  }, onRemote)
  const sendLayout = async () => {
    if (!remote.room || !remote.base) throw new Error('The phone remote is off')
    await sendCommand(remote.base, remote.room, { cmd: 'layout', prefs: encodePrefs(prefsRef.current, team), from: screenId() })
  }

  useEffect(() => {
    document.title = `${team != null ? `${team} · ` : ''}${eventName} · PulseDash`
  }, [team, eventName])

  const switchTeam = (t: number | null) => {
    if (t === team) return
    const q = new URLSearchParams({ season: String(season), event: code })
    if (t != null) q.set('team', String(t))
    setSettingsOpen(false)
    router.replace(`/view/?${q}`)
  }
  const changeEventHref = `/?season=${season}${team != null && !demo ? `&team=${team}` : ''}`

  const stale = staleness(snapshot.sources, restoredAt, now, t)
  const allSources = [snapshot.sources.ftcscout, snapshot.sources.ftcEvents, nexusStatus, epaStatus, ...(remote.status === 'off' ? [] : [{ state: remote.status }])]
  const sourcesOk = allSources.every(x => x.state === 'off' || x.state === 'ok')
  const newestUpdate = Math.max(0, ...[snapshot.sources.ftcscout, snapshot.sources.ftcEvents, nexusStatus, epaStatus].map(x => (x.state === 'ok' && x.at) || 0)) || null
  const sourceSummary = [['FTCScout', snapshot.sources.ftcscout], ['FTC Events', snapshot.sources.ftcEvents], ['Nexus', nexusStatus], ['EPA', epaStatus]]
    .map(([n, x]) => `${n}: ${(x as SourceStatus).state}`).join(' · ')

  return (
    <LanguageContext.Provider value={prefs.language}>
    <div className={`display ${cursorHidden ? 'cursor-hidden' : ''} ${portrait ? 'portrait' : ''} ${prefs.rotate !== 'none' ? `rot-${prefs.rotate}` : ''}`}>
      <a className="skip-link" href="#dashboard">{t('Skip to the dashboard')}</a>
      <header className="d-header">
        <Link className="d-brand" href={changeEventHref} aria-label={t('PulseDash: change event or team')}>
          <PulseLogo size={30} />
          <span>PulseDash</span>
        </Link>
        <div className="d-team">
          {prefs.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={prefs.logo} alt="" />
          ) : null}
          {team != null ? <span className="num-big" aria-hidden>{team}</span> : null}
          <div className="who">
            <strong>{team != null ? title : eventName}</strong>
            <span>{team != null ? eventName : place || seasonLabel(season)}{team != null && place ? ` · ${place}` : ''}{demo ? ` · ${t('Demo data')}` : ''}</span>
          </div>
        </div>
        {prefs.showField ? <div className="d-field" role="group" aria-label={t('Field status')}>
          <span className="k">{nx ? t('On field · Nexus') : field.k}</span>
          <span className="v">{nx ? nx.onField : field.v}</span>
          {nx ? <span className="s">{t('Queuing {match}', { match: nx.queuing })}{nx.delay ? ` · ${nx.delay}` : ''}</span> : field.s ? <span className="s">{field.s}</span> : null}
        </div> : null}
        {prefs.showClock ? <time className="d-clock" dateTime={new Date(now).toISOString()} aria-label={t('Time at the event: {time}', { time: formatClock(now, timeZone, prefs.clock) })}>
          {formatClock(now, timeZone, prefs.clock)}
        </time> : null}
        <div className="d-actions">
          <button type="button" className="icon-btn optional" onClick={refreshNow} aria-label={t('Refresh now')} title={t('Refresh now')}><RefreshIcon /></button>
          <button type="button" className="icon-btn optional" onClick={fullscreen.toggle} aria-pressed={fullscreen.active} aria-label={t('Full screen')} title={t('Full screen')}>
            {fullscreen.active ? <ShrinkIcon /> : <ExpandIcon />}
          </button>
          <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-haspopup="dialog" aria-label={t('Settings')} title={t('Settings')}><SettingsIcon /></button>
        </div>
      </header>

      {pit ? (
        <div className={`banner pit-alert ${pit.state}`} role="status">
          <strong>{pit.state === 'now' ? t('Now: {what}', { what: pit.title }) : t('{what} at {time}', { what: pit.title, time: formatClock(pit.start, timeZone, prefs.clock) })}</strong>
          <span>{pit.state === 'now' ? t('Until {time}', { time: formatClock(pit.end, timeZone, prefs.clock) }) : t('Starts {when}', { when: formatRelative(pit.start, now) })}</span>
        </div>
      ) : null}
      {stale || notice ? (
        <div className="banner" role="status">
          <span>{stale ?? notice}</span>
          {notice && !stale ? <button type="button" className="btn ghost small" onClick={() => setNotice('')}>{t('Dismiss')}</button> : null}
        </div>
      ) : null}

      <main id="dashboard" className="d-main" tabIndex={-1}>
        <h1 className="sr-only">{team != null ? t('Pit display for team {team}, {name}, at {event}', { team, name: title, event: eventName }) : t('Pit display for {event}', { event: eventName })}</h1>
        {remoteMessage ? (
          <div className="remote-msg" role="status">
            <span>{remoteMessage}</span>
            <button type="button" className="btn ghost small" onClick={() => setRemoteMessage('')}>{t('Clear')}<span className="sr-only"> {t('message')}</span></button>
          </div>
        ) : null}
        {!hasData ? (
          <LoadingOrError sources={snapshot.sources} code={code} season={season} changeEventHref={changeEventHref} />
        ) : (
          pager.pages.map((page, p) => (
            // Every page stays mounted so streams and 3D views don't restart on each turn.
            <div className="d-columns" key={p} hidden={p !== pager.page} data-cols={page.length} style={{ gridTemplateColumns: gridFor(widthsOf(prefs, p)) } as CSSProperties}
              aria-label={pager.pages.length > 1 ? t('Page {n} of {total}', { n: p + 1, total: pager.pages.length }) : undefined} role={pager.pages.length > 1 ? 'group' : undefined}>
              {page.map((col, i) => (
                <Column key={i} label={t('Column {n}', { n: i + 1 })}>
                  {col.map(id => <Widget key={id} id={id} ctx={ctx} />)}
                </Column>
              ))}
            </div>
          ))
        )}
      </main>

      {prefs.footer !== 'hidden' || !sourcesOk ? <footer className="d-footer">
        {/* All sources fine: one quiet line. Any problem: every source, so it can be fixed (even with the footer hidden). */}
        {sourcesOk && prefs.footer !== 'full' ? null : sourcesOk ? (
          <div className="sources" aria-label={t('Data sources')} title={sourceSummary}>
            <span className="src ok">{t('Live data · updated {d} ago', { d: formatDuration(now - (newestUpdate ?? now)) })}</span>
            {remote.status === 'ok' ? <span className="src ok">{remote.screens > 1 ? t('Phone remote on · {n} linked screens', { n: remote.screens }) : t('Phone remote on')}</span> : null}
          </div>
        ) : (
          <div className="sources" aria-label={t('Data sources')}>
            <SourceLabel name="FTCScout" status={snapshot.sources.ftcscout} now={now} />
            <SourceLabel name="FTC Events" status={snapshot.sources.ftcEvents} now={now} />
            <SourceLabel name="Nexus" status={nexusStatus} now={now} />
            <SourceLabel name="EPA" status={epaStatus} now={now} />
            {remote.status !== 'off' ? <span className={`src ${remote.status}`}>{remote.status === 'ok' ? t('Phone remote on') : t('Phone remote: can’t reach the relay')}</span> : null}
            {snapshot.provenance.matches ? <span>{t('Schedule from {source}', { source: snapshot.provenance.matches === 'ftcEvents' ? 'FTC Events' : 'FTCScout' })}</span> : null}
          </div>
        )}
        {pager.pages.length > 1 && prefs.footer !== 'hidden' ? (
          <div className="pager" role="group" aria-label={t('Pages')}>
            <button type="button" className="btn ghost small" onClick={pager.prev} aria-label={t('Previous page')}>‹</button>
            <span className="num">{t('Page {n} of {total}', { n: pager.page + 1, total: pager.pages.length })}</span>
            <button type="button" className="btn ghost small" onClick={pager.next} aria-label={t('Next page')}>›</button>
            {pager.held ? <span className="badge soon">{t('Held for your match')}</span> : (
              <button type="button" className="btn ghost small" aria-pressed={pager.paused} onClick={() => pager.setPaused(!pager.paused)}>
                {pager.paused ? t('Resume rotating') : t('Pause rotating')}
              </button>
            )}
          </div>
        ) : null}
        {prefs.footer === 'full' ? <span className="where">
          <span>{t('{code} · {season} season', { code, season: seasonLabel(season) })}</span>
          {!demo ? <a href={`https://bigbossg13.github.io/pulsepoint/#season=${season}&event=${encodeURIComponent(code)}`} target="_blank" rel="noopener">{t('On the map')} ↗</a> : null}
        </span> : null}
      </footer> : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{nexusNews}</div>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onChange={updatePrefs}
        team={team}
        season={season}
        eventCode={code}
        demo={demo}
        ftcEvents={snapshot.sources.ftcEvents}
        onSwitchTeam={switchTeam}
        changeEventHref={changeEventHref}
        linkedScreens={remote.status === 'ok' ? remote.screens : 0}
        onSendLayout={sendLayout}
      />
    </div>
    </LanguageContext.Provider>
  )
}

/**
 * A column of widgets. When its widgets don't fit and it scrolls, it becomes a
 * labelled tab stop so keyboard users can scroll it too.
 */
/**
 * Vertical mode: a screen taller than it is wide (or a TV turned on its side,
 * where the display rotates itself) stacks the columns into rows. Phones keep
 * their own one-column scrolling layout.
 */
function usePortrait(rotated: boolean) {
  const [tall, setTall] = useState(false)
  useEffect(() => {
    const check = () => setTall(window.innerHeight > window.innerWidth && window.innerWidth > 960)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  return rotated || tall
}

function Column({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setScrolls(el.scrollHeight > el.clientHeight + 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    for (const c of Array.from(el.children)) ro.observe(c)
    return () => ro.disconnect()
  }, [children])
  return (
    <div ref={ref} className="d-col" tabIndex={scrolls ? 0 : undefined} role={scrolls ? 'region' : undefined} aria-label={scrolls ? label : undefined}>
      {children}
    </div>
  )
}
