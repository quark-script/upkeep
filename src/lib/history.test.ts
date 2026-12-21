import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loggedDays } from './history'
import { KEYS, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { Session } from './types'

const workout = (id: string, date: string, more: Partial<Session> = {}): Session => ({
  id, date, type: 'PUSH', startedAt: 0, finishedAt: 1,
  exercises: [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 10, done: true }] }], ...more,
})

describe('the days in history', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('go back as far as anything was logged, not just workouts', () => {
    writeJSON(KEYS.SESSIONS, [workout('a', '2026-03-10')])
    writeJSON(KEYS.sleepDay('2025-11-02'), { bed: 22.5, awake: 6.5 })
    expect(loggedDays(1)).toMatchObject({ days: [{ date: '2026-03-10' }], more: true })
    const { days, more } = loggedDays(30)
    expect(days.at(-1)).toMatchObject({ date: '2025-11-02', facts: [{ part: 'sleep', text: '8.0 h' }] })
    expect(more).toBe(false)
  })

  it('have every workout of the day, but none that was never finished', () => {
    writeJSON(KEYS.SESSIONS, [
      workout('a', '2026-03-10'),
      workout('b', '2026-03-10', { type: 'LEGS' }),
      workout('c', '2026-03-10', { type: 'PULL', finishedAt: null }),
    ])
    const [day] = loggedDays(30).days
    expect(day.workouts.map(s => s.id)).toEqual(['a', 'b'])
    expect(day.facts.map(f => f.text)).toEqual(['PUSH · 600 kg', 'LEGS · 600 kg'])
  })

  it('leave out days with nothing left in them', () => {
    writeJSON(KEYS.foodDay('2026-03-09'), [])
    writeJSON(KEYS.medsDay('2026-03-08'), { a: false })
    writeJSON(KEYS.sleepDay('2026-03-07'), {})
    expect(loggedDays(30)).toEqual({ days: [], more: false })
  })
})
