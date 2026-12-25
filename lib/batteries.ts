// Battery tracker. The battery names live in the settings (they travel in share
// links); each battery's status changes all day, so it is kept on this device
// only, keyed by team and battery name.
import { useCallback, useEffect, useState } from 'react'

export const BATTERY_STATUSES = ['charged', 'charging', 'robot', 'resting', 'check'] as const
export type BatteryStatus = (typeof BATTERY_STATUSES)[number]
export const MAX_BATTERIES = 12

export const BATTERY_LABEL: Record<BatteryStatus, string> = {
  charged: 'Charged',
  charging: 'Charging',
  robot: 'In the robot',
  resting: 'Cooling down',
  check: 'Needs a check',
}

export interface BatteryEntry {
  status: BatteryStatus
  /** When it entered this status (epoch ms). */
  since: number
}
export type BatteryLog = Record<string, BatteryEntry>

export interface Battery extends BatteryEntry {
  name: string
  /** Charging for at least the expected charge time. */
  probablyFull: boolean
  /** The charged battery that has waited longest: the one to use next. */
  next: boolean
  /** False until someone sets its status (so there's no "since" to show). */
  known: boolean
}

export const batteryKey = (team: number | null) => `pulsedash:batteries:${team ?? 'event'}`
export const BATTERIES_CHANGED = 'pulsedash:batteries-changed'

export function readLog(raw: string | null): BatteryLog {
  const out: BatteryLog = {}
  try {
    const v = JSON.parse(raw ?? '{}')
    if (!v || typeof v !== 'object') return out
    for (const [name, e] of Object.entries(v as Record<string, unknown>)) {
      const r = e as Partial<BatteryEntry> | null
      if (r && (BATTERY_STATUSES as readonly unknown[]).includes(r.status) && Number.isFinite(r.since)) out[name] = { status: r.status!, since: r.since! }
    }
  } catch { /* start fresh */ }
  return out
}

/** Every named battery with its status; batteries not seen before start as charged, from `now`. */
export function batteriesOf(names: string[], log: BatteryLog, now: number, chargeMinutes: number): Battery[] {
  const list = names.map(name => {
    const e = log[name] ?? { status: 'charged' as const, since: now }
    return { name, ...e, known: name in log, probablyFull: e.status === 'charging' && now - e.since >= chargeMinutes * 60_000, next: false }
  })
  const charged = list.filter(b => b.status === 'charged').sort((a, b) => a.since - b.since)
  if (charged.length) charged[0].next = true
  return list
}

/** How many batteries are in each status, in status order, leaving out empty ones. */
export function summarize(list: Battery[]): [BatteryStatus, number][] {
  return BATTERY_STATUSES.map(s => [s, list.filter(b => b.status === s).length] as [BatteryStatus, number]).filter(([, n]) => n > 0)
}

/** This device's battery statuses for a team, kept in step across the widget, the remote and other tabs. */
export function useBatteryLog(team: number | null) {
  const [log, setLog] = useState<BatteryLog>({})
  useEffect(() => {
    const read = () => {
      try { setLog(readLog(localStorage.getItem(batteryKey(team)))) } catch { setLog({}) }
    }
    read()
    window.addEventListener(BATTERIES_CHANGED, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(BATTERIES_CHANGED, read)
      window.removeEventListener('storage', read)
    }
  }, [team])
  const setStatus = useCallback((name: string, status: BatteryStatus) => setBatteryStatus(team, name, status), [team])
  return { log, setStatus }
}

export function setBatteryStatus(team: number | null, name: string, status: BatteryStatus, now = Date.now()) {
  try {
    const log = readLog(localStorage.getItem(batteryKey(team)))
    if (log[name]?.status === status) return
    log[name] = { status, since: now }
    localStorage.setItem(batteryKey(team), JSON.stringify(log))
  } catch { /* storage blocked: nothing to keep */ }
  window.dispatchEvent(new Event(BATTERIES_CHANGED))
}
