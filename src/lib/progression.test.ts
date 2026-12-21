import { beforeEach, describe, expect, it, vi } from 'vitest'
import { overshooting, prefillFor, stalledLift, suggestedRange } from './progression'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { Exercise, Session, SetEntry } from './types'

const press: Exercise = {
  id: 'press', name: 'Press', defaultSets: 3, defaultReps: '8–10', category: 'compound', day: ['PUSH'],
}
const sets = (weight: number, reps: number, done = true): SetEntry[] =>
  Array.from({ length: 3 }, () => ({ weight, reps, done }))

function session(day: number, logged: SetEntry[]): Session {
  return {
    id: `s${day}`, date: `2026-03-0${day}`, type: 'PUSH', startedAt: day * 1000, finishedAt: day * 1000 + 1,
    exercises: [{ exerciseId: 'press', unit: 'kg', sets: logged, skipped: logged.every(s => !s.done) }],
  }
}

describe('filling in a lift', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('has nothing to compare with the first time', () => {
    expect(prefillFor(press, [])).toMatchObject({ last: null, bump: null })
  })

  it('offers more weight after two sessions at the top of the range', () => {
    const twice = [session(1, sets(60, 10)), session(2, sets(60, 10))]
    expect(prefillFor(press, twice.slice(0, 1)).bump).toBeNull()
    expect(prefillFor(press, twice).bump).toMatchObject({ from: 60, to: 62.5 })
    expect(prefillFor(press, twice).sets[0]).toEqual({ done: false, actW: 60, actR: 10 })
  })

  it('still offers it when the lift was skipped in between', () => {
    const skipped = [session(1, sets(60, 10)), session(2, sets(60, 10)), session(3, sets(60, 10, false))]
    expect(prefillFor(press, skipped).bump).toMatchObject({ to: 62.5 })
    expect(prefillFor(press, skipped).last).toMatchObject({ weight: 60, reps: 10 })
  })

  it('goes up by the step set for the lift', () => {
    const twice = [session(1, sets(60, 10)), session(2, sets(60, 10))]
    expect(prefillFor({ ...press, step: 5 }, twice).bump).toMatchObject({ to: 65 })
  })
})

describe('a stalled lift', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))
  const bench = { ...press, id: 'bench-press' }
  const history = (...tops: SetEntry[][]) => tops.map((s, i) => {
    const one = session(i + 1, s)
    return { ...one, exercises: [{ ...one.exercises[0], exerciseId: 'bench-press' }] }
  })

  it('is one with no better top set in three sessions', () => {
    const stuck = history(sets(60, 8), sets(60, 8), sets(57.5, 8))
    expect(stalledLift([bench], stuck)).toMatchObject({ at: { weight: 60, reps: 8 }, bump: null })
    expect(stalledLift([bench], stuck.slice(1))).toBeNull()
  })

  it('is not one that gained reps, or whose sets were never done', () => {
    expect(stalledLift([bench], history(sets(60, 8), sets(60, 8), sets(60, 9)))).toBeNull()
    expect(stalledLift([bench], history(sets(60, 8), sets(60, 8), sets(60, 8, false)))).toBeNull()
  })

  it('says when more weight is what it needs', () => {
    expect(stalledLift([bench], history(sets(60, 10), sets(60, 10), sets(60, 10))))
      .toMatchObject({ bump: { to: 62.5 } })
  })
})

it('suggests the range a lift is really done in, counted the same way', () => {
  vi.stubGlobal('localStorage', memoryStorage())
  const past = [1, 2, 3].map(day => session(day, sets(60, 75)))
  expect(overshooting(press, past)).toBe(true)
  expect(suggestedRange(press, past)).toBe('75–77')
  expect(suggestedRange({ ...press, defaultReps: '30–60s' }, past)).toBe('75–105s')
  expect(suggestedRange({ ...press, defaultReps: '10–12 ea' }, past)).toBe('75–77 ea')
})
