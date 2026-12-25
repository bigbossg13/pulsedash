// Pit schedule: judging, inspection and other appointments a team enters
// themselves. Times are wall-clock times at the event, so they stay right
// wherever the display's clock is set.
import { dateInZone, parseEventTime } from './time'
import type { PitItem, PitKind } from './settings'

export const PIT_KIND_LABEL: Record<PitKind, string> = {
  judging: 'Judging',
  inspection: 'Inspection',
  practice: 'Practice field',
  photo: 'Team photo',
  meeting: 'Team meeting',
  other: 'Appointment',
}

export interface PitSlot {
  item: PitItem
  title: string
  start: number
  end: number
  state: 'done' | 'now' | 'soon' | 'later'
}

const DAY = 86_400_000

/** Days of the event (YYYY-MM-DD), or today when the event dates aren't known. */
export function eventDays(start: string | null, end: string | null, now: number, timeZone: string | null): string[] {
  const today = dateInZone(now, timeZone)
  if (!start) return [today]
  const days: string[] = []
  const from = Date.parse(`${start}T00:00:00Z`)
  const to = Date.parse(`${end ?? start}T00:00:00Z`)
  if (!Number.isFinite(from) || !Number.isFinite(to)) return [today]
  for (let t = from; t <= to && days.length < 7; t += DAY) days.push(new Date(t).toISOString().slice(0, 10))
  return days
}

/**
 * Every appointment on the event's days, in time order. An item without a day
 * repeats on each day. `remindMinutes` before the start, an item is "soon".
 */
export function pitSlots(items: PitItem[], days: string[], now: number, timeZone: string | null, remindMinutes: number): PitSlot[] {
  const slots: PitSlot[] = []
  for (const item of items) {
    for (const day of item.day ? [item.day] : days) {
      const start = parseEventTime(`${day}T${item.time}`, timeZone)
      if (start == null) continue
      const end = start + Math.max(item.minutes, 1) * 60_000
      const state = now >= end ? 'done' : now >= start ? 'now' : start - now <= remindMinutes * 60_000 ? 'soon' : 'later'
      slots.push({ item, title: item.label || PIT_KIND_LABEL[item.kind], start, end, state })
    }
  }
  return slots.sort((a, b) => a.start - b.start)
}

/** The appointment to tell the pit about right now: one in progress, else one starting soon. */
export function pitAlert(slots: PitSlot[]): PitSlot | null {
  return slots.find(s => s.state === 'now') ?? slots.find(s => s.state === 'soon') ?? null
}
