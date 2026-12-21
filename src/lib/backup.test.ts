import { beforeEach, describe, expect, it, vi } from 'vitest'
import { backupToJSON, restoreBackup } from './backup'
import { runMigrations } from './migrations'
import { KEYS, SNAPSHOT_PREFIX, allData, readJSON, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { FoodEntry, Session } from './types'

const session = (id: string, note = '', exercises: unknown[] = []) =>
  ({ id, date: '2026-12-01', type: 'PUSH', startedAt: 1, finishedAt: 2, exercises, note })
const file = (data: Record<string, unknown>, kind = 'upkeep-backup') => JSON.stringify({
  kind, version: 1, data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)])),
})
const notes = () => readJSON<Session[]>(KEYS.SESSIONS, []).map(s => s.note)

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {})
})

describe('a backup file', () => {
  it('puts everything back the way it was, on this device or another', () => {
    writeJSON(KEYS.SESSIONS, [session('a')])
    writeJSON(KEYS.foodDay('2026-12-01'), [{ id: 'f1' }])
    writeJSON(KEYS.SYNC_STATE, { userId: 'u1' })
    localStorage.setItem(`${SNAPSHOT_PREFIX}protein-days-v1`, '{}')
    const text = backupToJSON()

    vi.stubGlobal('localStorage', memoryStorage())
    writeJSON(KEYS.PROFILE, { name: 'Someone else' })
    expect(restoreBackup(text, 'replace')).toEqual({ sessions: 1, measurements: 0, other: 1 })

    // Nothing about the old device comes along, and nothing from this one stays.
    expect(Object.keys(allData()).sort()).toEqual([KEYS.foodDay('2026-12-01'), KEYS.SESSIONS])
  })

  it('from before the rename still works', () => {
    restoreBackup(file({ 'gainz:sessions': [session('a', 'old')] }, 'gainz-backup'), 'replace')
    expect(notes()).toEqual(['old'])
  })

  it('that is damaged, empty or something else changes nothing', () => {
    writeJSON(KEYS.SESSIONS, [session('a', 'mine')])
    const bad = ['{oops', 'null', '{}', file({}), file({ 'other-app:x': 1 }), JSON.stringify({ kind: 'upkeep-backup', data: { 'upkeep:x': {} } })]
    for (const text of bad) expect(() => restoreBackup(text, 'replace')).toThrow()
    expect(notes()).toEqual(['mine'])
  })

  it('that does not fit changes nothing, whichever way it is restored', () => {
    vi.stubGlobal('localStorage', memoryStorage(600))
    writeJSON(KEYS.PROFILE, { name: 'Asha' })
    writeJSON(KEYS.SESSIONS, [session('a', 'mine')])
    const before = allData()
    const tooBig = file({ [KEYS.PROFILE]: { name: 'Ravi' }, [KEYS.SESSIONS]: [session('b', 'x'.repeat(900))] })

    for (const mode of ['replace', 'merge'] as const) {
      expect(() => restoreBackup(tooBig, mode)).toThrow(/enough room/)
      expect(allData()).toEqual(before)
    }
  })

  it('of the same size fits a storage that is nearly full', () => {
    vi.stubGlobal('localStorage', memoryStorage(600))
    writeJSON(KEYS.PROFILE, { name: 'x'.repeat(100) })
    writeJSON(KEYS.SESSIONS, [session('a', 'y'.repeat(250))])
    restoreBackup(file({ [KEYS.PROFILE]: { name: 'x'.repeat(250) }, [KEYS.SESSIONS]: [session('a', 'y'.repeat(100))] }), 'replace')
    expect(notes()).toEqual(['y'.repeat(100)])
  })
})

describe('merging a backup', () => {
  it('adds what is missing and leaves what is here alone', () => {
    writeJSON(KEYS.SESSIONS, [session('a', 'mine')])
    writeJSON(KEYS.MEDICINES, [])
    writeJSON(KEYS.sleepDay('2026-12-01'), { bed: 23 })
    const result = restoreBackup(file({
      [KEYS.SESSIONS]: [session('a', 'theirs'), session('b', 'added')],
      [KEYS.MEASUREMENTS]: [{ date: '2026-12-01', weight: 70 }],
      [KEYS.MEDICINES]: [{ id: 'd3' }],
      [KEYS.sleepDay('2026-12-01')]: { bed: 22, awake: 7 },
    }), 'merge')

    expect(result).toEqual({ sessions: 1, measurements: 1, other: 2 })
    expect(notes()).toEqual(['mine', 'added'])
    expect(readJSON(KEYS.MEDICINES, null)).toEqual([{ id: 'd3' }])
    expect(readJSON(KEYS.sleepDay('2026-12-01'), null)).toEqual({ bed: 23, awake: 7 })
  })

  it('from before a data migration converts what it brings, and only that', () => {
    runMigrations()   // this device has already been through them
    const custom = { id: 'custom:preacher-curl', name: 'Preacher Curl (EZ bar)' }
    writeJSON(KEYS.EXERCISES, [custom])
    writeJSON(KEYS.SESSIONS, [session('mine', '', [{ exerciseId: custom.id, name: 'Preacher curl', sets: [] }])])

    restoreBackup(file({
      [KEYS.SESSIONS]: [session('old', '', [{ exerciseId: '3f1c-uuid', name: 'Lateral raises', sets: [] }])],
      [KEYS.proteinDay('2026-09-01')]: { eggs: true },
    }), 'merge')
    runMigrations()

    const ids = readJSON<Session[]>(KEYS.SESSIONS, []).map(s => s.exercises[0].exerciseId)
    expect(ids).toEqual([custom.id, 'lateral-raise'])
    expect(readJSON(KEYS.EXERCISES, null)).toEqual([custom])
    expect(readJSON<FoodEntry[]>(KEYS.foodDay('2026-09-01'), [])).toMatchObject([{ foodId: 'egg', qty: 2, migrated: true }])
  })
})
