import { lastDays } from './date'
import type { MeasurementEntry } from './types'

// An entry has a place for every number, and holds 0 for one that wasn't
// measured that day. Read them through here: at face value those zeros put a dip
// in every chart and add 39 inches to a chest measured for the first time.

const BODY_KEYS = ['weight', 'bodyFat', 'muscleMass', 'bmi', 'bmr'] as const
export const TAPE_KEYS = [
  'neck', 'shoulder', 'chest', 'biceps', 'forearm', 'upperAbdomen', 'lowerAbdomen', 'waist', 'hips', 'thigh', 'calf',
] as const

type BodyKey = typeof BODY_KEYS[number]
type TapeKey = typeof TAPE_KEYS[number]
export type MeasureKey = BodyKey | TapeKey

/** What the app asks for. Older imports can hold the rest. */
export const BODY_FIELDS: { key: MeasureKey; label: string }[] = [
  { key: 'weight',     label: 'Weight · kg' },
  { key: 'bodyFat',    label: 'Body fat · %' },
  { key: 'muscleMass', label: 'Muscle · kg' },
]
export const TAPE_FIELDS: { key: MeasureKey; label: string }[] = [
  { key: 'chest',    label: 'Chest' },
  { key: 'shoulder', label: 'Shoulders' },
  { key: 'biceps',   label: 'Arms' },
  { key: 'waist',    label: 'Waist' },
  { key: 'thigh',    label: 'Thighs' },
  { key: 'calf',     label: 'Calves' },
]

export function byDate(ms: MeasurementEntry[]): MeasurementEntry[] {
  return [...ms].sort((a, b) => a.date.localeCompare(b.date))
}

/** One number of an entry, or null if it wasn't measured. */
export function reading(m: MeasurementEntry, key: MeasureKey): number | null {
  const value = m.measurements?.[key as TapeKey] ?? m[key as BodyKey]
  return value > 0 ? value : null
}

/** Every time a number was measured, oldest first. */
export function readings(ms: MeasurementEntry[], key: MeasureKey): number[] {
  return byDate(ms).flatMap(m => reading(m, key) ?? [])
}

/**
 * The average weight of the week up to a date, or the last one before that. A body holds more
 * water on some days than on others, so its trend shows in the average and not in one morning.
 */
export function weightTrend(ms: MeasurementEntry[], date: string): number | null {
  const upTo = ms.filter(m => m.date <= date)
  const week = readings(upTo.filter(m => m.date >= lastDays(date, 7)[6]), 'weight')
  if (week.length > 0) return week.reduce((a, kg) => a + kg, 0) / week.length
  return readings(upTo, 'weight').at(-1) ?? null
}

/** From the first reading to the latest. Null until there are two. */
export function change(values: number[]): number | null {
  return values.length > 1 ? values.at(-1)! - values[0] : null
}

/** A day's entry with these numbers in it, keeping the others it already had. */
export function withReadings(
  date: string, values: Partial<Record<MeasureKey, number>>, saved?: MeasurementEntry,
): MeasurementEntry {
  const pick = <K extends MeasureKey>(keys: readonly K[]) =>
    Object.fromEntries(keys.map(k => [k, values[k] ?? (saved && reading(saved, k)) ?? 0])) as Record<K, number>
  return { date, ...pick(BODY_KEYS), measurements: pick(TAPE_KEYS) }
}

/** The entries with this one in place of what its day had. */
export function putEntry(ms: MeasurementEntry[], entry: MeasurementEntry): MeasurementEntry[] {
  return byDate([...ms.filter(m => m.date !== entry.date), entry])
}
