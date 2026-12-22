import { newId } from './id'
import { KEYS, readJSON } from './storage'
import type { Food, Macros, Portion, Recipe, Serving } from './types'

/** Round to one decimal: enough precision to be honest, few enough digits to read. */
export const r1 = (n: number) => Math.round(n * 10) / 10

// ─── Kitchen measures ────────────────────────────────────────────────────────

/** What the measures in the built-in foods hold, in ml. A cup is a teacup. */
export const KITCHEN = { katori: 150, bowl: 250, glass: 250, cup: 150 }

export type Kitchen = typeof KITCHEN

/** What yours hold: as above until you've measured them. */
export function kitchen(): Kitchen {
  return { ...KITCHEN, ...readJSON<Partial<Kitchen>>(KEYS.KITCHEN, {}) }
}

/** A built-in food in your own measures. */
export function inKitchen(food: Food, own: Kitchen): Food {
  const size = (id: string) => (id in KITCHEN ? own[id as keyof Kitchen] / KITCHEN[id as keyof Kitchen] : 1)
  return { ...food, servings: food.servings.map(s => ({ ...s, grams: r1(s.grams * size(s.id)) })) }
}

// ─── Recipes ─────────────────────────────────────────────────────────────────

/** What 100 g of a dish holds, by all that went into it. */
export function per100Of({ ingredients, grams }: Recipe): Macros {
  const of = (key: keyof Macros) => ingredients.reduce((sum, i) => sum + i.macros[key], 0) * 100 / grams
  return { kcal: Math.round(of('kcal')), protein: r1(of('protein')), carbs: r1(of('carbs')), fat: r1(of('fat')) }
}

/** What a recipe can be counted in: a built-in dish in its own portions, one of yours in any there are. */
export function unitsOf(food?: Food): Serving[] {
  const own = food?.servings.filter(s => s.label.startsWith('1 ')) ?? []
  if (food?.source === 'seed' && own.length > 0) return own
  const measures = [...Object.entries(kitchen()), ['piece', 0] as const]
  return [...own, ...measures
    .filter(([id]) => !own.some(s => s.id === id))
    .map(([id, grams]) => ({ id, label: `1 ${id}`, grams }))]
}

/** How many pieces a recipe makes, if it's a dish that comes in pieces: 1 roti, 6 idlis. */
export function piecesOf(food?: Food): { unit: Serving; count: number } | undefined {
  for (const unit of food?.recipe ? unitsOf(food) : []) {
    const count = food!.recipe!.grams / unit.grams
    if (!(unit.id in KITCHEN) && Math.abs(count - Math.round(count)) < 0.001) return { unit, count: Math.round(count) }
  }
}

const weigh = (ingredients: Portion[]) => ingredients.reduce((sum, i) => sum + i.grams, 0)

/**
 * The dish a recipe makes, from what goes in and either what it all weighs or how many
 * of a portion it is. A katori has a size, so six of them have a weight. Pieces weigh
 * what went in. A dish based on another takes up or loses as much water as that one.
 */
export function cook(
  ingredients: Portion[],
  { unit, count, grams: weighed }: { unit: Serving; count: number | null; grams: number | null },
  from?: Food,
): Pick<Food, 'per100' | 'servings' | 'defaultServingId' | 'recipe' | 'liquid'> | null {
  const goesIn = weigh(ingredients)
  const cooked = from?.recipe ? from.recipe.grams * goesIn / weigh(from.recipe.ingredients) : count ? goesIn : 0
  const grams = Math.round(weighed || (count && unit.id in KITCHEN ? count * unit.grams : cooked))
  if (goesIn === 0 || grams === 0) return null

  const liquid = from ? from.liquid : unit.id === 'glass' || unit.id === 'cup'
  const portion = { ...unit, grams: count ? grams / count : unit.grams }
  const servings = from?.servings ?? [{ id: newId(), label: liquid ? '100 ml' : '100 g', grams: 100 }]
  const all = servings.some(s => s.id === unit.id)
    ? servings.map(s => (s.id === unit.id ? portion : s))
    : [portion, ...servings].filter(s => s.grams > 0)
  return {
    per100: per100Of({ ingredients, grams }),
    servings: all,
    defaultServingId: all.find(s => s.id === from?.defaultServingId)?.id ?? all[0].id,
    recipe: { ingredients, grams },
    liquid,
  }
}
