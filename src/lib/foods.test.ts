import { describe, expect, it } from 'vitest'
import { SEED_FOODS } from './foods'

const food = (id: string) => SEED_FOODS.find(f => f.id === id)!

describe('the built-in foods', () => {
  it('all say where their numbers are from', () => {
    expect(SEED_FOODS.filter(f => !f.basis && !f.recipe).map(f => f.name)).toEqual([])
  })

  it('hold no more than 100 g of anything in 100 g', () => {
    expect(SEED_FOODS.filter(({ per100: { protein, carbs, fat } }) => protein + carbs + fat > 100.5).map(f => f.name)).toEqual([])
  })

  it('can each be logged by weight, and by portions that weigh something', () => {
    for (const { servings } of SEED_FOODS) {
      expect(servings.some(s => s.grams === 100)).toBe(true)
      expect(servings.every(s => s.grams > 0)).toBe(true)
      expect(new Set(servings.map(s => s.id)).size).toBe(servings.length)
    }
  })

  it('work a dish out from what goes in', () => {
    // 35 g of atta at 332 kcal and 9.6 g of protein makes a roti of 45 g.
    expect(food('atta').per100).toMatchObject({ kcal: 332, protein: 9.6 })
    expect(food('roti').per100).toMatchObject({ kcal: 258, protein: 7.5 })
    expect(food('roti').recipe).toMatchObject({ ingredients: [{ foodId: 'atta', grams: 35 }], grams: 45 })
  })

  it('share their kitchen measures', () => {
    const ids = (id: string) => food(id).servings.map(s => s.id)
    expect(ids('curd').slice(0, 2)).toEqual(['katori', 'bowl'])
    expect(ids('dal-toor')).toContain('katori')
    expect(ids('milk-cow').slice(0, 2)).toEqual(['glass', 'cup'])
  })
})
