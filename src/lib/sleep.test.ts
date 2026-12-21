import { describe, expect, it } from 'vitest'
import { averageTime, bedtimeStatus, formatTime, fromHHMM, sleepDurationH, toHHMM } from './sleep'

describe('a night', () => {
  it('is measured across midnight, however late it ends', () => {
    expect(sleepDurationH({ bed: 22.5, awake: 6.5 })).toBe(8)
    expect(sleepDurationH({ bed: 0.5, awake: 7 })).toBe(6.5)
    expect(sleepDurationH({ bed: 24.5, awake: 7 })).toBe(6.5)
    expect(sleepDurationH({ bed: 2, awake: 12.5 })).toBe(10.5)
  })

  it('has no length when a time is missing or can only be wrong', () => {
    expect(sleepDurationH({ bed: 22.5 })).toBeNull()
    expect(sleepDurationH({ bed: 22.5, awake: 22.5 })).toBeNull()
    expect(sleepDurationH({ bed: 22.5, awake: 21 })).toBeNull()
  })
})

describe('a bedtime', () => {
  it('after midnight is late, not early', () => {
    expect([21, 22.75, 23.25, 23.75, 0.25, 3].map(t => bedtimeStatus(t, 22.5)))
      .toEqual(['on time', 'on time', 'late', 'very late', 'very late', 'very late'])
  })

  it('is compared with a target after midnight too', () => {
    expect([23.5, 0.5, 1.25, 2.5].map(t => bedtimeStatus(t, 0.5)))
      .toEqual(['on time', 'on time', 'late', 'very late'])
  })

  it('averages across midnight', () => {
    expect(averageTime([23.5, 0.5])).toBe(0)
    expect(averageTime([22, 23, 0])).toBe(23)
    expect(averageTime([])).toBeNull()
  })
})

describe('a time as text', () => {
  it('never reads 60 minutes', () => {
    expect([22.999, 23.9999, 0, 12.5].map(formatTime)).toEqual(['11:00 PM', '12:00 AM', '12:00 AM', '12:30 PM'])
  })

  it('goes to a time field and back', () => {
    expect([toHHMM(22.75), toHHMM(6.1), fromHHMM('06:06'), fromHHMM('24:00'), fromHHMM('')])
      .toEqual(['22:45', '06:06', 6.1, undefined, undefined])
  })
})
