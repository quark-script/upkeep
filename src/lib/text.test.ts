import { describe, expect, it } from 'vitest'
import { toNumber } from './text'

describe('a typed number', () => {
  it('reads a decimal comma as well as a dot', () => {
    expect(['72.5', '72,5', ' 72 ', '0', '7,'].map(toNumber)).toEqual([72.5, 72.5, 72, 0, 7])
  })

  it('is nothing when it is blank, negative or not a number', () => {
    expect(['', ' ', '-1', 'abc', '7.5.1'].map(toNumber)).toEqual([null, null, null, null, null])
  })
})
