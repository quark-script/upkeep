import { beforeEach, describe, expect, it, vi } from 'vitest'
import { foodById, macrosFor, newPortion, saveFood } from './nutrition'
import { cook, piecesOf, unitsOf } from './recipe'
import { KEYS, writeJSON } from './storage'
import type { Food, Portion } from './types'
import { memoryStorage } from './__fixtures__/memoryStorage'

const some = (foodId: string, grams: number): Portion => {
  const food = foodById(foodId)!
  return { ...newPortion(food), servingId: undefined, qty: grams, ...macrosFor(food, undefined, grams) }
}
const unit = (id: string, food?: Food) => unitsOf(food).find(u => u.id.endsWith(id))!
const kcalIn = (dish: ReturnType<typeof cook>, id: string) =>
  macrosFor(dish!, dish!.servings.find(s => s.id.endsWith(id))!.id, 1).macros.kcal

describe('a recipe', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  // 446 + 40 + 123 kcal.
  const dal = () => [some('dal-toor-raw', 130), some('onion', 100), some('ghee', 14)]

  it('is counted in what it fills', () => {
    const dish = cook(dal(), { unit: unit('katori'), count: 5, grams: null })!
    expect(dish.recipe!.grams).toBe(750)
    expect(dish.servings.map(s => [s.label, s.grams])).toEqual([['1 katori', 150], ['100 g', 100]])
    expect(kcalIn(dish, 'katori')).toBeCloseTo(609 / 5, -0.5)
  })

  it('or weighed, or both', () => {
    const weighed = cook(dal(), { unit: unit('katori'), count: null, grams: 1000 })!
    expect(weighed.per100.kcal).toBe(61)
    expect(kcalIn(weighed, 'katori')).toBe(92)
    // Five katoris that weigh a kilo hold 200 g each.
    const both = cook(dal(), { unit: unit('katori'), count: 5, grams: 1000 })!
    expect(both.servings[0].grams).toBe(200)
  })

  it('goes by your own katori', () => {
    writeJSON(KEYS.KITCHEN, { katori: 200 })
    expect(cook(dal(), { unit: unit('katori'), count: 5, grams: null })!.recipe!.grams).toBe(1000)
  })

  it('makes pieces that weigh what went in', () => {
    const dish = cook([some('atta', 500)], { unit: unit('piece'), count: 14, grams: null })!
    expect(kcalIn(dish, 'piece')).toBe(119)
    // Opened again, it still makes 14.
    expect(piecesOf({ ...foodById('roti')!, ...dish, source: 'custom' })).toMatchObject({ unit: { id: 'piece' }, count: 14 })
  })

  it('needs something in it, and to know how much it makes', () => {
    expect(cook([], { unit: unit('katori'), count: 5, grams: null })).toBeNull()
    expect(cook(dal(), { unit: unit('katori'), count: null, grams: null })).toBeNull()
  })

  it('is measured in ml when it fills a glass', () => {
    const dish = cook([some('milk-toned', 200)], { unit: unit('glass'), count: 1, grams: null })!
    expect(dish).toMatchObject({ liquid: true, recipe: { grams: 250 } })
    expect(dish.servings[1].label).toBe('100 ml')
  })
})

describe('a built-in dish, the way you make it', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('is still one roti when it takes less flour', () => {
    const roti = foodById('roti')!
    const { unit, count } = piecesOf(roti)!
    expect([unit.label, count]).toEqual(['1 roti', 1])
    const dish = cook([some('atta', 28)], { unit, count, grams: null }, roti)!
    // Four fifths of the flour, so of the weight and the calories too.
    expect(dish.servings.find(s => s.id === unit.id)!.grams).toBe(36)
    expect(kcalIn(dish, 'roti')).toBe(93)
  })

  it('takes as much water as the typical one, until you say how much it makes', () => {
    const dal = foodById('dal-toor')!, { recipe } = dal
    expect(piecesOf(dal)).toBeUndefined()
    const twice = recipe!.ingredients.map(i => some(i.foodId, 2 * i.grams))
    const left = { unit: unitsOf(dal)[0], count: null, grams: null }
    expect(cook(twice, left, dal)!.recipe!.grams).toBe(2 * recipe!.grams)
    expect(cook(twice, { ...left, count: 4 }, dal)!.recipe!.grams).toBe(4 * 155)
  })

  it('is saved as only what differs, and is what the search finds', () => {
    const dal = foodById('dal-toor')!
    const dish = cook([...dal.recipe!.ingredients, some('ghee', 10)], { unit: unitsOf(dal)[0], count: null, grams: 600 }, dal)!
    saveFood({ ...dal, ...dish })
    expect(Object.keys(JSON.parse(localStorage.getItem(KEYS.FOOD_PREFS)!)['dal-toor'])).toEqual(['per100', 'recipe'])
    expect(foodById('dal-toor')).toMatchObject({ per100: dish.per100, recipe: { grams: 600 }, servings: dal.servings })
    expect(foodById('dal-toor')!.recipe!.typical).toBeUndefined()
    saveFood(dal)
    expect(localStorage.getItem(KEYS.FOOD_PREFS)).toBe('{}')
  })
})
