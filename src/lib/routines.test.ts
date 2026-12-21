import { describe, expect, it } from 'vitest'
import { adherence, dayTally, isDue, placeStep, whenLabel } from './routines'
import type { Medicine, Schedule, SkinStep } from './types'

// March 2026: the 2nd is a Monday.
const med = (id: string, schedule: Schedule, startedOn?: string): Medicine =>
  ({ id, name: id, schedule, startedOn, slot: 'morning', active: true })

describe('when something is due', () => {
  it('follows its schedule', () => {
    const weekly = med('a', { kind: 'weekly', days: [1] })
    expect([isDue(weekly, '2026-03-02'), isDue(weekly, '2026-03-03')]).toEqual([true, false])
    const third = med('b', { kind: 'interval', everyDays: 3, anchor: '2026-03-02' })
    expect(['2026-03-01', '2026-03-02', '2026-03-04', '2026-03-05'].map(d => isDue(third, d)))
      .toEqual([false, true, false, true])
  })

  it('never includes days before it started, or while it is switched off', () => {
    const daily = med('a', { kind: 'daily' }, '2026-03-05')
    expect(isDue(daily, '2026-03-04')).toBe(false)
    expect(isDue({ ...daily, active: false }, '2026-03-06')).toBe(false)
  })

  it('is said in a few words', () => {
    const daily = med('a', { kind: 'daily' }, '2026-03-05')
    expect(whenLabel(daily, '2026-03-02')).toBe('Next Thu 5 Mar')
    expect(whenLabel(daily, '2026-03-05')).toBe('Every day')
    const yearly = med('b', { kind: 'interval', everyDays: 365, anchor: '2026-03-02' })
    expect(whenLabel(yearly, '2026-03-03')).toBe('Next Tue 2 Mar')
    expect(whenLabel(med('c', { kind: 'asNeeded' }), '2026-03-02')).toBe('As needed')
  })
})

describe('what was done', () => {
  const daily = med('daily', { kind: 'daily' }, '2026-03-02')
  const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04']

  it('does not call an open dose today missed', () => {
    const ticks = (key: string) => ({ daily: key === '2026-03-02' })
    expect(adherence([daily], ticks, days, '2026-03-04')).toEqual({ done: 1, due: 2 })
    expect(adherence([daily], () => ({ daily: true }), days, '2026-03-04')).toEqual({ done: 3, due: 3 })
  })

  it('counts extras apart from what was due', () => {
    const items = [daily, med('rescue', { kind: 'asNeeded' })]
    expect(dayTally(items, {}, '2026-03-02')).toBeNull()
    expect(dayTally(items, { daily: false }, '2026-03-02')).toBeNull()
    expect(dayTally(items, { daily: true }, '2026-03-02')).toBe('1/1')
    expect(dayTally(items, { daily: true, rescue: true }, '2026-03-02')).toBe('1/1 +1')
    expect(dayTally(items, { rescue: true }, '2026-03-01')).toBe('1')
  })
})

describe('the order of a routine', () => {
  const step = (id: string, order: number, routine: 'am' | 'pm' = 'am'): SkinStep =>
    ({ id, label: id, routine, order, schedule: { kind: 'daily' }, active: true })
  const order = (steps: SkinStep[], routine: 'am' | 'pm') =>
    steps.filter(s => s.routine === routine).map(s => `${s.order} ${s.id}`)

  it('takes a step anywhere and closes the gaps', () => {
    const steps = [step('cleanse', 1), step('sunscreen', 4), step('serum', 2, 'pm')]
    const added = placeStep(steps, step('toner', 0), 'cleanse')
    expect(order(added, 'am')).toEqual(['1 cleanse', '2 toner', '3 sunscreen'])
    const moved = placeStep(added, { ...added.find(s => s.id === 'toner')!, routine: 'pm' }, undefined)
    expect(order(moved, 'pm')).toEqual(['1 toner', '2 serum'])
  })
})
