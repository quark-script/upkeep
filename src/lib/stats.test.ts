import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prEvents } from './stats'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { LoadUnit, Session, SetEntry } from './types'

const done = (weight: number, reps: number): SetEntry => ({ weight, reps, done: true })

let n = 0
function session(day: number, exerciseId: string, sets: SetEntry[], unit: LoadUnit = 'kg'): Session {
  return {
    id: `s${n++}`, date: `2026-03-0${day}`, type: 'PUSH', startedAt: day * 1000, finishedAt: day * 1000 + 1,
    exercises: [{ exerciseId, name: exerciseId, unit, sets }],
  }
}

describe('personal records', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('need a best to beat: the first time and a repeat are not records', () => {
    const all = [session(1, 'squat', [done(80, 8)]), session(2, 'squat', [done(80, 8)])]
    expect(prEvents(all)).toEqual([])
  })

  it('beat the best ever, not just the last session', () => {
    const best = session(1, 'squat', [done(100, 5)])
    const light = session(2, 'squat', [done(60, 5)])
    const better = session(3, 'squat', [done(70, 5)])
    const record = session(4, 'squat', [done(105, 5)])
    expect(prEvents([record, best, better, light]).map(e => e.session.id)).toEqual([record.id])
  })

  it('only count sets that were done', () => {
    const first = session(1, 'squat', [done(80, 8)])
    const planned = session(2, 'squat', [done(80, 8), { weight: 120, reps: 8, done: false }])
    expect(prEvents([first, planned])).toEqual([])
  })

  it('go by seconds for a hold', () => {
    const first = session(1, 'plank', [done(0, 45)], 'time')
    const longer = session(2, 'plank', [done(0, 60)], 'time')
    expect(prEvents([first, longer]).map(e => e.value)).toEqual([60])
  })

  it('can be asked of one session, going on from the bests before it', () => {
    const best = new Map<string, number>()
    prEvents([session(1, 'squat', [done(80, 8)])], best)
    expect(prEvents([session(2, 'squat', [done(80, 9)])], best)).toHaveLength(1)
    expect(prEvents([session(3, 'squat', [done(80, 9)])], best)).toHaveLength(0)
  })

  it('do not compare kilos with seconds after a lift changes unit', () => {
    const kg = session(1, 'carry', [done(20, 10)])
    const time = session(2, 'carry', [done(0, 60)], 'time')
    expect(prEvents([kg, time])).toEqual([])
  })
})
