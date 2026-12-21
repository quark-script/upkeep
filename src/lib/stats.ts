import { exerciseById } from './library'
import { KEYS, readJSON } from './storage'
import type { Session, SetEntry, ExerciseLog, LoadUnit, MeasurementEntry } from './types'

// ─── What was logged ─────────────────────────────────────────────────────────

// Resolved per call rather than cached at import time: a module-level map built
// from the seed catalog can never see a custom lift, so every bodyweight custom
// resolved to 'kg' and recorded a fake load.
export function unitFor(exerciseId: string): LoadUnit {
  return exerciseById(exerciseId)?.unit ?? 'kg'
}

// Prefer the unit captured at log time (survives library edits & custom lifts).
export function logUnit(log: ExerciseLog): LoadUnit {
  return log.unit ?? unitFor(log.exerciseId)
}

// The same for the name. The raw id is a last resort, for lifts logged before
// names were stored.
export function exerciseName(log: ExerciseLog): string {
  return log.name ?? exerciseById(log.exerciseId)?.name ?? log.exerciseId
}

/** Finished sessions, oldest first. */
export function finished(sessions: Session[]): Session[] {
  return sessions.filter(s => s.finishedAt !== null).sort((a, b) => a.startedAt - b.startedAt)
}

// ─── Body weight ─────────────────────────────────────────────────────────────

// The most recent measurement, or null when none has been recorded.
// Reads storage directly so every call site agrees without prop-drilling.
function latestMeasurement(): MeasurementEntry | null {
  const ms = readJSON<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])
  return [...ms].sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null
}

// Latest logged body weight, used to give bodyweight lifts a real load figure.
export function latestBodyWeightKg(): number {
  return latestMeasurement()?.weight ?? 0
}

/** BMR from the most recent measurement, or 0 when none has been recorded. */
export function latestBmr(): number {
  return latestMeasurement()?.bmr ?? 0
}

// ─── Volume ──────────────────────────────────────────────────────────────────

// Load moved by one set, in kg.
//  · kg         → weight × reps
//  · bodyweight → (body weight + added weight) × reps
//  · time       → 0 (a hold moves no external load)
export function setVolume(set: SetEntry, unit: LoadUnit, bodyWeightKg: number): number {
  if (unit === 'time') return 0
  const load = unit === 'bodyweight' ? bodyWeightKg + set.weight : set.weight
  return load * set.reps
}

/** Minutes a session took. Zero when its times were never recorded. */
export function sessionMinutes(s: Session): number {
  return Math.round(((s.finishedAt ?? s.startedAt) - s.startedAt) / 60_000)
}

export function sessionVolume(s: Session, bodyWeightKg = latestBodyWeightKg()): number {
  return s.exercises.reduce(
    (acc, ex) =>
      acc + ex.sets.filter(st => st.done)
        .reduce((a, st) => a + setVolume(st, logUnit(ex), bodyWeightKg), 0),
    0,
  )
}

// ─── Strength ────────────────────────────────────────────────────────────────

// Epley estimated 1-rep max. Timed holds have no meaningful 1RM.
export function e1rm(set: SetEntry, unit: LoadUnit, bodyWeightKg: number): number | null {
  if (unit === 'time') return null
  const load = unit === 'bodyweight' ? bodyWeightKg + set.weight : set.weight
  if (load <= 0 || set.reps <= 0) return null
  return load * (1 + set.reps / 30)
}

// Best estimated 1RM an exercise log reached across its completed sets.
export function bestE1RM(ex: ExerciseLog, bodyWeightKg = latestBodyWeightKg()): number | null {
  const unit = logUnit(ex)
  const vals = ex.sets
    .filter(st => st.done)
    .map(st => e1rm(st, unit, bodyWeightKg))
    .filter((v): v is number => v != null)
  return vals.length ? Math.max(...vals) : null
}

// Is `a` the better set? Heavier wins; at equal load, more reps wins, which is
// the only thing that separates timed holds and unloaded bodyweight sets, where
// every set carries the same weight.
export function isBetterSet(a: SetEntry, b: SetEntry): boolean {
  return a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps)
}

// The heaviest completed set, the one a lifter thinks of as "today's top set".
export function topSet(ex: ExerciseLog): SetEntry | null {
  const done = ex.sets.filter(st => st.done)
  if (done.length === 0) return null
  return done.reduce((best, st) => (isBetterSet(st, best) ? st : best))
}

// ─── Personal records ────────────────────────────────────────────────────────

export interface PREvent {
  session: Session
  log: ExerciseLog
  /** Estimated 1RM in kg, or seconds for a hold. */
  value: number
}

/**
 * Every personal record, oldest first. This is the only rule for what counts as
 * one: a lift beating its own best so far. The first time a lift is logged only
 * sets that best, and less than half a kilo is rounding, not a record.
 *
 * `best` holds the best of each lift, and is kept up to date on the way. Pass
 * one in to carry on from it.
 */
export function prEvents(sessions: Session[], best = new Map<string, number>()): PREvent[] {
  const bodyWeight = latestBodyWeightKg()
  const events: PREvent[] = []
  for (const session of finished(sessions)) {
    for (const log of session.exercises) {
      const value = liftScore(log, bodyWeight)
      if (value === null) continue
      const key = `${log.exerciseId} ${logUnit(log)}`
      const before = best.get(key)
      if (before !== undefined && value <= before + 0.5) continue
      best.set(key, value)
      if (before !== undefined) events.push({ session, log, value })
    }
  }
  return events
}

/** How good a lift was in one session: its best estimated 1RM, or its longest hold in seconds. */
export function liftScore(log: ExerciseLog, bodyWeightKg = latestBodyWeightKg()): number | null {
  return logUnit(log) === 'time' ? topSet(log)?.reps ?? null : bestE1RM(log, bodyWeightKg)
}

// ─── Formatting ──────────────────────────────────────────────────────────────

/** A lift's score: "82 kg", or "45s" for a hold. */
export function formatScore(value: number, unit: LoadUnit): string {
  return unit === 'time' ? `${value}s` : `${Math.round(value)} kg`
}

// How a set reads to a human: "62.5 kg × 8", "BW+10 × 8", "45s".
export function formatSet(set: SetEntry, unit: LoadUnit): string {
  if (unit === 'time') return `${set.reps}s`
  if (unit === 'bodyweight') return `${set.weight > 0 ? `BW+${set.weight}` : 'BW'} × ${set.reps}`
  return `${set.weight} kg × ${set.reps}`
}
