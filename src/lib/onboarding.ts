import { markTargetSetupComplete } from './nutrition'
import { KEYS, readRaw, writeJSON } from './storage'

function writeEmptyListIfMissing(key: string): void {
  if (readRaw(key) == null) writeJSON(key, [])
}

/** Persist intentionally empty personal sections when onboarding finishes. */
export function initializeNewUserTracking(): void {
  writeEmptyListIfMissing(KEYS.MEDICINES)
  writeEmptyListIfMissing(KEYS.SKINCARE)
  markTargetSetupComplete()
}
