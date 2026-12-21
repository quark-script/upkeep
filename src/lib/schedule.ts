import { SPLIT } from './data'
import { KEYS, readJSON } from './storage'
import { dayBefore, parseKey } from './date'
import type { DayType, WorkoutType, Session } from './types'

// The planned day type for a date, honouring a manual override if one exists.
// Single source of truth: Today, Workout and the streak maths all read this.
export function dayTypeFor(key: string): DayType {
  return readJSON<DayType | null>(KEYS.dayOverride(key), null) ?? SPLIT[parseKey(key).getDay()]
}

// Same, but never returns REST; used when the user opens a workout on a rest
// day and we still need a sensible set of lifts to show.
export function workoutTypeFor(key: string): WorkoutType {
  const t = dayTypeFor(key)
  return t === 'REST' ? 'PUSH' : t
}

// Days trained in a row, counted back from `today`. A rest day without training
// doesn't break it, and training on one counts. Neither does today break it
// while nothing is logged: the day isn't over yet.
export function calcStreak(sessions: Session[], today: string): number {
  const trained = new Set(sessions.filter(s => s.finishedAt !== null).map(s => s.date))
  const first = [...trained].sort()[0] ?? today
  let streak = 0
  for (let day = today; day >= first; day = dayBefore(day)) {
    if (trained.has(day)) streak++
    else if (day !== today && dayTypeFor(day) !== 'REST') break
  }
  return streak
}

// How many training days the standard split schedules per week (rest excluded).
export const TRAINING_DAYS_PER_WEEK = Object.values(SPLIT).filter(t => t !== 'REST').length
