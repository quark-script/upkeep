import { beforeEach, describe, expect, it, vi } from 'vitest'
import { estimateBurn, isTooLow, kcalFor, paceOf, recentDays, tally, targetsFor, type Burn, type Day } from './burn'
import { lastDays } from './date'
import { withReadings } from './measurements'
import { JUST_CALORIES } from './nutrition'
import { KEYS, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'

// Water comes and goes, and no two days of food are the same.
const WATER = [0.3, -0.2, 0.4, -0.5, 0.1, -0.3, 0.2]
const FOOD = [150, -250, 50, 300, -100, -350, 200]

/** So many days and today, eating the same on average and gaining so much a week. */
function log(n: number, kcal: number, gained: number, start = 72): Day[] {
  return Array.from({ length: n + 1 }, (_, d) => ({
    weight: start + (gained * d) / 7 + WATER[d % 7],
    kcal: d < n ? kcal + FOOD[d % 7] : null,
  }))
}

describe('what you burn', () => {
  it('is what you eat while your weight stays', () => {
    expect(estimateBurn(log(28, 2_300, 0))).toMatchObject({ kcal: 2_300, eaten: 2_300, days: 28 })
  })

  it('is more than you eat while you lose, and less while you gain', () => {
    expect(estimateBurn(log(42, 1_900, -0.5))!.kcal).toBe(2_450)
    expect(estimateBurn(log(42, 2_800, 0.25))!.kcal).toBe(2_500)
  })

  it('is a range, wider with less to go by and while your weight changes', () => {
    const width = (days: Day[]) => { const b = estimateBurn(days)!; return b.high - b.low }
    expect(width(log(28, 2_300, 0))).toBeGreaterThan(width(log(42, 2_300, 0)))
    expect(width(log(42, 2_300, -0.5))).toBeGreaterThan(width(log(42, 2_300, 0)))
  })

  it('needs four weeks, most of them logged', () => {
    const without = (days: Day[], key: keyof Day, skip: (d: number) => boolean) =>
      days.map((day, d) => (skip(d) ? { ...day, [key]: null } : day))

    expect(estimateBurn(log(27, 2_300, 0))).toBeNull()
    expect(estimateBurn(without(log(28, 2_300, 0), 'weight', d => d % 2 === 1))).not.toBeNull()
    expect(estimateBurn(without(log(28, 2_300, 0), 'weight', d => d % 3 !== 0))).toBeNull()
    expect(estimateBurn(without(log(28, 2_300, 0), 'kcal', d => d % 4 === 3))).not.toBeNull()
    expect(estimateBurn(without(log(28, 2_300, 0), 'kcal', d => d % 3 === 2))).toBeNull()
  })

  it('leaves out weights from before the food was logged', () => {
    const before = log(14, 0, 1.5, 70).slice(0, 14).map(d => ({ ...d, kcal: null }))
    expect(estimateBurn([...before, ...log(28, 2_300, 0)])).toMatchObject({ kcal: 2_300, days: 28 })
  })

  it('takes no notice of a mistyped weight', () => {
    const days = log(28, 2_300, 0)
    days[20] = { ...days[20], weight: 7.2 }
    expect(estimateBurn(days)!.kcal).toBe(2_300)
  })

  it('says nothing while the range is too wide to be of use', () => {
    expect(estimateBurn(log(28, 2_300, 0).map((d, i) => ({ ...d, weight: d.weight! + 4 * WATER[i % 7] })))).toBeNull()
  })

  it('spots a log that misses too much to be true', () => {
    expect(isTooLow(estimateBurn(log(28, 1_200, 0))!)).toBe(true)
    expect(isTooLow(estimateBurn(log(28, 1_500, 0))!)).toBe(false)
  })

  // The estimate for 300 made-up people, whose burn is known.
  it('comes within 100 kcal for most, and within its range for nearly all', () => {
    let seed = 1
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647
    const noise = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())

    const people = Array.from({ length: 300 }, () => {
      const start = 50 + 60 * random(), burns = start * (26 + 12 * random()), diet = -550 + 825 * random()
      let kg = start, water = noise()
      const days = Array.from({ length: 43 }, (_, d) => {
        // Half of yesterday's water is still there.
        water = 0.5 * water + 0.87 * noise()
        const ate = burns + diet + 420 * noise()
        const day = {
          weight: random() < 0.7 ? kg + water * 0.005 * start : null,
          kcal: d < 42 && random() < 0.85 ? ate * (1 + 0.1 * noise()) : null,
        }
        kg += (ate - burns - 150 * noise()) / 7_700
        return day
      })
      return { burns, found: estimateBurn(days) }
    }).filter((p): p is { burns: number; found: Burn } => p.found !== null)

    const share = (ok: (p: typeof people[number]) => boolean) => people.filter(ok).length / people.length
    expect(people.length).toBeGreaterThan(240)
    expect(share(p => Math.abs(p.found.kcal - p.burns) <= 100)).toBeGreaterThan(0.6)
    expect(share(p => p.found.low <= p.burns && p.burns <= p.found.high)).toBeGreaterThan(0.95)
  })
})

describe('the log it goes by', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('has six weeks, without today or a day logged by half', () => {
    const today = '2026-03-20'
    const [, yesterday, before] = lastDays(today, 3)
    const eat = (date: string, kcal: number) => writeJSON(KEYS.foodDay(date), [{
      id: date, at: 0, foodId: JUST_CALORIES, name: 'Lunch', qty: 1, grams: 0, slot: 'lunch',
      macros: { kcal, protein: 0, carbs: 0, fat: 0 },
    }])
    eat(today, 2_000)
    eat(yesterday, 2_100)
    eat(before, 400)
    writeJSON(KEYS.MEASUREMENTS, [withReadings(today, { weight: 72 }), withReadings(before, { waist: 33 })])

    const days = recentDays(today)
    expect(days).toHaveLength(43)
    expect(days.slice(-3)).toEqual([
      { weight: null, kcal: null }, { weight: null, kcal: 2_100 }, { weight: 72, kcal: null },
    ])
    expect(tally(days)).toEqual({ weighIns: 1, fullDays: 1 })
  })
})

describe('what to eat', () => {
  const burn = estimateBurn(log(28, 2_300, 0))!

  it('is the burn, less or more what the change in weight holds', () => {
    expect([-0.5, -0.25, 0, 0.25].map(pace => kcalFor(burn, pace))).toEqual([1_750, 2_050, 2_300, 2_600])
    expect(paceOf(burn, 2_025)).toBe(-0.25)
  })

  it('keeps your protein, and takes the difference from carbs and fat', () => {
    expect(targetsFor(1_800, 72, { kcal: 2_200, protein: 130, carbs: 240, fat: 80 }))
      .toEqual({ kcal: 1_800, protein: 130, carbs: 183, fat: 61 })
    expect(targetsFor(1_800, 72, { kcal: 2_200, protein: 0, carbs: 0, fat: 0 }))
      .toEqual({ kcal: 1_800, protein: 0, carbs: 0, fat: 0 })
  })

  it('has a first set for someone without targets', () => {
    expect(targetsFor(2_000, 72, null)).toEqual({ kcal: 2_000, protein: 115, carbs: 259, fat: 56 })
    expect(targetsFor(2_000, 130, null).protein).toBe(150)
  })
})
