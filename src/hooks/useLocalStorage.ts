import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import { parseJSON, readRaw, subscribe, writeJSON } from '../lib/storage'

/**
 * A stored value and its setter, which returns false if the value couldn't be saved.
 *
 * Storage is the only copy: every component showing a key redraws when it's
 * written, and an update built on the previous value gets what is stored now,
 * not what this component last drew. The write happens right away, so it also
 * lands from a component that closes as it saves.
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  const initial = useRef(initialValue).current
  const raw = useSyncExternalStore(subscribe, () => readRaw(key))
  const value = useMemo(() => parseJSON(raw, initial), [raw, initial])

  const setValue = useCallback(
    (next: T | ((prev: T) => T)): boolean =>
      writeJSON(key, next instanceof Function ? next(parseJSON(readRaw(key), initial)) : next),
    [key, initial],
  )

  return [value, setValue] as const
}
