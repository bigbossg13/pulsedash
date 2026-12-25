'use client'
// The pit display: reads the URL, loads the event data and settings, and lays
// out the header, the widget pages and the footer.
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { usePitData } from '@/lib/usePitData'
import { applyNexus } from '@/lib/nexus'
import { DEMO_CODE, DEMO_TEAM } from '@/lib/demo'
import { estimateTiming, nextOnField, oprRanks, queueStatus, teamMatches } from '@/lib/derive'
import { TEAM_THEME_VARS, teamThemeVars } from '@/lib/teamTheme'
import { BRAND_ORANGE, widthsOf, decodePrefs, loadPrefs, readableInk, sanitizePrefs, savePrefs, type PitPrefs } from '@/lib/settings'
import { MESSAGE_KEY, VIDEO_COMMAND, type RemoteCommand } from '@/lib/remote'
import { currentSeason, formatClock, formatDuration, seasonLabel } from '@/lib/time'
import type { SourceStatus } from '@/lib/types'
import { ExpandIcon, PulseLogo, RefreshIcon, SettingsIcon, ShrinkIcon } from './icons'
import { Widget } from './widgets'
import SettingsDialog from './settings/SettingsDialog'
import type { DisplayCtx } from './ui'
import { useAnnouncements, useFullscreen, useIdleCursor, useMedia, useNexusNews, useNow, usePages, useQueueChime, useRemote, useVideoState, useWakeLock } from './display/hooks'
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

  const announcement = useAnnouncements(snapshot, team, queue?.kind ?? null, queue?.match?.longLabel ?? null, hasData)
  const nexusNews = useNexusNews(snapshot.nexus ?? null)
  useWakeLock(prefs.keepAwake)
  const fullscreen = useFullscreen()
  const cursorHidden = useIdleCursor(prefs.hideCursor && !settingsOpen)

  const teamInfo = team != null ? snapshot.teams[team] : null
  const title = prefs.displayName.trim() || teamInfo?.name || (team != null ? `Team ${team}` : snapshot.event?.name ?? code)
  const eventName = snapshot.event?.name ?? code
  const place = [snapshot.event?.venue, snapshot.event?.city, snapshot.event?.state].filter(Boolean).join(', ')
  const field = fieldStatus(snapshot, timing, now, timeZone, prefs)
  const nx = snapshot.nexus?.nowQueuing ? nexusField(snapshot.nexus) : null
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
    }
  }
  const videoState = useVideoState()
  useQueueChime(prefs.queueChime, queue?.kind ?? null)
  const remote = useRemote(prefs.proxy, {
    name: team != null ? `${team} · ${title}` : title, event: eventName, page: pager.page + 1, pages: pager.pages.length,
    paused: pager.paused, held: pager.held, theme: prefs.theme, textSize: prefs.textSize, message: remoteMessage, video: videoState,
  }, onRemote)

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

  const stale = staleness(snapshot.sources, restoredAt, now)
  const allSources = [snapshot.sources.ftcscout, snapshot.sources.ftcEvents, nexusStatus, epaStatus, ...(remote.status === 'off' ? [] : [{ state: remote.status }])]
  const sourcesOk = allSources.every(x => x.state === 'off' || x.state === 'ok')
  const newestUpdate = Math.max(0, ...[snapshot.sources.ftcscout, snapshot.sources.ftcEvents, nexusStatus, epaStatus].map(x => (x.state === 'ok' && x.at) || 0)) || null
  const sourceSummary = [['FTCScout', snapshot.sources.ftcscout], ['FTC Events', snapshot.sources.ftcEvents], ['Nexus', nexusStatus], ['EPA', epaStatus]]
    .map(([n, x]) => `${n}: ${(x as SourceStatus).state}`).join(' · ')

  return (
    <div className={`display ${cursorHidden ? 'cursor-hidden' : ''}`}>
      <a className="skip-link" href="#dashboard">Skip to the dashboard</a>
      <header className="d-header">
        <Link className="d-brand" href={changeEventHref} aria-label="PulseDash: change event or team">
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
            <span>{team != null ? eventName : place || seasonLabel(season)}{team != null && place ? ` · ${place}` : ''}{demo ? ' · Demo data' : ''}</span>
          </div>
        </div>
        {prefs.showField ? <div className="d-field" role="group" aria-label="Field status">
          <span className="k">{nx ? 'On field · Nexus' : field.k}</span>
          <span className="v">{nx ? nx.onField : field.v}</span>
          {nx ? <span className="s">Queuing {nx.queuing}{nx.delay ? ` · ${nx.delay}` : ''}</span> : field.s ? <span className="s">{field.s}</span> : null}
        </div> : null}
        {prefs.showClock ? <time className="d-clock" dateTime={new Date(now).toISOString()} aria-label={`Time at the event: ${formatClock(now, timeZone, prefs.clock)}`}>
          {formatClock(now, timeZone, prefs.clock)}
        </time> : null}
        <div className="d-actions">
          <button type="button" className="icon-btn optional" onClick={refreshNow} aria-label="Refresh now" title="Refresh now"><RefreshIcon /></button>
          <button type="button" className="icon-btn optional" onClick={fullscreen.toggle} aria-pressed={fullscreen.active} aria-label="Full screen" title="Full screen">
            {fullscreen.active ? <ShrinkIcon /> : <ExpandIcon />}
          </button>
          <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-haspopup="dialog" aria-label="Settings" title="Settings"><SettingsIcon /></button>
        </div>
      </header>

      {stale || notice ? (
        <div className="banner" role="status">
          <span>{stale ?? notice}</span>
          {notice && !stale ? <button type="button" className="btn ghost small" onClick={() => setNotice('')}>Dismiss</button> : null}
        </div>
      ) : null}

      <main id="dashboard" className="d-main" tabIndex={-1}>
        <h1 className="sr-only">{team != null ? `Pit display for team ${team}, ${title}, at ${eventName}` : `Pit display for ${eventName}`}</h1>
        {remoteMessage ? (
          <div className="remote-msg" role="status">
            <span>{remoteMessage}</span>
            <button type="button" className="btn ghost small" onClick={() => setRemoteMessage('')}>Clear<span className="sr-only"> message</span></button>
          </div>
        ) : null}
        {!hasData ? (
          <LoadingOrError sources={snapshot.sources} code={code} season={season} changeEventHref={changeEventHref} />
        ) : (
          pager.pages.map((page, p) => (
            // Every page stays mounted so streams and 3D views don't restart on each turn.
            <div className="d-columns" key={p} hidden={p !== pager.page} style={{ gridTemplateColumns: gridFor(widthsOf(prefs, p)) } as CSSProperties}
              aria-label={pager.pages.length > 1 ? `Page ${p + 1} of ${pager.pages.length}` : undefined} role={pager.pages.length > 1 ? 'group' : undefined}>
              {page.map((col, i) => (
                <div className="d-col" key={i}>
                  {col.map(id => <Widget key={id} id={id} ctx={ctx} />)}
                </div>
              ))}
            </div>
          ))
        )}
      </main>

      {prefs.footer !== 'hidden' || !sourcesOk ? <footer className="d-footer">
        {/* All sources fine: one quiet line. Any problem: every source, so it can be fixed (even with the footer hidden). */}
        {sourcesOk && prefs.footer !== 'full' ? null : sourcesOk ? (
          <div className="sources" aria-label="Data sources" title={sourceSummary}>
            <span className="src ok">Live data · updated {formatDuration(now - (newestUpdate ?? now))} ago</span>
            {remote.status === 'ok' ? <span className="src ok">Phone remote on</span> : null}
          </div>
        ) : (
          <div className="sources" aria-label="Data sources">
            <SourceLabel name="FTCScout" status={snapshot.sources.ftcscout} now={now} />
            <SourceLabel name="FTC Events" status={snapshot.sources.ftcEvents} now={now} />
            <SourceLabel name="Nexus" status={nexusStatus} now={now} />
            <SourceLabel name="EPA" status={epaStatus} now={now} />
            {remote.status !== 'off' ? <span className={`src ${remote.status}`}>Phone remote: {remote.status === 'ok' ? 'on' : 'can’t reach the relay'}</span> : null}
            {snapshot.provenance.matches ? <span>Schedule from {snapshot.provenance.matches === 'ftcEvents' ? 'FTC Events' : 'FTCScout'}</span> : null}
          </div>
        )}
        {pager.pages.length > 1 && prefs.footer !== 'hidden' ? (
          <div className="pager" role="group" aria-label="Pages">
            <button type="button" className="btn ghost small" onClick={pager.prev} aria-label="Previous page">‹</button>
            <span className="num">Page {pager.page + 1} of {pager.pages.length}</span>
            <button type="button" className="btn ghost small" onClick={pager.next} aria-label="Next page">›</button>
            {pager.held ? <span className="badge soon">Held for your match</span> : (
              <button type="button" className="btn ghost small" aria-pressed={pager.paused} onClick={() => pager.setPaused(!pager.paused)}>
                {pager.paused ? 'Resume rotating' : 'Pause rotating'}
              </button>
            )}
          </div>
        ) : null}
        {prefs.footer === 'full' ? <span className="where">
          <span>{code} · {seasonLabel(season)} season</span>
          {!demo ? <a href={`https://bigbossg13.github.io/pulsepoint/#season=${season}&event=${encodeURIComponent(code)}`} target="_blank" rel="noopener">On the map ↗</a> : null}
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
      />
    </div>
  )
}
