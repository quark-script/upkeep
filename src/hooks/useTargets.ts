import { useMemo } from 'react'
import { targets } from '../lib/nutrition'
import { KEYS } from '../lib/storage'
import type { MacroTargets } from '../lib/types'
import { useLocalStorage } from './useLocalStorage'

/** The daily targets, kept up to date while they change. */
export function useTargets(): MacroTargets | null {
  const [stored] = useLocalStorage<unknown>(KEYS.TARGETS, null)
  return useMemo(() => targets(), [stored])
}
