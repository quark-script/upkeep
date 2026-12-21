import { SEED_FOODS } from './foods'
import { KEYS, readJSON, readRaw, removeKey, writeJSON } from './storage'
import { normaliseName as norm, sameName } from './text'
import { latestBodyWeightKg, latestBmr } from './stats'
import type {
  Food, FoodEntry, Macros, MacroTargets, LegacyTargetOverrides, Settings, MealSlot,
} from './types'

const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

/** Re-exported because the protein migration matches legacy labels against food
 *  names and must use exactly the normalisation the search does. */
export { normaliseName as norm } from './text'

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
  // `lastUsedAt` is bookkeeping, not an edit: a food that has only been logged
  // must not read as "edited".
  return !!p && Object.keys(p).some(k => k !== 'lastUsedAt')
}

/** Drop the user's corrections, keeping their usage history. */
export function clearFoodPrefs(id: string): void {
  const all = readJSON<Record<string, Partial<Food>>>(KEYS.FOOD_PREFS, {})
  if (!all[id]) return
  const { lastUsedAt } = all[id]
  writeJSON(KEYS.FOOD_PREFS, { ...all, [id]: lastUsedAt !== undefined ? { lastUsedAt } : {} })
}

/** Foods eaten in the last `days` days, most recently used first. */
export function recentFoods(days = 30): Food[] {
  const cutoff = Date.now() - days * 86_400_000
  return resolveFoods()
    .filter(f => f.lastUsedAt !== undefined && f.lastUsedAt >= cutoff)
    .sort((a, b) => b.lastUsedAt! - a.lastUsedAt!)
}

/** Your foods and the built-in ones that match, best first. */
export function searchFoods(query: string, limit = 30): Food[] {
  const q = norm(query)
  const all = resolveFoods()
  if (!q) return recentFoods().slice(0, limit)

  const recentIds = new Set(recentFoods().map(f => f.id))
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
      Number(recentIds.has(b.f.id)) - Number(recentIds.has(a.f.id)) ||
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

// ─── A day's entries ─────────────────────────────────────────────────────────

export function dayEntries(date: string): FoodEntry[] {
  return readJSON<FoodEntry[]>(KEYS.foodDay(date), [])
}

/**
 * Record that a food was just used, so it surfaces in Recent next time.
 *
 * Called by whoever writes the day's entries. The day itself is persisted by
 * the component's `useLocalStorage`, which is the project's pattern for every
 * other Daily section and keeps the screen reactive, so this deliberately does
 * NOT write the entries too, rather than having two writers race for one key.
 */
export function touchFood(id: string): void {
  // Strictly increasing, not just `Date.now()`: two foods logged inside the same
  // millisecond would otherwise tie, and "most recently used" would order them
  // arbitrarily, which is exactly what happens when someone taps three Recent
  // tiles in a row.
  const foods = resolveFoods()
  if (!foods.some(f => f.id === id)) return   // deleted since it was logged
  const latest = foods.reduce((max, f) => Math.max(max, f.lastUsedAt ?? 0), 0)
  const at = Math.max(Date.now(), latest + 1)
  const own = userFoods().find(f => f.id === id)
  if (own) saveFood({ ...own, lastUsedAt: at })
  else setFoodPrefs(id, { lastUsedAt: at })
}

/**
 * True when a day's entries all came from the protein-checkbox migration.
 *
 * Those days only ever recorded which of a handful of supplements were ticked,
 * so their totals are a floor rather than a measurement. Showing them in an
 * average reads as a catastrophic deficit instead of "barely logged".
 */
export function isMigratedDay(date: string): boolean {
  const entries = dayEntries(date)
  return entries.length > 0 && entries.every(e => e.migrated)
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

export function entriesBySlot(date: string): Record<MealSlot, FoodEntry[]> {
  return groupBySlot(dayEntries(date))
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

export function hasCurrentTargetSetup(): boolean {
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
