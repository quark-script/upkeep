import { describe, expect, it } from 'vitest'
import { change, readings, withReadings } from './measurements'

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

  it('add to an entry without losing the rest of it', () => {
    const later = withReadings('2026-03-20', { waist: 33, chest: 0 }, entries[0])
    expect(later).toMatchObject({ date: '2026-03-20', weight: 72, measurements: { waist: 33, chest: 0, calf: 0 } })
  })
})
