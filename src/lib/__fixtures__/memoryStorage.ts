/**
 * A localStorage whose keys show up in `Object.keys`, like the real one.
 * `capacity` is how many characters it holds before writes fail.
 */
export function memoryStorage(capacity = Infinity): Storage {
  const store = {} as Record<string, string>
  const used = () => Object.entries(store).reduce((n, [k, v]) => n + k.length + v.length, 0)
  const methods = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      const before = k in store ? k.length + store[k].length : 0
      if (used() - before + k.length + v.length > capacity) throw new Error('QuotaExceededError')
      store[k] = v
    },
    removeItem: (k: string) => { delete store[k] },
    clear: () => { for (const k of Object.keys(store)) delete store[k] },
    key: (i: number) => Object.keys(store)[i] ?? null,
  }
  for (const [name, fn] of Object.entries(methods)) {
    Object.defineProperty(store, name, { value: fn, enumerable: false })
  }
  Object.defineProperty(store, 'length', { get: () => Object.keys(store).length, enumerable: false })
  return store as unknown as Storage
}
