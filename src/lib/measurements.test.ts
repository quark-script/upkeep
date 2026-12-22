import { describe, expect, it } from 'vitest'
import { change, putEntry, readings, weightTrend, withReadings } from './measurements'

const entries = [
  withReadings('2026-03-20', { weight: 72, chest: 39 }),
  withReadings('2026-03-01', { weight: 74 }),
  withReadings('2026-03-10', { bodyFat: 18 }),
]

describe('measurements', () => {
  it('leaves out what was not measured, in date order', () => {
    expect(readings(entries, 'weight')).toEqual([74, 72])
    expect(readings(entries, 'chest')).toEqual([39])
  })

  it('change from the first reading to the latest', () => {
    expect(change(readings(entries, 'weight'))).toBe(-2)
    expect(change(readings(entries, 'chest'))).toBeNull()
  })

  it('one entry a day, in date order', () => {
    const kept = putEntry(entries, withReadings('2026-03-10', { bodyFat: 17 }))
    expect(kept.map(m => [m.date, m.bodyFat])).toEqual([['2026-03-01', 0], ['2026-03-10', 17], ['2026-03-20', 0]])
  })

  it('evens out a week of weights, and between them goes by the last one', () => {
    const daily = [70, 71, 72, 73, 74, 75, 76, 80].map((weight, i) => withReadings(`2026-03-0${i + 1}`, { weight }))
    expect(weightTrend(daily, '2026-03-07')).toBe(73)
    expect(weightTrend(daily, '2026-03-08')).toBeCloseTo(74.43)
    expect(weightTrend(entries, '2026-03-19')).toBe(74)
    expect(weightTrend(entries, '2026-02-01')).toBeNull()
  })

  it('add to an entry without losing the rest of it', () => {
    const later = withReadings('2026-03-20', { waist: 33, chest: 0 }, entries[0])
    expect(later).toMatchObject({ date: '2026-03-20', weight: 72, measurements: { waist: 33, chest: 0, calf: 0 } })
  })
})
