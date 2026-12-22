import { SEED_FOODS } from './foods'
import { lastDays } from './date'
import { newId } from './id'
import { KEYS, readJSON, readRaw, removeKey, writeJSON } from './storage'
import { normaliseName as norm, sameName, times } from './text'
import { latestBodyWeightKg, latestBmr } from './stats'
import type {
  Food, FoodEntry, Macros, MacroTargets, LegacyTargetOverrides, Settings, MealSlot,
} from './types'

const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

// ─── Food library ────────────────────────────────────────────────────────────

export function userFoods(): Food[] {
  return readJSON<Food[]>(KEYS.FOODS, [])
}

/** Seed catalog plus user foods, each with its sparse overrides applied. */
export function resolveFoods(): Food[] {
  const prefs = readJSON<Record<string, Partial<Food>>>(KEYS.FOOD_PREFS, {})
  return [...SEED_FOODS, ...userFoods()].map(f => (prefs[f.id] ? { ...f, ...prefs[f.id] } : f))
}

export function foodById(id: string): Food | undefined {
  return resolveFoods().find(f => f.id === id)
}

/**
 * Save a food: one of yours as it is, a built-in one as your corrections to it.
 * Built-in foods come first in `resolveFoods`, so a copy under the same id would
 * never be seen.
 */
export function saveFood(food: Food): boolean {
  if (food.source === 'seed') {
    const { name, brand, per100, servings, defaultServingId, needsReview } = food
    return setFoodPrefs(food.id, { name, brand, per100, servings, defaultServingId, needsReview })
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
  const prefs = readJSON<Record<string, Partial<Food>>>(KEYS.FOOD_PREFS, {})
  return writeJSON(KEYS.FOOD_PREFS, { ...prefs, [id]: { ...prefs[id], ...patch } })
}

/** True when the user has corrected this food's data. */
export function hasFoodPrefs(id: string): boolean {
  const p = readJSON<Record<string, Partial<Food>>>(KEYS.FOOD_PREFS, {})[id]
  // Older versions also noted here when a food was last logged, which is no correction.
  return !!p && Object.keys(p).some(k => k !== 'lastUsedAt')
}

/** Drop the user's corrections. */
export function clearFoodPrefs(id: string): void {
  const { [id]: _, ...rest } = readJSON<Record<string, Partial<Food>>>(KEYS.FOOD_PREFS, {})
  writeJSON(KEYS.FOOD_PREFS, rest)
}

/** Your foods and the built-in ones that match, best first. Those in `eaten` go before equals. */
export function searchFoods(query: string, limit = 30, eaten?: ReadonlyMap<string, unknown>): Food[] {
  const q = norm(query)
  if (!q) return []
  const all = resolveFoods()
  // Catalog order is meaningful: the plainest form of a food is listed first, so
  // "milk" must surface cow's milk rather than whichever variant has the
  // shortest name. Ties break on this before falling back to length.
  const order = new Map(all.map((f, i) => [f.id, i]))
  const scored: { f: Food; tier: number }[] = []
  for (const f of all) {
    const name = norm(f.name)
    const aliases = (f.aliases ?? []).map(norm)
    let tier = -1
    // An exact alias ranks with an exact name: someone who typed "dal" and
    // tagged Toor Dal with that alias meant that food, not whichever other
    // food happens to start with the same three letters.
    // sameName also matches across a trailing plural, so "eggs" finds Egg.
    if (name === q || sameName(f.name, query)) tier = 0
    else if (aliases.includes(q) || aliases.some(a => sameName(a, query))) tier = 1
    else if (name.startsWith(q)) tier = 2
    else if (name.includes(q)) tier = 3
    else if (aliases.some(a => a.includes(q))) tier = 4
    else if (f.brand && norm(f.brand).includes(q)) tier = 5
    if (tier >= 0) scored.push({ f, tier })
  }
  return scored
    .sort((a, b) =>
      a.tier - b.tier ||
      Number(!!eaten?.has(b.f.id)) - Number(!!eaten?.has(a.f.id)) ||
      (order.get(a.f.id)! - order.get(b.f.id)!))
    .slice(0, limit)
    .map(s => s.f)
}

// ─── Macro maths ─────────────────────────────────────────────────────────────

/** Round to one decimal: enough precision to be honest, few enough digits to read. */
const r1 = (n: number) => Math.round(n * 10) / 10

/**
 * Resolve a portion to grams and macros.
 * `servingId` absent means `qty` IS the gram weight.
 */
export function macrosFor(
  food: Food,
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
export function foodOf(entry: FoodEntry): Food {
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
    createdAt: entry.at,
  }
}

/** The portion an entry was logged with, or its weight if that portion is gone. */
export function portionOf(entry: FoodEntry, food: Food): { servingId?: string; qty: number } {
  return food.servings.some(s => s.id === entry.servingId)
    ? { servingId: entry.servingId, qty: entry.qty }
    : { qty: entry.grams }
}

/** "2 rotis", "1½ katoris" or "90 g". */
export function portionLabel(entry: FoodEntry, food = foodById(entry.foodId)): string {
  if (entry.foodId === JUST_CALORIES) return 'Just calories'
  // The food may have been edited or deleted since. The entry's own grams are the fact that survives.
  const serving = food?.servings.find(s => s.id === entry.servingId)
  return serving ? times(serving.label, entry.qty) : `${entry.grams} ${food?.liquid ? 'ml' : 'g'}`
}

// ─── New entries ─────────────────────────────────────────────────────────────

/** The `foodId` of an entry without a food, when only its calories are known. */
export const JUST_CALORIES = 'calories'

/** Something to log: as much of a food as last time, or one portion of it. */
export function newEntry(food: Food, slot: MealSlot, last?: FoodEntry): FoodEntry {
  const { servingId, qty } = last ? portionOf(last, food) : { servingId: food.defaultServingId, qty: 1 }
  return {
    id: newId(), at: Date.now(), foodId: food.id, name: food.name, servingId, qty,
    ...macrosFor(food, servingId, qty), slot,
  }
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
