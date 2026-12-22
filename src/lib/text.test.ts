import { describe, expect, it } from 'vitest'
import { sameName, times, toNumber } from './text'

describe('two names', () => {
  it('are the same whatever the case, punctuation, accents or a plural', () => {
    expect(sameName('Upright Rows', 'upright row')).toBe(true)
    expect(sameName('T-Bar  Row', 't bar row')).toBe(true)
    expect(sameName('Purée', 'puree')).toBe(true)
    expect(sameName('Barbell Row', 'Cable Row')).toBe(false)
  })

  it('are told apart in every script', () => {
    expect(sameName('पनीर भुर्जी', 'मसाला डोसा')).toBe(false)
    expect(sameName('मसाला डोसा', ' मसाला  डोसा ')).toBe(true)
    expect(sameName('🔥', '💪')).toBe(false)
  })
})

describe('a typed number', () => {
  it('reads a decimal comma as well as a dot', () => {
    expect(['72.5', '72,5', ' 72 ', '0', '7,'].map(toNumber)).toEqual([72.5, 72.5, 72, 0, 7])
  })

  it('is nothing when it is blank, negative or not a number', () => {
    expect(['', ' ', '-1', 'abc', '7.5.1'].map(toNumber)).toEqual([null, null, null, null, null])
  })
})

describe('a portion eaten more than once', () => {
  it('reads like a person would say it', () => {
    expect(times('1 roti', 1)).toBe('1 roti')
    expect(times('1 roti', 3)).toBe('3 rotis')
    expect(times('1 glass', 2)).toBe('2 glasses')
    expect(times('1 katori', 0.5)).toBe('½ katori')
    expect(times('1 katori', 1.5)).toBe('1½ katoris')
    expect(times('1 tbsp', 2)).toBe('2 tbsp')
    expect(times('1 bowl (small)', 2)).toBe('2 bowl (small)')
    expect(times('100 g', 2)).toBe('2 × 100 g')
    expect(times('1 कटोरी', 2)).toBe('2 कटोरी')
  })
})
