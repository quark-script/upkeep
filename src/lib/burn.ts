import { lastDays } from './date'
import { reading } from './measurements'
import { dayMacros, isFullDay } from './nutrition'
import { KEYS, readJSON } from './storage'
import type { MacroTargets, MeasurementEntry } from './types'

// What you burn can be read from your own log: eat as much as you burn and your weight stays, and
// every kilo that comes or goes is about 7,700 kcal more or less than that. Water moves weight more
// from one day to the next than fat does in a week, so it takes weeks, and what comes out is a range.

const KCAL_PER_KG = 7700

/** One day of the log. Null is a weight not measured, or food not logged in full. */
export interface Day {
  weight: number | null
  kcal: number | null
}

/** The least to go by. Up to six weeks count, in the same proportion. */
export const NEEDED = { days: 28, weighIns: 12, fullDays: 20 }
const MOST_DAYS = 42

/** The last six weeks, oldest first. */
export function recentDays(today: string): Day[] {
  const entries = new Map(readJSON<MeasurementEntry[]>(KEYS.MEASUREMENTS, []).map(m => [m.date, m]))
  return lastDays(today, MOST_DAYS + 1).reverse().map(date => {
    const entry = entries.get(date)
    return {
      weight: entry ? reading(entry, 'weight') : null,
      // Today isn't over.
      kcal: date !== today && isFullDay(date) ? dayMacros(date).kcal : null,
    }
  })
}

export function tally(days: Day[]): { weighIns: number; fullDays: number } {
  return {
    weighIns: days.filter(d => d.weight !== null).length,
    fullDays: days.filter(d => d.kcal !== null).length,
  }
}

/** The longest stretch up to now that was mostly logged. It starts with food, not with weights from before. */
function mostlyLogged(days: Day[]): Day[] | null {
  for (let n = Math.min(MOST_DAYS, days.length - 1); n >= NEEDED.days; n--) {
    const stretch = days.slice(-n - 1)
    const { weighIns, fullDays } = tally(stretch)
    const part = n / NEEDED.days
    if (stretch[0].kcal !== null && weighIns >= NEEDED.weighIns * part && fullDays >= NEEDED.fullDays * part) return stretch
  }
  return null
}

const mean = (ns: number[]) => ns.reduce((a, n) => a + n, 0) / ns.length
// Anything finer would look more exact than it is.
const to50 = (n: number) => Math.round(n / 50) * 50

export interface Burn {
  /** Calories a day, and what they likely lie between. */
  kcal: number
  low: number
  high: number
  /** What that comes from: calories eaten a day, kg gained a week, the average weight, and over how many days. */
  eaten: number
  gained: number
  weight: number
  days: number
}

/** What you burn in a day. Null with too little to go by, or while the range is too wide to be of use. */
export function estimateBurn(days: Day[]): Burn | null {
  const stretch = mostlyLogged(days)
  if (!stretch) return null

  const full = stretch.flatMap(d => d.kcal ?? [])
  const eaten = mean(full)

  // Nobody is a tenth heavier or lighter than usual for a day. That's a typo.
  const weights = stretch.flatMap(d => d.weight ?? []).sort((a, b) => a - b)
  const usual = weights[weights.length >> 1]
  const points = stretch.flatMap(({ weight }, day) =>
    weight !== null && Math.abs(weight - usual) < usual / 10 ? [{ day, weight }] : [])

  // The straight line closest to the weights.
  const day = mean(points.map(p => p.day)), weight = mean(points.map(p => p.weight))
  const width = points.reduce((a, p) => a + (p.day - day) ** 2, 0)
  const gained = points.reduce((a, p) => a + (p.day - day) * (p.weight - weight), 0) / width
  const off = points.reduce((a, p) => a + (p.weight - weight - gained * (p.day - day)) ** 2, 0) / (points.length - 2)

  const stored = gained * KCAL_PER_KG
  const margin = Math.hypot(
    // Weigh-ins close together hold much the same water, so they count for half.
    2 * Math.sqrt((2 * off) / width) * KCAL_PER_KG,
    2 * Math.sqrt(mean(full.map(n => (n - eaten) ** 2)) / full.length),
    // The first kilos of a diet are partly water, and hold a third less than 7,700 kcal.
    stored / 3,
  )
  if (margin > 400) return null

  const kcal = eaten - stored
  return {
    kcal: to50(kcal), low: to50(kcal - margin), high: to50(kcal + margin),
    eaten: to50(eaten), gained: gained * 7, weight, days: stretch.length - 1,
  }
}

/**
 * Whether that's less than a body burns lying still, so food must be missing from the log.
 * By Owen's formula for women, the lower of the two.
 */
export function isTooLow({ kcal, weight }: Burn): boolean {
  return kcal < 795 + 7.18 * weight
}

// ─── What to eat ─────────────────────────────────────────────────────────────

/** Changes in weight to choose from, in kg a week. */
export const PACES = [-0.5, -0.25, 0, 0.25]

/** Never suggest less than this: the low end of what US guidelines give women on a diet. */
export const LEAST_KCAL = 1200

/** Calories a day for a change in weight, and the change that so many calories make. */
export const kcalFor = (burn: Burn, pace: number) => to50(burn.kcal + (pace * KCAL_PER_KG) / 7)
export const paceOf = (burn: Burn, kcal: number) => ((kcal - burn.kcal) * 7) / KCAL_PER_KG

/**
 * Targets that come to these calories. Protein stays, and carbs and fat make up the difference in
 * the proportion they have. The first ones are 1.6 g of protein a kilo and a quarter from fat.
 */
export function targetsFor(kcal: number, weight: number, now: MacroTargets | null): MacroTargets {
  if (now) {
    const flexible = now.carbs * 4 + now.fat * 9
    const scale = flexible > 0 ? Math.max(0, 1 + (kcal - now.kcal) / flexible) : 0
    return { kcal, protein: now.protein, carbs: Math.round(now.carbs * scale), fat: Math.round(now.fat * scale) }
  }
  const protein = Math.round(Math.min(1.6 * weight, (0.3 * kcal) / 4))
  const fat = Math.round((0.25 * kcal) / 9)
  return { kcal, protein, carbs: Math.round((kcal - protein * 4 - fat * 9) / 4), fat }
}
