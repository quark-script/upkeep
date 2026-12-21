import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { currentDay, unfinishedDraft } from './draft'
import { KEYS, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { WorkoutDraft } from './types'

const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime()

function saveDraft(date: string, patch: Partial<WorkoutDraft> = {}, done = true): void {
  writeJSON(KEYS.workoutDraft(date), {
    date, type: 'PUSH', mode: 'live', startedAt: at(date, '18:00'), customExercises: [], activeId: null,
    log: { 'bench-press': [{ done, expW: 60, expR: 8, actW: 60, actR: 8 }] },
    editingId: null, updatedAt: at(date, '19:00'),
    ...patch,
  } satisfies WorkoutDraft)
}

describe('which day it is', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    vi.useFakeTimers()
  })
  afterEach(() => { vi.useRealTimers() })

  it('changes at midnight', () => {
    vi.setSystemTime(at('2026-03-09', '23:59'))
    expect(currentDay()).toBe('2026-03-09')
    vi.setSystemTime(at('2026-03-10', '00:00'))
    expect(currentDay()).toBe('2026-03-10')
  })

  it('stays on the day a late workout began until that workout is over', () => {
    saveDraft('2026-03-09', { updatedAt: at('2026-03-09', '23:55') })
    vi.setSystemTime(at('2026-03-10', '00:30'))
    expect(currentDay()).toBe('2026-03-09')

    // Nothing logged for hours: it was forgotten, not still going.
    vi.setSystemTime(at('2026-03-10', '07:00'))
    expect(currentDay()).toBe('2026-03-10')
  })

  it('is not held back by an entry being typed in for a past day', () => {
    saveDraft('2026-03-09', { mode: 'manual', updatedAt: at('2026-03-10', '00:10') })
    vi.setSystemTime(at('2026-03-10', '00:20'))
    expect(currentDay()).toBe('2026-03-10')
  })
})

describe('unfinished workouts', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('finds the latest one from before today', () => {
    saveDraft('2026-03-05')
    saveDraft('2026-03-07')
    saveDraft('2026-03-10')
    expect(unfinishedDraft('2026-03-10')?.date).toBe('2026-03-07')
  })

  it('ignores one with nothing logged, and edits of a saved workout', () => {
    saveDraft('2026-03-07', {}, false)
    saveDraft('2026-03-08', { editingId: 'saved' })
    expect(unfinishedDraft('2026-03-10')).toBeNull()
  })
})
