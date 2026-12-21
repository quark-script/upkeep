import { parseKey } from './date'
import { isLive } from './draft'
import { exerciseById, planFor, planIdsFor } from './library'
import { newId } from './id'
import { prefillFor } from './progression'
import { logUnit } from './stats'
import { KEYS, writeJSON } from './storage'
import type {
  Exercise, ExerciseLog, LiveLog, Session, StoredDraft, WorkoutDraft, WorkoutType,
} from './types'

// A workout from its first set to the saved session. The screen shows a
// `WorkoutDraft` and stores each change; everything that decides what is in it
// lives here.

/** The sessions a workout is compared with: all up to its own day, except itself. */
export function sessionsBefore(w: Pick<WorkoutDraft, 'id' | 'date'>, sessions: Session[]): Session[] {
  return sessions.filter(s => s.finishedAt !== null && s.id !== w.id && s.date <= w.date)
}

function prefill(exercises: Exercise[], before: Session[]): LiveLog {
  return Object.fromEntries(exercises.map(ex => [ex.id, prefillFor(ex, before).sets]))
}

// ─── Opening one ─────────────────────────────────────────────────────────────

export function newWorkout(
  date: string, type: WorkoutType, mode: WorkoutDraft['mode'], sessions: Session[],
): WorkoutDraft {
  const id = newId()
  const now = Date.now()
  const exercises = planFor(type)
  return {
    id, date, type, mode, exercises,
    startedAt: mode === 'live' ? now : null,
    finishedAt: null,
    log: prefill(exercises, sessionsBefore({ id, date }, sessions)),
    note: '', notes: {}, editingId: null, updatedAt: now,
  }
}

/** Begin today's workout. False if it couldn't be saved. */
export function startWorkout(today: string, type: WorkoutType, sessions: Session[]): boolean {
  return writeJSON(KEYS.workoutDraft(today), newWorkout(today, type, 'live', sessions))
}

/** A saved workout, opened to look at or change: its own lifts, not today's plan. */
export function editSession(s: Session): WorkoutDraft {
  const lifts = new Map<string, Exercise>()
  const log: LiveLog = {}
  const notes: Record<string, string> = {}
  for (const e of s.exercises) {
    lifts.set(e.exerciseId, liftAsLogged(e))
    // Old data can hold the same lift twice in one workout. It gets one card
    // with all of its sets.
    const sets = e.sets.map(st => ({ done: st.done, actW: st.weight, actR: st.reps }))
    log[e.exerciseId] = [...(log[e.exerciseId] ?? []), ...sets]
    if (e.note) notes[e.exerciseId] = e.note
  }
  return {
    id: s.id, editingId: s.id, date: s.date, type: s.type, mode: 'manual',
    startedAt: s.startedAt, finishedAt: s.finishedAt,
    exercises: [...lifts.values()], log, note: s.note ?? '', notes, updatedAt: Date.now(),
  }
}

/** The name and unit it was logged with. Both may have changed in Settings since. */
function liftAsLogged(log: ExerciseLog): Exercise {
  return {
    id: log.exerciseId, defaultSets: log.sets.length, defaultReps: '–', category: 'isolation', day: [],
    ...exerciseById(log.exerciseId),
    name: log.name ?? exerciseById(log.exerciseId)?.name ?? log.exerciseId,
    unit: logUnit(log),
  }
}

/** A stored draft as the screen shows it, whichever version of the app saved it. */
export function resumeDraft(d: StoredDraft, today: string): WorkoutDraft {
  // A live workout from an earlier day was never finished: it ended at the last change.
  const left = d.mode === 'live' && d.date !== today
  return {
    id: d.id ?? d.editingId ?? `${d.date}-${d.updatedAt}`,
    date: d.date,
    type: d.type,
    mode: left ? 'manual' : d.mode,
    startedAt: d.startedAt ?? null,
    finishedAt: d.finishedAt ?? (left ? d.updatedAt : null),
    exercises: (d.exercises ?? liftsInOldDraft(d))
      .map(ex => (d.editingId ? ex : exerciseById(ex.id) ?? ex)),
    log: d.log,
    note: d.note ?? '',
    notes: d.notes ?? {},
    editingId: d.editingId ?? null,
    updatedAt: d.updatedAt,
  }
}

function liftsInOldDraft(d: StoredDraft): Exercise[] {
  const known = [
    ...planFor(d.type),
    ...(d.customExercises ?? []),
    ...Object.keys(d.log).map(exerciseById).filter((ex): ex is Exercise => ex !== undefined),
  ]
  return [...new Map(known.map(ex => [ex.id, ex])).values()].filter(ex => d.log[ex.id]?.length)
}

// ─── Changing it ─────────────────────────────────────────────────────────────

/**
 * Switch to another day's plan. Lifts already ticked or added by hand stay, and
 * numbers typed for the rest are kept for switching back. A saved workout keeps
 * its lifts: only what it's called changes.
 */
export function changeType(w: WorkoutDraft, type: WorkoutType, sessions: Session[]): WorkoutDraft {
  if (w.editingId) return { ...w, type }
  const plan = planFor(type)
  const had = new Set(planIdsFor(w.type))
  const kept = w.exercises.filter(ex =>
    !plan.some(p => p.id === ex.id) && (!had.has(ex.id) || w.log[ex.id]?.some(s => s.done)))
  const exercises = [...plan, ...kept]
  return { ...w, type, exercises, log: { ...prefill(exercises, sessionsBefore(w, sessions)), ...w.log } }
}

/** The next lift after `id` with sets left to do, coming back round to any passed over. */
export function nextLift(w: WorkoutDraft, id: string | null): string | null {
  const at = w.exercises.findIndex(ex => ex.id === id)
  const order = [...w.exercises.slice(at + 1), ...w.exercises.slice(0, Math.max(at, 0))]
  return order.find(ex => w.log[ex.id]?.some(s => !s.done))?.id ?? null
}

// ─── Saving it ───────────────────────────────────────────────────────────────

/** The session a workout is saved as. An edit never moves when it happened. */
export function toSession(w: WorkoutDraft, sessions: Session[], now = Date.now()): Session {
  const saved = sessions.find(s => s.id === w.editingId)
  const expected = saved ? saved.exercises.map(e => e.exerciseId) : planIdsFor(w.type)
  const noon = parseKey(w.date).setHours(12)
  const { startedAt, finishedAt } = saved ?? w

  return {
    id: w.id,
    date: w.date,
    type: w.type,
    startedAt: startedAt ?? noon,
    // One left open for hours before it's finished ended at its last change.
    finishedAt: finishedAt ?? (w.mode === 'manual' ? noon : isLive(w, now) ? now : w.updatedAt),
    note: w.note.trim() || undefined,
    exercises: w.exercises.flatMap(ex => {
      const sets = (w.log[ex.id] ?? []).map(s => ({ weight: s.actW, reps: s.actR, done: s.done }))
      const skipped = !sets.some(s => s.done)
      const note = w.notes[ex.id]?.trim() || undefined
      // Added by hand and never done: not a lift that was skipped, just a wrong tap.
      if (skipped && !note && !expected.includes(ex.id)) return []
      return [{ exerciseId: ex.id, name: ex.name, unit: ex.unit ?? 'kg', sets, skipped, note }]
    }),
  }
}
