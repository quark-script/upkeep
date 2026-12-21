import { beforeEach, describe, expect, it, vi } from 'vitest'
import { changeType, editSession, newWorkout, nextLift, resumeDraft, sessionsBefore, toSession } from './workout'
import { planFor, setPlan, setPrefs } from './library'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { ExerciseLog, Session, SetEntry, StoredDraft, WorkoutDraft } from './types'

const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime()
const done = (weight: number, reps: number): SetEntry => ({ weight, reps, done: true })

function session(id: string, date: string, exercises: ExerciseLog[], patch: Partial<Session> = {}): Session {
  return { id, date, type: 'PUSH', startedAt: at(date, '18:00'), finishedAt: at(date, '19:00'), exercises, ...patch }
}

/** The workout with every set of one lift ticked. */
function tick(w: WorkoutDraft, id: string): WorkoutDraft {
  return { ...w, log: { ...w.log, [id]: w.log[id].map(s => ({ ...s, done: true })) } }
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

describe('a new workout', () => {
  it('starts from the numbers of the last session up to its own day', () => {
    const sessions = [
      session('a', '2026-03-02', [{ exerciseId: 'bench-press', sets: [done(60, 8)] }]),
      session('b', '2026-03-09', [{ exerciseId: 'bench-press', sets: [done(65, 8)] }]),
    ]
    const w = newWorkout('2026-03-05', 'PUSH', 'manual', sessions)
    expect(w.log['bench-press'][0]).toEqual({ done: false, actW: 60, actR: 8 })
  })

  it('saves planned lifts that were not done as skipped, and drops wrong taps', () => {
    setPlan('PUSH', ['bench-press', 'dips'])
    let w = tick(newWorkout('2026-03-05', 'PUSH', 'live', []), 'bench-press')
    w = { ...w, exercises: [...w.exercises, ...planFor('LEGS').slice(0, 1)] }
    const saved = toSession(w, [])
    expect(saved.exercises.map(e => [e.exerciseId, e.skipped])).toEqual([['bench-press', false], ['dips', true]])
  })

  it('ends now, or at the last change when it was left open for hours', () => {
    const start = at('2026-03-05', '18:00')
    const w = { ...newWorkout('2026-03-05', 'PUSH', 'live', []), startedAt: start, updatedAt: at('2026-03-05', '19:00') }
    const finish = (time: string) => toSession(w, [], at('2026-03-05', time)).finishedAt
    expect(finish('19:05')).toBe(at('2026-03-05', '19:05'))
    expect(finish('23:30')).toBe(at('2026-03-05', '19:00'))
  })
})

describe('editing a saved workout', () => {
  const saved = session('a', '2026-03-02', [
    { exerciseId: 'bench-press', name: 'Bench', unit: 'kg', sets: [done(60, 8), done(60, 7)], skipped: false },
    { exerciseId: 'dips', name: 'Dips', unit: 'bodyweight', sets: [{ weight: 0, reps: 8, done: false }], skipped: true },
  ], { note: 'Felt good' })

  it('changes nothing when nothing was changed', () => {
    expect(toSession(editSession(saved), [saved])).toEqual(saved)
  })

  it('keeps its times, and the lift as it was logged, whatever Settings says now', () => {
    setPrefs('bench-press', { unit: 'time' })
    setPlan('PUSH', ['ohp'])
    const w = resumeDraft({ ...editSession(saved), updatedAt: Date.now() }, '2026-03-09')
    const after = toSession({ ...w, note: '' }, [saved])
    expect(after.startedAt).toBe(saved.startedAt)
    expect(after.finishedAt).toBe(saved.finishedAt)
    expect(after.exercises).toEqual(saved.exercises)
  })

  it('stays the same workout with the same lifts under another type', () => {
    const w = changeType(editSession(saved), 'LEGS', [saved])
    expect(toSession(w, [saved])).toEqual({ ...saved, type: 'LEGS' })
  })

  it('is not compared with itself or with what came later', () => {
    const later = session('b', '2026-03-09', [])
    const earlier = session('c', '2026-02-26', [])
    expect(sessionsBefore(editSession(saved), [saved, later, earlier])).toEqual([earlier])
  })

  it('puts a lift that was logged twice on one card with all its sets', () => {
    const twice = session('a', '2026-03-02', [
      { exerciseId: 'dips', sets: [done(0, 8)] }, { exerciseId: 'dips', sets: [done(0, 6)] },
    ])
    expect(toSession(editSession(twice), [twice]).exercises.map(e => e.sets.length)).toEqual([2])
  })
})

describe('a stored draft', () => {
  const old: StoredDraft & { activeId: string } = {
    date: '2026-03-05', type: 'PUSH', mode: 'live', startedAt: at('2026-03-05', '18:00'),
    customExercises: planFor('LEGS').slice(0, 1), activeId: 'dips', editingId: null,
    log: { 'bench-press': [{ done: true, actW: 60, actR: 8 }], squat: [{ done: true, actW: 80, actR: 8 }], ohp: [{ done: true, actW: 30, actR: 8 }] },
    updatedAt: at('2026-03-05', '19:00'),
  }

  it('from an older version opens with every lift it had, and no others', () => {
    setPlan('PUSH', ['bench-press', 'dips'])
    const w = resumeDraft(old, '2026-03-05')
    expect(w.exercises.map(e => e.id)).toEqual(['bench-press', 'squat', 'ohp'])
    expect(w.mode).toBe('live')
    expect(resumeDraft(old, '2026-03-05').id).toBe(w.id)
  })

  it('left unfinished on an earlier day ended at its last change', () => {
    const w = resumeDraft(old, '2026-03-07')
    expect(w.mode).toBe('manual')
    const saved = toSession({ ...w, updatedAt: at('2026-03-07', '09:00') }, [])
    expect([saved.startedAt, saved.finishedAt]).toEqual([old.startedAt, old.updatedAt])
  })
})

describe('changing the type of a new workout', () => {
  it('keeps lifts that were ticked, and typed numbers for switching back', () => {
    setPlan('PUSH', ['bench-press', 'dips'])
    setPlan('LEGS', ['squat'])
    let w = tick(newWorkout('2026-03-05', 'PUSH', 'manual', []), 'bench-press')
    w = { ...w, log: { ...w.log, dips: [{ done: false, actW: 5, actR: 12 }] } }

    w = changeType(w, 'LEGS', [])
    expect(w.exercises.map(e => e.id)).toEqual(['squat', 'bench-press'])
    w = changeType(w, 'PUSH', [])
    expect(w.exercises.map(e => e.id)).toEqual(['bench-press', 'dips'])
    expect(w.log.dips).toEqual([{ done: false, actW: 5, actR: 12 }])
  })
})

describe('the next lift', () => {
  it('passes finished ones and comes back to one passed over', () => {
    setPlan('PUSH', ['bench-press', 'dips', 'ohp'])
    let w = tick(newWorkout('2026-03-05', 'PUSH', 'live', []), 'dips')
    expect(nextLift(w, null)).toBe('bench-press')
    expect(nextLift(w, 'bench-press')).toBe('ohp')
    expect(nextLift(w, 'ohp')).toBe('bench-press')
    w = tick(w, 'bench-press')
    expect(nextLift(w, 'ohp')).toBeNull()
  })
})
