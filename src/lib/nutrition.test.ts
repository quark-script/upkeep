import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearTargets, foodById, foodOf, kcalStatus, macrosFor, portionOf, recentFoods, saveFood, setTargets, targets, touchFood,
} from './nutrition'
import { KEYS, readJSON } from './storage'
import type { Food, FoodEntry } from './types'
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

  it('keep a correction to a built-in one apart from your own', () => {
    const milk = foodById('milk-toned')!
    saveFood({ ...milk, per100: { ...milk.per100, kcal: 50 } })
    expect(foodById('milk-toned')!.per100.kcal).toBe(50)
    expect(readJSON(KEYS.FOODS, [])).toEqual([])
  })

  it('come up as recent only while they exist', () => {
    touchFood(curry.id)
    expect(recentFoods()).toEqual([])
    saveFood(curry)
    touchFood(curry.id)
    expect(recentFoods().map(f => f.name)).toEqual(['Curry'])
  })

  it('put a day under, at or over its calories', () => {
    expect([1999, 2000, 2100, 2101].map(kcal => kcalStatus(kcal, 2000))).toEqual(['under', 'hit', 'hit', 'over'])
  })
})
