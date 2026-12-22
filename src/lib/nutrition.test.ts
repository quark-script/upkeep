import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SEED_FOODS } from './foods'
import {
  clearTargets, deleteFood, foodById, foodOf, habits, isFullDay, JUST_CALORIES, kcalStatus, macrosFor, newEntry,
  pastMeals, portionLabel, portionOf, saveFood, setTargets, targets,
} from './nutrition'
import { KEYS, readJSON, writeJSON } from './storage'
import type { Food, FoodEntry, MealSlot } from './types'
import { memoryStorage } from './__fixtures__/memoryStorage'

describe('nutrition targets', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('leaves a new user without calorie or macro targets', () => {
    expect(targets()).toBeNull()
  })

  it('keeps legacy targets visible when migration storage is unavailable', () => {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify({ name: 'Existing user' }))
    localStorage.setItem(KEYS.MEASUREMENTS, JSON.stringify([
      { date: '2026-09-01', weight: 70, bmr: 1_600 },
    ]))

    expect(targets()).toEqual({
      kcal: 2_600, protein: 112, carbs: 376, fat: 72,
    })
  })

  it('returns only targets the user explicitly saved', () => {
    setTargets({
      kcal: 2_100,
      protein: 120,
      carbs: 250,
      fat: 70,
    })

    expect(targets()).toEqual({
      kcal: 2_100, protein: 120, carbs: 250, fat: 70,
    })
  })

  it('clears targets without restoring preset assumptions', () => {
    setTargets({ kcal: 2_100, protein: 120, carbs: 250, fat: 70 })

    clearTargets()

    expect(targets()).toBeNull()
    expect(JSON.parse(localStorage.getItem(KEYS.TARGET_SETUP)!)).toBe(1)
  })
})

describe('logging', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  const eat = (date: string, slot: MealSlot, ...foods: [id: string, qty: number][]) => {
    const before = readJSON<FoodEntry[]>(KEYS.foodDay(date), [])
    writeJSON(KEYS.foodDay(date), [...before, ...foods.map(([id, qty], i) => {
      const food = foodById(id)!
      return { ...newEntry(food, slot), qty, ...macrosFor(food, food.defaultServingId, qty), at: before.length + i }
    })])
  }

  it('puts what is eaten most at this meal first, in the amount from last time', () => {
    eat('2026-12-20', 'lunch', ['roti', 2], ['curd', 1])
    eat('2026-12-21', 'lunch', ['roti', 3])
    eat('2026-12-21', 'breakfast', ['roti', 1], ['egg', 2], ['egg', 2], ['egg', 2])
    const usual = [...habits('lunch', '2026-12-22').values()]
    expect(usual.map(h => [h.last.foodId, h.last.qty])).toEqual([['roti', 3], ['curd', 1], ['egg', 2]])
  })

  it('forgets foods that were deleted or not eaten for a month', () => {
    const own = { ...foodById('roti')!, id: 'custom:1', source: 'custom' as const }
    saveFood(own)
    eat('2026-12-21', 'lunch', ['custom:1', 1])
    eat('2026-11-21', 'lunch', ['curd', 1])
    expect([...habits('lunch', '2026-12-22').keys()]).toEqual(['custom:1'])
    deleteFood('custom:1')
    expect(habits('lunch', '2026-12-22').size).toBe(0)
  })

  it('offers each past meal once, by what its foods are now', () => {
    eat('2026-12-19', 'dinner', ['curd', 1], ['roti', 1])
    eat('2026-12-20', 'dinner', ['rice-cooked', 1], ['rajma', 1])
    eat('2026-12-21', 'dinner', ['roti', 2], ['curd', 1])
    eat('2026-12-21', 'lunch', ['egg', 2], ['bread-brown', 1])
    const roti = foodById('roti')!
    saveFood({ ...roti, per100: { ...roti.per100, kcal: 200 } })
    const meals = pastMeals('dinner', '2026-12-22')
    expect(meals.map(m => m.date)).toEqual(['2026-12-21', '2026-12-20'])
    expect(meals[0].entries.map(e => [e.foodId, e.qty, e.slot])).toEqual([['roti', 2, 'dinner'], ['curd', 1, 'dinner']])
    expect(meals[0].entries[0].macros.kcal).toBe(macrosFor(foodById('roti')!, roti.defaultServingId, 2).macros.kcal)
    expect(pastMeals('breakfast', '2026-12-22')).toEqual([])
  })

  it('counts a day with half its calories, unless you said otherwise', () => {
    const say = (full: boolean) => writeJSON(KEYS.FULL_DAYS, { '2026-12-21': full })
    setTargets({ kcal: 800, protein: 0, carbs: 0, fat: 0 })
    expect(isFullDay('2026-12-21')).toBe(false)
    eat('2026-12-21', 'lunch', ['rice-cooked', 1])
    expect(isFullDay('2026-12-21')).toBe(false)
    say(true)
    expect(isFullDay('2026-12-21')).toBe(true)
    localStorage.removeItem(KEYS.FULL_DAYS)
    eat('2026-12-21', 'dinner', ['rice-cooked', 2])
    expect(isFullDay('2026-12-21')).toBe(true)
    say(false)
    expect(isFullDay('2026-12-21')).toBe(false)
  })

  it('says how much in words', () => {
    const roti = foodById('roti')!
    const label = (qty: number, servingId?: string) =>
      portionLabel({ ...newEntry(roti, 'lunch'), qty, servingId, ...macrosFor(roti, servingId, qty) })
    expect(label(3, roti.defaultServingId)).toBe('3 rotis')
    expect(label(90)).toBe('90 g')
    expect(portionLabel({ ...newEntry(roti, 'lunch'), foodId: JUST_CALORIES, grams: 0 })).toBe('Just calories')
  })
})

describe('foods', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  const curry: Food = {
    id: 'custom:1', name: 'Curry', source: 'custom', createdAt: 0,
    per100: { kcal: 130, protein: 6, carbs: 12, fat: 6 },
    servings: [{ id: 'bowl', label: '1 bowl', grams: 180 }, { id: '100', label: '100 g', grams: 100 }],
    defaultServingId: 'bowl',
  }
  const eaten: FoodEntry = {
    id: 'e', foodId: curry.id, name: 'Curry', servingId: 'bowl', qty: 1.5, slot: 'lunch', at: 0,
    ...macrosFor(curry, 'bowl', 1.5),
  }

  it('can still be edited in the diary after they are deleted', () => {
    expect(foodById(curry.id)).toBeUndefined()
    const food = foodOf(eaten)
    const { servingId, qty } = portionOf(eaten, food)
    expect({ name: food.name, servingId, qty }).toEqual({ name: 'Curry', servingId: undefined, qty: 270 })
    expect(macrosFor(food, servingId, qty)).toEqual({ grams: eaten.grams, macros: eaten.macros })
  })

  it('go by weight when the portion they were logged with is gone', () => {
    saveFood(curry)
    expect(portionOf(eaten, foodOf(eaten))).toEqual({ servingId: 'bowl', qty: 1.5 })
    saveFood({ ...curry, servings: curry.servings.slice(1), defaultServingId: '100' })
    expect(portionOf(eaten, foodOf(eaten))).toEqual({ qty: 270 })
  })

  it('keep a portion that the table no longer has, as so many of one', () => {
    const roti = foodById('roti')!
    const old = (servingId: string, grams: number) => portionLabel({ ...eaten, foodId: 'roti', servingId, qty: 1, grams })
    expect(old('roti:2-rotis', 2 * roti.servings[0].grams)).toBe('2 rotis')
    expect(old('roti:1-bowl', 150)).toBe('150 g')
  })

  it('come in your own katoris once you have measured them', () => {
    const logged = newEntry(foodById('dal-toor')!, 'lunch')
    expect(logged).toMatchObject({ servingId: 'katori', grams: 155 })
    const own = { ...foodById('dal-toor')!, id: 'custom:1', name: 'My dal', source: 'custom' as const }
    saveFood(own)
    writeJSON(KEYS.KITCHEN, { katori: 180 })

    expect(newEntry(foodById('dal-toor')!, 'lunch', logged)).toMatchObject({ servingId: 'katori', qty: 1, grams: 186 })
    // What you logged stays as it was, and so do the foods you added.
    expect([portionLabel(logged), logged.grams]).toEqual(['1 katori', 155])
    expect(foodById('custom:1')!.servings).toEqual(own.servings)
    expect(foodById('egg')!.servings).toEqual(SEED_FOODS.find(f => f.id === 'egg')!.servings)
  })

  it('keep a correction to a built-in one apart from your own', () => {
    const milk = foodById('milk-toned')!
    expect(milk.basis).toBeTruthy()
    saveFood({ ...milk, per100: { ...milk.per100, kcal: 50 } })
    // The numbers are yours now, whatever the built-in ones were based on.
    expect(foodById('milk-toned')).toMatchObject({ per100: { kcal: 50 }, basis: undefined })
    expect(readJSON(KEYS.FOODS, [])).toEqual([])
  })

  it('put a day under, at or over its calories', () => {
    expect([1999, 2000, 2100, 2101].map(kcal => kcalStatus(kcal, 2000))).toEqual(['under', 'hit', 'hit', 'over'])
  })
})
