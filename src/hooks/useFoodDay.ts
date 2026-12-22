import { KEYS } from '../lib/storage'
import type { FoodEntry } from '../lib/types'
import { useLocalStorage } from './useLocalStorage'

/** What was eaten on a day, and how to change it. */
export function useFoodDay(date: string) {
  const [entries, setEntries] = useLocalStorage<FoodEntry[]>(KEYS.foodDay(date), [])
  return {
    entries,
    /** Add entries, or replace the ones that are there. False if that couldn't be saved. */
    put: (...changed: FoodEntry[]) => setEntries(prev => [
      ...prev.map(e => changed.find(c => c.id === e.id) ?? e),
      ...changed.filter(c => !prev.some(e => e.id === c.id)),
    ]),
    remove: (...ids: string[]) => setEntries(prev => prev.filter(e => !ids.includes(e.id))),
  }
}
