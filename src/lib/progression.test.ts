import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prefillFor } from './progression'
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
