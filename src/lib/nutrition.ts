import { SEED_FOODS } from './foods'
import { lastDays } from './date'
import { newId } from './id'
import { inKitchen, kitchen, r1 } from './recipe'
import { KEYS, readJSON, readRaw, removeKey, writeJSON } from './storage'
import { times } from './text'
import { latestBodyWeightKg, latestBmr } from './stats'
import type {
  Food, FoodEntry, Macros, MacroTargets, LegacyTargetOverrides, Portion, Settings, MealSlot,
} from './types'

const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

// ─── Food library ────────────────────────────────────────────────────────────

export function userFoods(): Food[] {
  return readJSON<Food[]>(KEYS.FOODS, [])
}

function foodPrefs(): Record<string, Partial<Food>> {
  return readJSON(KEYS.FOOD_PREFS, {})
}

let resolved: { from: string; foods: Food[] } | undefined

/** Seed catalog plus user foods, each with its sparse overrides applied. */
export function resolveFoods(): Food[] {
  // Every row on a screen asks, so this is worked out only when something changed.
  const from = [KEYS.FOODS, KEYS.FOOD_PREFS, KEYS.KITCHEN].map(readRaw).join()
  if (resolved?.from === from) return resolved.foods

  const prefs = foodPrefs(), sizes = kitchen()
  const foods = [...SEED_FOODS.map(f => inKitchen(f, sizes)), ...userFoods()].map(f => {
    const own = prefs[f.id]
    if (!own) return f
    // Where the built-in numbers are from says nothing about yours.
    return { ...f, ...(own.per100 && { basis: undefined, recipe: undefined }), ...own }
  })
  resolved = { from, foods }
  return foods
}

export function foodById(id: string): Food | undefined {
  return resolveFoods().find(f => f.id === id)
}

/**
 * Save a food: one of yours as it is, a built-in one as your corrections to it.
 * Built-in foods come first in `resolveFoods`, so a copy under the same id would
 * never be seen. Only what's different is a correction, and the rest stays as built in.
 */
export function saveFood(food: Food): boolean {
  const seed = SEED_FOODS.find(f => f.id === food.id)
  if (seed) {
    const known: Partial<Food> = inKitchen(seed, kitchen())
    const same = (key: keyof Food) => JSON.stringify(food[key]) === JSON.stringify(known[key])
    const own = Object.fromEntries((Object.keys(food) as (keyof Food)[]).filter(key => !same(key)).map(key => [key, food[key]]))
    const { [food.id]: _, ...others } = foodPrefs()
    return writeJSON(KEYS.FOOD_PREFS, Object.keys(own).length ? { ...others, [food.id]: own } : others)
  }
  const foods = userFoods()
  const known = foods.some(f => f.id === food.id)
  return writeJSON(KEYS.FOODS, known ? foods.map(f => (f.id === food.id ? food : f)) : [...foods, food])
}

/** Removes a user food. Past entries keep their own name and macros. */
export function deleteFood(id: string): void {
  writeJSON(KEYS.FOODS, userFoods().filter(f => f.id !== id))
}

export function setFoodPrefs(id: string, patch: Partial<Food>): boolean {
  const prefs = foodPrefs()
  return writeJSON(KEYS.FOOD_PREFS, { ...prefs, [id]: { ...prefs[id], ...patch } })
}

/** True when the user has corrected this food's data. */
export function hasFoodPrefs(id: string): boolean {
  const p = foodPrefs()[id]
  // Older versions also noted here when a food was last logged, which is no correction.
  return !!p && Object.keys(p).some(k => k !== 'lastUsedAt')
}

/** Drop the user's corrections. */
export function clearFoodPrefs(id: string): void {
  const { [id]: _, ...rest } = foodPrefs()
  writeJSON(KEYS.FOOD_PREFS, rest)
}

// ─── Macro maths ─────────────────────────────────────────────────────────────

/**
 * Resolve a portion to grams and macros.
 * `servingId` absent means `qty` IS the gram weight.
 */
export function macrosFor(
  food: Pick<Food, 'per100' | 'servings'>,
  servingId: string | undefined,
  qty: number,
): { grams: number; macros: Macros } {
  const serving = servingId ? food.servings.find(s => s.id === servingId) : undefined
  const grams = serving ? serving.grams * qty : qty
  const k = grams / 100
  return {
    grams: r1(grams),
    macros: {
      kcal: Math.round(food.per100.kcal * k),
      protein: r1(food.per100.protein * k),
      carbs: r1(food.per100.carbs * k),
      fat: r1(food.per100.fat * k),
    },
  }
}

/** The food behind an entry, or one made from the entry's own numbers if it was deleted since. */
export function foodOf(entry: Portion): Food {
  const known = foodById(entry.foodId)
  if (known) return known
  const per100 = (n: number) => (entry.grams > 0 ? (n * 100) / entry.grams : 0)
  const { kcal, protein, carbs, fat } = entry.macros
  return {
    id: entry.foodId,
    name: entry.name,
    per100: { kcal: per100(kcal), protein: per100(protein), carbs: per100(carbs), fat: per100(fat) },
    servings: [{ id: '100-g', label: '100 g', grams: 100 }],
    defaultServingId: '100-g',
    source: 'custom',
    createdAt: 0,
  }
}

/**
 * The portion an entry was logged with. If that's gone, its weight is the fact that
 * survives: "2 rotis" used to be a portion of its own, and is now twice "1 roti".
 */
export function portionOf({ servingId, qty, grams }: Portion, food: Food): { servingId?: string; qty: number } {
  if (food.servings.some(s => s.id === servingId)) return { servingId, qty }
  const single = servingId && food.servings.find(s =>
    s.label.startsWith('1 ') && grams % s.grams === 0 && grams <= 4 * s.grams)
  return single ? { servingId: single.id, qty: grams / single.grams } : { qty: grams }
}

/** "2 rotis", "1½ katoris" or "90 g". */
export function portionLabel(entry: Portion, food = foodOf(entry)): string {
  if (entry.foodId === JUST_CALORIES) return 'Just calories'
  const { servingId, qty } = portionOf(entry, food)
  const serving = food.servings.find(s => s.id === servingId)
  return serving ? times(serving.label, qty) : `${qty} ${food.liquid ? 'ml' : 'g'}`
}

// ─── New entries ─────────────────────────────────────────────────────────────

/** The `foodId` of an entry without a food, when only its calories are known. */
export const JUST_CALORIES = 'calories'

/** As much of a food as last time, or one portion of it. */
export function newPortion(food: Food, last?: Portion): Portion {
  const { servingId, qty } = last ? portionOf(last, food) : { servingId: food.defaultServingId, qty: 1 }
  return { id: newId(), foodId: food.id, name: food.name, servingId, qty, ...macrosFor(food, servingId, qty) }
}

/** That, to log. */
export function newEntry(food: Food, slot: MealSlot, last?: FoodEntry): FoodEntry {
  return { ...newPortion(food, last), at: Date.now(), slot }
}

/** The same thing eaten again, by the food's numbers as they are now. */
function again(entry: FoodEntry, slot: MealSlot): FoodEntry {
  return entry.foodId === JUST_CALORIES
    ? { ...entry, id: newId(), at: Date.now(), slot }
    : newEntry(foodOf(entry), slot, entry)
}

/** How a food was logged over the last 30 days. */
interface Habit {
  /** The last time, at this meal if it was ever eaten there. */
  last: FoodEntry
  /** How many times at this meal, and at any. */
  here: number
  all: number
}

/** What was logged over the last 30 days: this meal's most frequent foods first, then the others. */
export function habits(slot: MealSlot, today: string): Map<string, Habit> {
  const known = new Set(resolveFoods().map(f => f.id))
  const found = new Map<string, Habit>()
  for (const date of lastDays(today, 30)) {
    for (const entry of dayEntries(date).sort((a, b) => b.at - a.at)) {
      if (!known.has(entry.foodId)) continue
      const h = found.get(entry.foodId) ?? { last: entry, here: 0, all: 0 }
      if (entry.slot === slot && h.here++ === 0) h.last = entry
      h.all++
      found.set(entry.foodId, h)
    }
  }
  return new Map([...found].sort(([, a], [, b]) => b.here - a.here || b.all - a.all))
}

/** The last different meals in this slot over the two weeks before `date`, ready to log again. */
export function pastMeals(slot: MealSlot, date: string, limit = 3): { date: string; entries: FoodEntry[] }[] {
  const seen = new Set<string>()
  const meals: ReturnType<typeof pastMeals> = []
  for (const day of lastDays(date, 15).slice(1)) {
    const eaten = groupBySlot(dayEntries(day))[slot]
    const foods = eaten.map(e => e.foodId).sort().join()
    // One food on its own is already in the list of usual ones.
    if (eaten.length < 2 || seen.has(foods)) continue
    seen.add(foods)
    meals.push({ date: day, entries: eaten.map(e => again(e, slot)) })
    if (meals.length === limit) break
  }
  return meals
}

// ─── A day's entries ─────────────────────────────────────────────────────────

export function dayEntries(date: string): FoodEntry[] {
  return readJSON<FoodEntry[]>(KEYS.foodDay(date), [])
}

/** From the entries themselves, never the foods: correcting a food must not rewrite what was eaten. */
export function sumMacros(entries: FoodEntry[]): Macros {
  return entries.reduce<Macros>((a, e) => ({
    kcal: a.kcal + e.macros.kcal,
    protein: r1(a.protein + e.macros.protein),
    carbs: r1(a.carbs + e.macros.carbs),
    fat: r1(a.fat + e.macros.fat),
  }), { ...ZERO })
}

export function dayMacros(date: string): Macros {
  return sumMacros(dayEntries(date))
}

/**
 * Whether a day was logged in full, so averages can use it. A day with only
 * breakfast in it says nothing about how much was eaten. What you said about the
 * day counts, or else it needs at least half of the calorie target.
 */
export function isFullDay(date: string): boolean {
  const said = readJSON<Record<string, boolean>>(KEYS.FULL_DAYS, {})[date]
  if (said !== undefined) return said
  const entries = dayEntries(date)
  // Days made from the old protein checkboxes only knew a few supplements.
  if (entries.every(e => e.migrated)) return false
  return sumMacros(entries).kcal >= (targets()?.kcal ?? 2000) / 2
}

/** A day's calories against the target. Up to 5% more is still a hit. */
export function kcalStatus(kcal: number, target: number): 'under' | 'hit' | 'over' {
  return kcal < target ? 'under' : kcal <= target * 1.05 ? 'hit' : 'over'
}

export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner']

export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner',
}

/** The slot a meal logged right now most likely belongs to. */
export function slotForNow(d = new Date()): MealSlot {
  const h = d.getHours()
  if (h < 11) return 'breakfast'
  if (h < 16) return 'lunch'
  if (h < 19) return 'snack'
  return 'dinner'
}

/**
 * Group entries into meals, oldest first within each.
 *
 * Takes the entries rather than reading them, so the day view can pass what its
 * `useLocalStorage` already holds instead of re-reading storage, and so the two
 * cannot disagree, which is what happened when the component grew its own copy
 * of this loop.
 */
export function groupBySlot(entries: FoodEntry[]): Record<MealSlot, FoodEntry[]> {
  const out: Record<MealSlot, FoodEntry[]> = { breakfast: [], lunch: [], snack: [], dinner: [] }
  // An entry whose slot predates the current set lands in Snack rather than
  // vanishing from the day.
  for (const e of entries) (out[e.slot] ?? out.snack).push(e)
  for (const k of MEAL_SLOTS) out[k].sort((a, b) => a.at - b.at)
  return out
}

// ─── Targets ─────────────────────────────────────────────────────────────────

// These values reproduce the pre-migration calculator for existing users only.
const LEGACY_PROTEIN_G_PER_KG = 1.6
const LEGACY_PROTEIN_TARGET_FALLBACK = 110
const LEGACY_DEFAULT_ACTIVITY = 1.5
const LEGACY_DEFAULT_GOAL_DELTA = 200
const LEGACY_FAT_FRACTION = 0.25
const LEGACY_BMR_FALLBACK = 1500

function legacyProteinTargetG(): number {
  const explicit = readJSON<Settings | null>(KEYS.SETTINGS, null)?.proteinTargetG
  if (typeof explicit === 'number' && explicit > 0) return Math.round(explicit)
  const bw = latestBodyWeightKg()
  return bw > 0 ? Math.round(bw * LEGACY_PROTEIN_G_PER_KG) : LEGACY_PROTEIN_TARGET_FALLBACK
}

/**
 * True for installs that existed before target setup became explicit. The
 * startup migration normally materialises their calculated values, but this
 * fallback also preserves them if localStorage is too full to snapshot/write.
 */
export function isLegacyTargetInstall(): boolean {
  return !hasCurrentTargetSetup() &&
    (readRaw(KEYS.PROFILE) != null || readRaw(KEYS.TARGETS) != null)
}

/** The four targets explicitly saved by the user. */
export function targets(): MacroTargets | null {
  const o = readJSON<LegacyTargetOverrides | null>(KEYS.TARGETS, null)
  const complete = o !== null &&
    Number.isFinite(o.kcal) && o.kcal! > 0 &&
    Number.isFinite(o.protein) && o.protein! >= 0 &&
    Number.isFinite(o.carbs) && o.carbs! >= 0 &&
    Number.isFinite(o.fat) && o.fat! >= 0

  if (complete) {
    return { kcal: o.kcal!, protein: o.protein!, carbs: o.carbs!, fat: o.fat! }
  }

  return isLegacyTargetInstall() ? legacyTargets(o ?? {}) : null
}

/** Resolve targets exactly as releases before manual target setup did. */
export function legacyTargets(o = readJSON<LegacyTargetOverrides>(KEYS.TARGETS, {})): MacroTargets {
  const bmr = latestBmr()
  const activityFactor = o.activityFactor ?? LEGACY_DEFAULT_ACTIVITY
  const goalDelta = o.goalDelta ?? LEGACY_DEFAULT_GOAL_DELTA

  const protein = o.protein ?? legacyProteinTargetG()
  const kcal = o.kcal ?? Math.round((bmr > 0 ? bmr : LEGACY_BMR_FALLBACK) * activityFactor + goalDelta)
  const fat = o.fat ?? Math.round((kcal * LEGACY_FAT_FRACTION) / 9)
  const carbs = o.carbs ?? Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))

  return { kcal, protein, carbs, fat }
}

export const TARGET_SETUP_VERSION = 1

function hasCurrentTargetSetup(): boolean {
  return readJSON<number | null>(KEYS.TARGET_SETUP, null) === TARGET_SETUP_VERSION
}

export function markTargetSetupComplete(): void {
  writeJSON(KEYS.TARGET_SETUP, TARGET_SETUP_VERSION)
}

export function setTargets(value: MacroTargets): void {
  writeJSON(KEYS.TARGETS, value)
  markTargetSetupComplete()
}

export function clearTargets(): void {
  removeKey(KEYS.TARGETS)
  markTargetSetupComplete()
}
