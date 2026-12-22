import { beforeEach, describe, expect, it, vi } from 'vitest'
import { foodById, saveFood } from './nutrition'
import { searchFoods, stillToFind } from './search'
import { memoryStorage } from './__fixtures__/memoryStorage'

const names = (query: string, eaten: string[] = []) =>
  searchFoods(query, { eaten: new Map(eaten.map(id => [id, null])) }).map(f => f.name)

describe('searching for a food', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('puts what was typed exactly first, then the plainest', () => {
    expect(names('milk')[0]).toBe('Milk (cow, whole)')
    expect(names('eggs').slice(0, 2)).toEqual(['Egg (whole, boiled)', 'Egg (fried)'])
    expect(names('dal')[0]).toBe('Toor Dal (cooked)')
    expect(names('paneer')[0]).toBe('Paneer')
    // Raw food is for cooking with, so it comes last.
    expect(names('rice').at(-1)).toBe('Poha (dry)')
  })

  it('puts what you eat before its equals', () => {
    expect(names('milk', ['milk-toned'])[0]).toBe('Milk (toned)')
    expect(names('paneer', ['palak-paneer'])[0]).toBe('Paneer')
  })

  it('takes the words in any order, and together', () => {
    for (const typed of ['masala dosa', 'dosa masala', 'dosa mas', 'masaladosa']) expect(names(typed)[0]).toBe('Masala Dosa')
    expect(names('milk shake')[0]).toBe('Milkshake')
    expect(names('gajar ka halwa')).toEqual(['Gajar Halwa'])
    expect(names('boiled egg')).toEqual(['Egg (whole, boiled)', 'Egg White'])
  })

  it('puts what you cook with first for a recipe', () => {
    const forRecipe = (query: string) => searchFoods(query, { cooking: true }).map(f => f.name)
    expect(forRecipe('rice')[0]).toBe('Rice (raw)')
    expect(forRecipe('dal')[0]).toBe('Toor Dal (dry)')
    expect(forRecipe('milk')[0]).toBe('Milk (cow, whole)')
    expect(forRecipe('egg')[0]).toBe('Egg (raw)')
    expect(forRecipe('bread + butter').slice(0, 2)).toEqual(['White Bread', 'Butter'])
    // Few start from a finished dish.
    expect(forRecipe('dal').indexOf('Toor Dal (cooked)')).toBeGreaterThan(forRecipe('dal').indexOf('Chana / Chana Dal (dry)'))
  })

  it('forgives how a word is spelled', () => {
    expect(names('chappathi')[0]).toBe('Roti / Chapati')
    expect(names('biriyani')[0]).toBe('Chicken Biryani')
    expect(names('panner tika')[0]).toBe('Paneer Tikka')
    expect(names('aloo pratha')).toEqual(['Aloo Paratha'])
    for (const typed of ['chocolat', 'choclate', 'chocalate', 'chocoolate', 'choocolate', 'chocoalte']) {
      expect(names(typed)).toContain('Dark Chocolate')
    }
  })

  it('only guesses when nothing matches as typed', () => {
    expect(names('kheer')).toEqual(['Kheer', 'Cucumber'])
    expect(names('chai')).not.toContain('Chia Seeds')
    expect(names('tea')).not.toContain('Rice (cooked)')
  })

  it('never lets a guess hide what matches', () => {
    expect(names('poha chai').slice(0, 2)).toEqual(['Poha (cooked)', 'Tea (with milk & sugar)'])
    expect(names('dahi roti').slice(0, 2)).toEqual(['Curd / Dahi', 'Roti / Chapati'])
  })

  it('finds each of several foods, in the order typed', () => {
    for (const typed of ['eggs + roti, jam', 'eggs roti jam', '2 eggs and 3 rotis with jam', 'egs rotti jaam']) {
      expect(names(typed).slice(0, 3)).toEqual(['Egg (whole, boiled)', 'Roti / Chapati', 'Jam'])
    }
    // Chicken curry is a food, so it isn't chicken fried rice.
    expect(names('chicken curry rice').slice(0, 2)).toEqual(['Chicken Curry', 'Rice (cooked)'])
    expect(names('chai bisket').slice(0, 2)).toEqual(['Tea (with milk & sugar)', 'Marie Biscuit'])
  })

  it('takes a word for a food only when one is called that', () => {
    // White is in the name of a bread, small is a letter from salmon, and creamy sounds like cream.
    for (const typed of ['white banana', '1 small banana', 'one banana', 'mashed banana', 'creamy banana']) {
      expect(names(typed)[0]).toBe('Banana')
    }
    expect(names('sugar free chai')).toEqual(['Tea (with milk, no sugar)'])
  })

  it('puts a dish that is all of them first', () => {
    expect(names('penut butter + bread + ghee').slice(0, 4))
      .toEqual(['Bread, Peanut Butter and Ghee', 'Peanut Butter', 'White Bread', 'Ghee'])
    expect(names('peanut butter bread ghee')[0]).toBe('Bread, Peanut Butter and Ghee')
    expect(names('dal rice')).toEqual(['Dal Chawal'])
  })

  it('keeps what was typed until there is one of each', () => {
    const left = (query: string, ...picked: string[]) => stillToFind(query, picked, {})
    expect(left('eggs + bread', 'egg')).toBe('eggs + bread')
    expect(left('eggs + bread', 'egg', 'bread-brown')).toBe('')
    expect(left('eggs', 'egg')).toBe('')
    // A new food can have any name.
    expect(left('eggs + bread', 'custom:1')).toBe('')
  })

  it('leaves out a word or a number no food has', () => {
    expect(names('amul butter')[0]).toBe('Butter')
    expect(names('2 eggs')[0]).toBe('Egg (whole, boiled)')
    expect(names('1 plate poha')[0]).toBe('Poha (cooked)')
    expect(names('100 g paneer')[0]).toBe('Paneer')
    expect(names('chicken 65')[0]).toBe('Chilli Chicken / Chicken 65')
  })

  it('finds nothing for nonsense', () => {
    expect([names(''), names('??'), names('qqqq')]).toEqual([[], [], []])
  })

  it('finds yours by name and brand', () => {
    saveFood({ ...foodById('curd')!, id: 'custom:1', name: 'Mishti Doi', brand: 'Mother Dairy', source: 'custom', aliases: undefined })
    expect(names('mishti')).toEqual(['Mishti Doi'])
    expect(names('mother dairy')).toEqual(['Mishti Doi'])
  })
})
