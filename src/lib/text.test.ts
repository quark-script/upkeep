import { describe, expect, it } from 'vitest'
import { sameName, toNumber } from './text'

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
