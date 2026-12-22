import type { Macros, Recipe } from './types'

/** Round to one decimal: enough precision to be honest, few enough digits to read. */
export const r1 = (n: number) => Math.round(n * 10) / 10

/** What 100 g of a dish holds, by all that went into it. */
export function per100Of({ ingredients, grams }: Recipe): Macros {
  const of = (key: keyof Macros) => ingredients.reduce((sum, i) => sum + i.macros[key], 0) * 100 / grams
  return { kcal: Math.round(of('kcal')), protein: r1(of('protein')), carbs: r1(of('carbs')), fat: r1(of('fat')) }
}
