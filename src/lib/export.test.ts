import { beforeEach, describe, expect, it, vi } from 'vitest'
import { todayKey } from './date'
import { buildReport, buildWeeklyDigest, foodToCSV, measurementsToCSV, sleepToCSV } from './export'
import { withReadings } from './measurements'
import { JUST_CALORIES } from './nutrition'
import { KEYS, readJSON, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'

// Tuesday 3 March 2026. The week before it starts on Wednesday 25 February.
const TODAY = '2026-03-03'

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  writeJSON(KEYS.PROFILE, { name: 'Asha' })
  writeJSON(KEYS.MEASUREMENTS, [
    withReadings('2026-03-01', { weight: 71.5, waist: 32.5 }),
    withReadings('2026-02-01', { weight: 72, bodyFat: 18 }),
  ])
  writeJSON(KEYS.sleepDay('2026-03-01'), { bed: 24.25, awake: 6.516666 })
  writeJSON(KEYS.MEDICINES, [
    { id: 'd', name: 'Omega 3', dose: '1 cap', schedule: { kind: 'daily' }, slot: 'night', startedOn: '2026-03-01', active: true },
    { id: 'n', name: 'Painkiller', schedule: { kind: 'asNeeded' }, slot: 'morning', active: true },
    { id: 'w', name: 'Iron', schedule: { kind: 'weekly', days: [2] }, slot: 'morning', startedOn: '2026-03-03', active: true },
    { id: 'm', name: 'Vitamin D', schedule: { kind: 'interval', everyDays: 30, anchor: '2026-03-20' }, slot: 'morning', active: true },
  ])
  writeJSON(KEYS.medsDay('2026-02-27'), { n: true })
  writeJSON(KEYS.medsDay('2026-03-01'), { d: true })
  writeJSON(KEYS.medsDay('2026-03-02'), { d: false })
})

const entry = (kcal: number, more = {}) =>
  ({ id: 'e', foodId: 'x', name: 'Rice, "red"', qty: 1, grams: 100, macros: { kcal, protein: 10, carbs: 5, fat: 2 }, slot: 'lunch', at: 0, ...more })

describe('the JSON report', () => {
  it('has null for what was not measured, and inches for the tape', () => {
    const [first, last] = buildReport().measurements
    expect(first).toMatchObject({ date: '2026-02-01', weightKg: 72, bodyFatPct: 18 })
    expect(last).toMatchObject({ weightKg: 71.5, bodyFatPct: null, tapeInches: { waist: 32.5, chest: null } })
  })

  it('writes times the way a clock does', () => {
    expect(buildReport().sleep).toEqual([
      { nightOf: '2026-03-01', phoneAway: null, inBed: '00:15', awake: '06:31', durationH: 6.3, quality: null },
    ])
  })

  it('has null for what a meal with only its calories leaves open', () => {
    writeJSON(KEYS.foodDay('2026-03-02'), [entry(700, { foodId: JUST_CALORIES, grams: 0, macros: { kcal: 700, protein: 0, carbs: 0, fat: 0 } })])
    expect(buildReport().nutrition.log[0].items[0]).toMatchObject({
      serving: 'calories only', grams: null, kcal: 700, protein: null, carbs: null, fat: null,
    })
    expect(foodToCSV().split('\n')[1]).toContain(',calories only,,700,,,,')
  })

  it('calls a medicine missed only once it was started and the day is over', () => {
    const day = (date: string) => buildReport().medicines.log.find(d => d.date === date)
    expect(day('2026-02-27')).toEqual({ date: '2026-02-27', taken: ['Painkiller'], missed: [] })
    expect(day('2026-03-02')).toEqual({ date: '2026-03-02', taken: [], missed: ['Omega 3 1 cap'] })
    writeJSON(KEYS.medsDay(todayKey()), { n: true })
    expect(day(todayKey())).toEqual({ date: todayKey(), taken: ['Painkiller'], missed: [] })
  })
})

describe('the CSV files', () => {
  const cells = (csv: string) => csv.split('\n').map(line => line.split(','))

  it('leave blank what was not measured or logged', () => {
    const [head, , row] = cells(measurementsToCSV(readJSON(KEYS.MEASUREMENTS, [])))
    expect(row).toHaveLength(head.length)
    expect(row[head.indexOf('waist_in')]).toBe('32.5')
    expect(row[head.indexOf('chest_in')]).toBe('')
    expect(cells(sleepToCSV())[1]).toEqual(['2026-03-01', '', '00:15', '06:31', '6.3', ''])
  })

  it('say how much of a food by its portion, or else its weight', () => {
    const roti = { name: 'Roti', foodId: 'roti' }
    writeJSON(KEYS.foodDay('2026-03-02'), [
      entry(230, { ...roti, servingId: 'roti:2-rotis', grams: 90 }),
      entry(180, { ...roti, servingId: 'roti:gone', grams: 70 }),
    ])
    const [head, ...rows] = cells(foodToCSV())
    const at = head.indexOf('qty')
    expect(rows.map(row => row.slice(at, at + 3))).toEqual([['2', '1 roti', '90'], ['70', 'grams', '70']])
  })

  it('quote names with commas and quotes in them', () => {
    writeJSON(KEYS.foodDay('2026-03-02'), [entry(100)])
    expect(foodToCSV()).toContain('"Rice, ""red"""')
  })
})

describe('the weekly digest', () => {
  const lines = () => buildWeeklyDigest(TODAY).split('\n')

  it('says what changed since the last time each number was measured', () => {
    expect(lines()).toContain('- Weight: 71.5 kg on Mar 1 (-0.5 since Feb 1)')
    expect(lines()).toContain('- Body fat: 18% on Feb 1')
    expect(buildWeeklyDigest(TODAY)).not.toContain('Muscle')
  })

  it('compares a daily weight with the one a week before', () => {
    const weights = [72.4, 72.1, 72.6, 72, 72.3, 71.9, 72.2, 71.8, 72.1]
    writeJSON(KEYS.MEASUREMENTS, weights.map((weight, i) => withReadings(`2026-02-0${i + 1}`, { weight })))
    expect(lines()).toContain('- Weight: 72.1 kg on Feb 9 (0 since Feb 2)')
    writeJSON(KEYS.MEASUREMENTS, weights.slice(0, 3).map((weight, i) => withReadings(`2026-02-0${i + 1}`, { weight })))
    expect(lines()).toContain('- Weight: 72.6 kg on Feb 3 (+0.2 since Feb 1)')
  })

  it('tells medicines not due apart from ones taken as needed', () => {
    expect(lines()).toContain('- Omega 3 1 cap · Every day: 1/2 taken')
    expect(lines()).toContain('- Painkiller · As needed: taken on 1 day')
    expect(lines()).toContain('- Iron · Every Tue: due today')
    expect(lines()).toContain('- Vitamin D · Every 30 days: not due this week')
  })

  it('averages whole days only', () => {
    writeJSON(KEYS.foodDay('2026-02-28'), [entry(2000)])
    writeJSON(KEYS.foodDay('2026-03-01'), [entry(400)])
    writeJSON(KEYS.foodDay('2026-03-02'), [entry(1200, { migrated: true })])
    writeJSON(KEYS.foodDay(TODAY), [entry(1500)])
    expect(buildWeeklyDigest(TODAY)).toContain('## Nutrition: 2000 kcal/day average')
    expect(lines()).toContain('- 2 days not logged in full, left out of these averages')
  })
})
