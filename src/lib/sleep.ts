import type { SleepEntry } from './types'

// Times are hours of the day with no date: 22.5 is 10:30 PM, 0.5 is half past
// midnight. Comparing or averaging them has to work across midnight, so do it
// with the functions here, never with < or a plain average.

/** Used until another one is set. */
export const DEFAULT_BEDTIME = 22.5

/** Any longer in bed and one of the two times must be wrong. */
const LONGEST_NIGHT_H = 16

/** Hours from one time of day to another, the short way round. Negative when `to` is earlier. */
export function hoursBetween(from: number, to: number): number {
  return ((to - from + 36) % 24) - 12
}

/**
 * Hours in bed for one night, or null when it can't be told: a time is missing,
 * or they can't be from the same night, like a wake-up logged in the evening.
 */
export function sleepDurationH({ bed, awake }: SleepEntry): number | null {
  if (bed == null || awake == null) return null
  const hours = Math.round(((awake - bed + 48) % 24) * 10) / 10
  return hours > 0 && hours <= LONGEST_NIGHT_H ? hours : null
}

/** How a bedtime compares with the target. A quarter of an hour late is still on time. */
export function bedtimeStatus(bed: number, target: number): 'on time' | 'late' | 'very late' {
  const late = hoursBetween(target, bed)
  return late <= 0.25 ? 'on time' : late <= 1 ? 'late' : 'very late'
}

/** The average time of day, or null without any. 11:30 PM and 12:30 AM average to midnight. */
export function averageTime(times: number[]): number | null {
  if (times.length === 0) return null
  const off = times.reduce((sum, t) => sum + hoursBetween(times[0], t), 0) / times.length
  return (times[0] + off + 24) % 24
}

// ─── Reading and writing them ────────────────────────────────────────────────

const parts = (time: number) => {
  const minutes = Math.round(time * 60) % (24 * 60)
  return { h: Math.floor(minutes / 60), mm: String(minutes % 60).padStart(2, '0') }
}

/** "10:30 PM" */
export function formatTime(time: number): string {
  const { h, mm } = parts(time)
  return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`
}

/** "22:30", the form a time field uses. */
export function toHHMM(time: number): string {
  const { h, mm } = parts(time)
  return `${String(h).padStart(2, '0')}:${mm}`
}

export function fromHHMM(text: string): number | undefined {
  const [, h, mm] = text.match(/^([01]?\d|2[0-3]):([0-5]\d)$/) ?? []
  return h === undefined ? undefined : Number(h) + Number(mm) / 60
}
