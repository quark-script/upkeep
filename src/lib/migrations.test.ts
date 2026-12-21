import { beforeEach, describe, expect, it, vi } from 'vitest'
import { migrateLegacyTargets, migrationFailures, restoreSnapshot, runMigrations, snapshots } from './migrations'
import { targets } from './nutrition'
import { KEYS, readJSON, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { FoodEntry, Session } from './types'

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {})
})

/** One session per list of [id, name] pairs. */
const logged = (...lifts: [string, string?][][]) => lifts.map((exercises, i) => ({
  id: `s${i}`, date: '2026-09-01', type: 'PULL', startedAt: 1,
  exercises: exercises.map(([exerciseId, name]) => ({ exerciseId, name, sets: [{ weight: 20, reps: 10, done: true }] })),
}))
const liftIds = () => readJSON<Session[]>(KEYS.SESSIONS, []).map(s => s.exercises.map(e => e.exerciseId))

describe('running the migrations', () => {
  it('leaves no restore point behind when there was nothing to convert', () => {
    writeJSON(KEYS.SESSIONS, logged([['lateral-raise', 'Lateral Raises']]))
    runMigrations()
    expect(snapshots()).toEqual([])
    expect(Object.keys(readJSON(KEYS.MIGRATIONS, {}))).toEqual(['orphan-exercises-v1', 'protein-days-v1'])
  })

  it('keeps one otherwise, which puts everything back as it was', () => {
    const before = logged([['uuid-1', 'Preacher curl']])
    writeJSON(KEYS.SESSIONS, before)
    runMigrations()
    expect(snapshots().map(s => s.id)).toEqual(['orphan-exercises-v1'])
    writeJSON(KEYS.sleepDay('2026-12-01'), { bed: 23 })

    // Running it again with nothing left to do doesn't throw the old one away.
    localStorage.removeItem(KEYS.MIGRATIONS)
    runMigrations()
    expect(snapshots()).toHaveLength(1)

    restoreSnapshot('orphan-exercises-v1')
    expect(readJSON(KEYS.SESSIONS, [])).toEqual(before)
    expect(readJSON(KEYS.sleepDay('2026-12-01'), null)).toBeNull()
    expect(readJSON(KEYS.MIGRATIONS, null)).toEqual({})
    expect(() => restoreSnapshot('no-such-point')).toThrow()
  })

  it('tries again next time after one that failed', () => {
    vi.stubGlobal('localStorage', memoryStorage(300))
    writeJSON(KEYS.SESSIONS, logged([['uuid-1', 'Preacher curl']]))
    runMigrations()
    expect(migrationFailures()).toContain('orphan-exercises-v1')
    expect(readJSON<object>(KEYS.MIGRATIONS, {})).not.toHaveProperty('orphan-exercises-v1')
    expect(liftIds()).toEqual([['uuid-1']])
  })
})

describe('lifts that got a new id every session', () => {
  it('come together under one id by name', () => {
    writeJSON(KEYS.SESSIONS, logged(
      [['uuid-1', 'Preacher curl'], ['uuid-2', 'lateral raise']],
      [['uuid-3', 'preacher  curls'], ['uuid-4']],
    ))
    runMigrations()
    const [[curl, raise], [sameCurl, unnamed]] = liftIds()
    expect(sameCurl).toBe(curl)
    expect(raise).toBe('lateral-raise')
    expect(unnamed).toBe('custom:unknown-lift')
  })
})

describe('ticked protein boxes', () => {
  const entries = (date: string) => readJSON<FoodEntry[]>(KEYS.foodDay(date), [])

  it('become food entries', () => {
    writeJSON(KEYS.PROTEIN_CUSTOM, [{ id: 'p1', label: 'Paneer 100g', time: '1:00 PM' }, { id: 'p2', label: 'Laddu' }])
    writeJSON(KEYS.proteinDay('2026-09-01'), { eggs: true, whey: false, p1: true, p2: true })
    runMigrations()
    expect(entries('2026-09-01')).toMatchObject([
      { foodId: 'egg', qty: 2, slot: 'breakfast', migrated: true },
      { foodId: 'paneer', grams: 100, slot: 'lunch' },
      { foodId: 'custom:laddu', qty: 1, slot: 'snack' },
    ])
  })

  it('leave a day alone that already has food', () => {
    writeJSON(KEYS.proteinDay('2026-09-01'), { eggs: true })
    writeJSON(KEYS.foodDay('2026-09-01'), [])
    runMigrations()
    expect(entries('2026-09-01')).toEqual([])
  })
})

describe('legacy calorie target migration', () => {

  it('preserves the calculated targets of an existing profile', () => {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify({ name: 'Existing user' }))
    localStorage.setItem(KEYS.MEASUREMENTS, JSON.stringify([{
      date: '2026-09-01',
      weight: 70,
      bmr: 1_600,
      bodyFat: 0,
      muscleMass: 0,
      bmi: 0,
      measurements: {},
    }]))

    migrateLegacyTargets()

    expect(targets()).toEqual({
      kcal: 2_600,
      protein: 112,
      carbs: 376,
      fat: 72,
    })
    expect(JSON.parse(localStorage.getItem(KEYS.TARGET_SETUP)!)).toBe(1)
  })

  it('keeps old overrides while materialising their derived values', () => {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify({ name: 'Existing user' }))
    localStorage.setItem(KEYS.TARGETS, JSON.stringify({
      kcal: 2_400,
      protein: 140,
      activityFactor: 1.7,
      goalDelta: -100,
    }))

    migrateLegacyTargets()

    expect(targets()).toEqual({
      kcal: 2_400,
      protein: 140,
      carbs: 309,
      fat: 67,
    })
  })

  it('preserves a legacy target whose derived carbs are zero', () => {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify({ name: 'Existing user' }))
    localStorage.setItem(KEYS.TARGETS, JSON.stringify({
      kcal: 1_000,
      protein: 200,
      fat: 100,
    }))

    migrateLegacyTargets()

    expect(targets()).toEqual({
      kcal: 1_000,
      protein: 200,
      carbs: 0,
      fat: 100,
    })
  })

  it('does not give a brand-new install legacy target assumptions', () => {
    migrateLegacyTargets()

    expect(targets()).toBeNull()
    expect(localStorage.getItem(KEYS.TARGET_SETUP)).toBeNull()
  })
})
