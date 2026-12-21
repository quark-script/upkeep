import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KEYS, SNAPSHOT_PREFIX, deviceOnly, onSaveFailed, readJSON, subscribe, writeJSON } from './storage'
import { memoryStorage } from './__fixtures__/memoryStorage'

describe('storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('reads back what was saved, and tells whoever is showing it', () => {
    const heard = vi.fn()
    const stop = subscribe(heard)

    expect(writeJSON(KEYS.PROFILE, { name: 'Asha' })).toBe(true)
    expect(readJSON(KEYS.PROFILE, null)).toEqual({ name: 'Asha' })
    expect(heard).toHaveBeenCalledTimes(1)

    stop()
    writeJSON(KEYS.PROFILE, { name: 'Ravi' })
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('falls back when a value is missing or unreadable', () => {
    localStorage.setItem(KEYS.SESSIONS, '{oops')
    expect(readJSON(KEYS.SESSIONS, [])).toEqual([])
    expect(readJSON(KEYS.FOODS, [])).toEqual([])
  })

  it('reports a value it could not save and keeps the old one', () => {
    vi.stubGlobal('localStorage', memoryStorage(60))
    const failed = vi.fn()
    onSaveFailed(failed)
    writeJSON(KEYS.PROFILE, { name: 'Asha' })

    expect(writeJSON(KEYS.PROFILE, { name: 'A'.repeat(100) })).toBe(false)
    expect(failed).toHaveBeenCalledTimes(1)
    expect(readJSON(KEYS.PROFILE, null)).toEqual({ name: 'Asha' })
  })

  it('knows which keys belong to this device alone', () => {
    expect(deviceOnly(KEYS.SYNC_STATE)).toBe(true)
    expect(deviceOnly(`${SNAPSHOT_PREFIX}protein-days-v1`)).toBe(true)
    expect(deviceOnly(KEYS.MIGRATIONS)).toBe(false)
    expect(deviceOnly(KEYS.SESSIONS)).toBe(false)
  })
})
