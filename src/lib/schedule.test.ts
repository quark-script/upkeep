import { beforeEach, describe, expect, it, vi } from 'vitest'
import { calcStreak, monthTally, weekTally } from './schedule'
import { KEYS, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { Session } from './types'

/** Finished push workouts on these days of March 2026. The 1st and 8th are Sundays. */
const trained = (...days: number[]): Session[] => days.map(d => {
  const date = `2026-03-${String(d).padStart(2, '0')}`
  return { id: date, date, type: 'PUSH', startedAt: d, finishedAt: d, exercises: [] }
})

describe('the training streak', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('counts trained days, whatever was planned, and rest days do not break it', () => {
    expect(calcStreak(trained(5, 6, 7, 9), '2026-03-09')).toBe(4)
    expect(calcStreak(trained(6, 7, 8), '2026-03-08')).toBe(3)
  })

  it('is not over while today has nothing logged yet', () => {
    expect(calcStreak(trained(6, 7), '2026-03-09')).toBe(2)
    expect(calcStreak([], '2026-03-09')).toBe(0)
  })

  it('ends at a missed training day, unless it was changed to rest', () => {
    expect(calcStreak(trained(4, 5, 7), '2026-03-07')).toBe(1)
    writeJSON(KEYS.dayOverride('2026-03-06'), 'REST')
    expect(calcStreak(trained(4, 5, 7), '2026-03-07')).toBe(3)
  })
})

describe('workouts done and planned', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('counts Monday to Sunday, and the days of the month', () => {
    // March 2026 has 31 days, five of them Sundays.
    expect(weekTally(trained(1, 2, 3), '2026-03-04')).toBe('2/6')
    expect(monthTally(trained(1, 2, 3), '2026-03-04')).toBe('3/26')
  })

  it('leaves out a day changed to rest', () => {
    writeJSON(KEYS.dayOverride('2026-03-05'), 'REST')
    expect(weekTally(trained(2, 3), '2026-03-04')).toBe('2/5')
  })
})
