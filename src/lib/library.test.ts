import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addToPlan, countSkips, customExercises, dropFromPlan, hideExercise, planFor, planIdsFor,
  resolveLibrary, searchLibrary, setPlan, swapInPlan, upsertCustom,
} from './library'
import { KEYS, readJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'
import type { Session } from './types'

const ids = (list: { id: string }[]) => list.map(e => e.id)

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

describe('a typed lift', () => {
  it('is the one already in the library, by name, alias or plural', () => {
    expect(upsertCustom(' flat barbell bench press ').id).toBe('bench-press')
    expect(upsertCustom('Upright Rows').id).toBe(upsertCustom('Upright Row').id)
    const mine = upsertCustom('Landmine Press')
    expect(mine.id).toBe('custom:landmine-press')
    expect(upsertCustom('landmine press')).toEqual(mine)
    expect(customExercises()).toHaveLength(1)
  })

  it('is a new one for each new name, in any script', () => {
    const [squat, pushUp] = [upsertCustom('बैठक'), upsertCustom('दंड')]
    expect(squat.id).not.toBe(pushUp.id)
    expect(upsertCustom('दंड').id).toBe(pushUp.id)
    expect(ids(searchLibrary('दंड', 'PUSH'))).toEqual([pushUp.id])
  })
})

describe('searching the library', () => {
  it("puts the lift that was meant first, and the day's own above others", () => {
    expect(searchLibrary('deadlift', 'PULL')[0].id).toBe('deadlift')
    const rows = ids(searchLibrary('row', 'PULL'))
    expect(rows.indexOf('barbell-row')).toBeLessThan(rows.indexOf('chest-supported-row'))
    expect(searchLibrary('no such lift', 'PULL')).toEqual([])
  })
})

describe("a day's plan", () => {
  it('keeps a hidden lift when something else on the day changes', () => {
    const [first, second, third] = planIdsFor('PUSH')
    hideExercise(first)
    dropFromPlan('PUSH', second)
    expect(ids(planFor('PUSH'))[0]).toBe(third)
    expect(planIdsFor('PUSH').slice(0, 2)).toEqual([first, third])
  })

  it('shows a lift again when it is added to a day', () => {
    hideExercise('barbell-row')
    expect(ids(resolveLibrary())).not.toContain('barbell-row')
    addToPlan('PUSH', 'barbell-row')
    expect(planFor('PUSH').at(-1)!.id).toBe('barbell-row')
  })

  it('holds a lift once after a swap, and can be empty', () => {
    const [first, second, ...rest] = planIdsFor('LEGS')
    swapInPlan('LEGS', first, second)
    expect(planIdsFor('LEGS')).toEqual([second, ...rest])
    setPlan('LEGS', [])
    expect(planFor('LEGS')).toEqual([])
  })
})

it('counts skips in a row, until the lift is done again', () => {
  const session = (skipped: boolean): Session => ({
    id: 's', date: '2026-12-01', type: 'PUSH', startedAt: 0, finishedAt: 1,
    exercises: [{ exerciseId: 'bench-press', sets: [], skipped }],
  })
  countSkips(session(true))
  countSkips(session(true))
  expect(readJSON(KEYS.SKIP_STREAKS, {})).toEqual({ 'bench-press': 2 })
  countSkips(session(false))
  expect(readJSON(KEYS.SKIP_STREAKS, {})).toEqual({})
})
