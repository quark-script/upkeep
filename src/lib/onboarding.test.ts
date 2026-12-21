import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initializeNewUserTracking } from './onboarding'
import { targets } from './nutrition'
import { KEYS } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'

describe('new-user tracking setup', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

  it('starts medicines, skincare, and nutrition targets empty', () => {
    initializeNewUserTracking()

    expect(JSON.parse(localStorage.getItem(KEYS.MEDICINES)!)).toEqual([])
    expect(JSON.parse(localStorage.getItem(KEYS.SKINCARE)!)).toEqual([])
    expect(targets()).toBeNull()
    expect(JSON.parse(localStorage.getItem(KEYS.TARGET_SETUP)!)).toBe(1)
  })

  it('does not replace routines already stored on the device', () => {
    const medicines = [{ id: 'my-medicine' }]
    const skincare = [{ id: 'my-skincare' }]
    localStorage.setItem(KEYS.MEDICINES, JSON.stringify(medicines))
    localStorage.setItem(KEYS.SKINCARE, JSON.stringify(skincare))

    initializeNewUserTracking()

    expect(JSON.parse(localStorage.getItem(KEYS.MEDICINES)!)).toEqual(medicines)
    expect(JSON.parse(localStorage.getItem(KEYS.SKINCARE)!)).toEqual(skincare)
  })
})
