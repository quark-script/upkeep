import { useSyncExternalStore } from 'react'
import { resolveFoods } from '../lib/nutrition'
import { subscribe } from '../lib/storage'

/** Every food there is, with the changes you make to them as you make them. */
export const useFoods = () => useSyncExternalStore(subscribe, resolveFoods)
