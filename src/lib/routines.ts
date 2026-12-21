import { addDays, differenceInCalendarDays, format } from 'date-fns'
import { dateKey, parseKey } from './date'
import type { DaySlot, Medicine, Schedule, SkinStep } from './types'

/** A medicine or a skincare step: due on a schedule, from the day it started. */
type Routine = Medicine | SkinStep

/** What was ticked on one day, by id. */
export type Ticks = Record<string, boolean>

// ─── What is due when ────────────────────────────────────────────────────────

/** Does the schedule fall on this day? "As needed" never does. */
function fallsOn(schedule: Schedule, key: string): boolean {
  switch (schedule.kind) {
    case 'daily':
      return true
    case 'weekly':
      return schedule.days.includes(parseKey(key).getDay())
    case 'interval': {
      const since = differenceInCalendarDays(parseKey(key), parseKey(schedule.anchor))
      return since >= 0 && since % Math.max(1, schedule.everyDays) === 0
    }
    case 'asNeeded':
      return false
  }
}

/** Is it expected on this day? The one rule for due, missed and taken, on every screen and export. */
export function isDue(item: Routine, key: string): boolean {
  return item.active && !(item.startedOn && key < item.startedOn) && fallsOn(item.schedule, key)
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function scheduleLabel(schedule: Schedule): string {
  switch (schedule.kind) {
    case 'daily':
      return 'Every day'
    case 'weekly': {
      const days = [...schedule.days].sort((a, b) => a - b)
      if (days.length === 0) return 'Weekly'
      if (days.length === 7) return 'Every day'
      return `Every ${days.map(d => WEEKDAYS[d]).join(', ')}`
    }
    case 'interval':
      return schedule.everyDays === 1 ? 'Every day' : `Every ${schedule.everyDays} days`
    case 'asNeeded':
      return 'As needed'
  }
}

/** How often it's due, or the next day it is if that isn't this one: "Next Mon 18 Aug". */
export function whenLabel(item: Routine, key: string): string {
  if (!isDue(item, key) && item.schedule.kind !== 'asNeeded') {
    for (let i = 1; i <= 366; i++) {
      const day = addDays(parseKey(key), i)
      if (isDue(item, dateKey(day))) return `Next ${format(day, 'EEE d MMM')}`
    }
  }
  return scheduleLabel(item.schedule)
}

// ─── What was done ───────────────────────────────────────────────────────────

/**
 * How often items were ticked out of how often they were due over some days.
 * What's still open today isn't missed yet, so it doesn't count.
 */
export function adherence(
  items: Routine[], ticks: (key: string) => Ticks, days: string[], today: string,
): { done: number; due: number } {
  let done = 0, due = 0
  for (const key of days) {
    const ticked = ticks(key)
    for (const item of items) {
      if (!isDue(item, key) || (key === today && !ticked[item.id])) continue
      due++
      if (ticked[item.id]) done++
    }
  }
  return { done, due }
}

/**
 * One day in a few characters: "2/3" of what was due, and "2/2 +1" with an
 * extra, like an as-needed dose. Null when nothing was ticked.
 */
export function dayTally(items: Routine[], ticked: Ticks, key: string): string | null {
  const all = Object.values(ticked).filter(Boolean).length
  if (all === 0) return null
  const due = items.filter(item => isDue(item, key))
  if (due.length === 0) return String(all)
  const done = due.filter(item => ticked[item.id]).length
  return `${done}/${due.length}${all > done ? ` +${all - done}` : ''}`
}

// ─── Medicine times ──────────────────────────────────────────────────────────

/** Through the day. */
export const SLOTS: { key: DaySlot; label: string }[] = [
  { key: 'morning',   label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening',   label: 'Evening' },
  { key: 'night',     label: 'Night' },
  { key: 'anytime',   label: 'Anytime' },
]

export function bySlot(meds: Medicine[]): Medicine[] {
  const at = (m: Medicine) => SLOTS.findIndex(s => s.key === m.slot)
  return [...meds].sort((a, b) => at(a) - at(b))
}

// ─── Skincare order ──────────────────────────────────────────────────────────

export function inOrder(steps: SkinStep[]): SkinStep[] {
  return [...steps].sort((a, b) => a.order - b.order)
}

/** Put a step, new or changed, after another one (or first) and renumber its routine. */
export function placeStep(steps: SkinStep[], step: SkinStep, after: string | undefined): SkinStep[] {
  const others = steps.filter(s => s.id !== step.id)
  const routine = inOrder(others.filter(s => s.routine === step.routine))
  routine.splice(routine.findIndex(s => s.id === after) + 1, 0, step)
  return [
    ...others.filter(s => s.routine !== step.routine),
    ...routine.map((s, i) => ({ ...s, order: i + 1 })),
  ]
}
