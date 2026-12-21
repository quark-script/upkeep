import { lastDays, todayKey } from './date'
import { DAY_PREFIXES, KEYS, readJSON } from './storage'
import type { WorkoutDraft } from './types'

// A workout in progress is saved under the day it began, so a reload never
// loses a set. These answer whether there is one, and whether it's still going.

/** A live workout with no change for this long is over, even if nobody finished it. */
const LIVE_FOR_MS = 2 * 60 * 60 * 1000

export function readDraft(date: string): WorkoutDraft | null {
  const draft = readJSON<WorkoutDraft | null>(KEYS.workoutDraft(date), null)
  return draft?.log ? draft : null
}

export function isLive(draft: Pick<WorkoutDraft, 'mode' | 'updatedAt'> | null, now = Date.now()): boolean {
  return draft?.mode === 'live' && now - draft.updatedAt < LIVE_FOR_MS
}

/** The day being lived: today, or yesterday while a workout begun then is still going. */
export function currentDay(): string {
  const today = todayKey()
  const yesterday = lastDays(today, 2)[1]
  return isLive(readDraft(yesterday)) ? yesterday : today
}

export function doneSets(draft: Pick<WorkoutDraft, 'log'>): number {
  return Object.values(draft.log).flat().filter(s => s.done).length
}

/** The latest workout from before `today` that has sets logged but was never finished. */
export function unfinishedDraft(today: string): WorkoutDraft | null {
  return Object.keys(localStorage)
    .filter(k => k.startsWith(DAY_PREFIXES.draft))
    .map(k => k.slice(DAY_PREFIXES.draft.length))
    .filter(date => date < today)
    .sort()
    .reverse()
    .map(readDraft)
    .find(d => d !== null && !d.editingId && doneSets(d) > 0) ?? null
}
