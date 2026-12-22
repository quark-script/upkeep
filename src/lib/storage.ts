// Every key this app owns lives under one prefix, so backup, export and reset
// can find them all without guessing.
export const PREFIX = 'upkeep:'

/** The app's previous name: data written before the rename still uses it. */
export const LEGACY_PREFIX = 'gainz:'

export const KEYS = {
  PROFILE: `${PREFIX}profile`,
  SESSIONS: `${PREFIX}sessions`,
  EXERCISES: `${PREFIX}exercises`,
  EXERCISE_PREFS: `${PREFIX}exercise-prefs`,
  DAY_PLAN: `${PREFIX}day-plan`,
  SKIP_STREAKS: `${PREFIX}skip-streaks`,
  MIGRATIONS: `${PREFIX}migrations`,
  FOODS: `${PREFIX}foods`,
  FOOD_PREFS: `${PREFIX}food-prefs`,
  FULL_DAYS: `${PREFIX}full-days`,
  KITCHEN: `${PREFIX}kitchen`,
  TARGETS: `${PREFIX}macro-targets`,
  TARGET_SETUP: `${PREFIX}target-setup-version`,
  SETTINGS: `${PREFIX}settings`,
  MEASUREMENTS: `${PREFIX}measurements`,
  PROTEIN_CUSTOM: `${PREFIX}protein:custom`,
  REST_END: `${PREFIX}rest-end`,
  LAST_BACKUP: `${PREFIX}last-backup`,
  SYNC_STATE: `${PREFIX}sync-state`,
  SYNC_OVERWRITE: `${PREFIX}sync-overwrite`,
  MEDICINES: `${PREFIX}medicines`,
  SKINCARE: `${PREFIX}skincare`,
  DAILY_SECTION: `${PREFIX}daily-section`,
  INSTALL_DISMISSED: `${PREFIX}install-dismissed`,
  foodDay:      (date: string) => `${PREFIX}food:${date}`,
  proteinDay:   (date: string) => `${PREFIX}protein:${date}`,
  proteinExtra: (date: string) => `${PREFIX}protein-extra:${date}`,
  sleepDay:     (date: string) => `${PREFIX}sleep:${date}`,
  dayOverride:  (date: string) => `${PREFIX}day-override:${date}`,
  workoutDraft: (date: string) => `${PREFIX}workout-draft:${date}`,
  medsDay:      (date: string) => `${PREFIX}meds-day:${date}`,
  skinDay:      (date: string) => `${PREFIX}skin-day:${date}`,
} as const

/** Prefixes for the per-day key families, used when scanning storage. */
export const DAY_PREFIXES = {
  food:    `${PREFIX}food:`,
  protein: `${PREFIX}protein:`,
  sleep:   `${PREFIX}sleep:`,
  meds:    `${PREFIX}meds-day:`,
  skin:    `${PREFIX}skin-day:`,
  draft:   `${PREFIX}workout-draft:`,
} as const

// ─── Device-only keys ────────────────────────────────────────────────────────

// About this device rather than about you: never synced, backed up or restored.
//
// `SYNC_STATE` is load-bearing here: it records which keys this device has
// already pushed to the cloud. Carrying it onto another device, or restoring
// it onto a fresh install, would convince that device everything was already
// uploaded, and it would never seed.
//
// `REST_END` is from a rest timer that is gone. Older devices can still hold it.
const DEVICE_KEYS = new Set<string>([
  KEYS.REST_END, KEYS.LAST_BACKUP, KEYS.SYNC_STATE, KEYS.SYNC_OVERWRITE,
  KEYS.DAILY_SECTION, KEYS.INSTALL_DISMISSED,
])

// Pre-migration snapshots are a local undo buffer, not portable data: they hold
// a full copy of everything else, so carrying them would roughly double every
// backup for no gain on the other device.
// `KEYS.MIGRATIONS` is deliberately NOT here: without it a restore onto a fresh
// install would re-run every migration against already-migrated data.
export const SNAPSHOT_PREFIX = `${PREFIX}snapshot:`

export function deviceOnly(key: string): boolean {
  return DEVICE_KEYS.has(key) || key.startsWith(SNAPSHOT_PREFIX)
}

// ─── Reading and writing ─────────────────────────────────────────────────────
// Screens go through these, so whatever shows a value redraws when it changes,
// and a value that couldn't be saved is never passed over in silence.

const listeners = new Set<() => void>()

/** Hear about every change to storage, whoever made it. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function parseJSON<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  return parseJSON(readRaw(key), fallback)
}

/** Save a value. False when it couldn't be saved, usually because storage is full. */
export function writeJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (err) {
    console.warn(`could not save "${key}"`, err)
    saveFailed()
    return false
  }
  notify()
  return true
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch (err) {
    console.warn(`could not remove "${key}"`, err)
  }
  notify()
}

let saveFailed = () => {}

/** Set what happens when a value can't be saved. */
export function onSaveFailed(handler: () => void): void {
  saveFailed = handler
}

// ─── Changes from outside ────────────────────────────────────────────────────
// A sync pull or another tab changes storage behind the open screen's back. The
// count goes up each time, and App rebuilds the screens when it does: some read
// storage only as they open, and would otherwise save an old copy over the change.

let outside = 0

export function outsideChanges(): number {
  return outside
}

export function changedOutside(): void {
  outside++
  notify()
}

export function watchOtherTabs(): void {
  window.addEventListener('storage', e => {
    // A null key is another tab clearing everything.
    if (e.key == null || (e.key.startsWith(PREFIX) && !deviceOnly(e.key))) changedOutside()
  })
}

// ─── Everything at once ──────────────────────────────────────────────────────

/** Everything the app keeps in this browser, as stored, by key. */
export function allData(): Record<string, string> {
  return Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith(PREFIX) || key.startsWith(LEGACY_PREFIX))
    .map(key => [key, localStorage.getItem(key)!]))
}

/** The part that's worth taking elsewhere. */
export function portable(data: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(data).filter(([key]) => !deviceOnly(key)))
}

/**
 * Put `next` in place of everything the app keeps. All or nothing: if it doesn't
 * fit, what was there goes back and this throws.
 */
export function replaceAll(next: Record<string, string>): void {
  const before = allData()
  try {
    write(next)
  } catch (err) {
    console.warn('could not replace the stored data', err)
    write(before)
    throw new Error("There isn't enough room in this browser for that. Nothing was changed.")
  }
  notify()
}

// Everything that changes goes before anything is written, so there's never more
// stored than there will be at the end, and putting it back always fits.
function write(data: Record<string, string>): void {
  for (const [key, value] of Object.entries(allData())) {
    if (data[key] !== value) localStorage.removeItem(key)
  }
  for (const [key, value] of Object.entries(data)) {
    if (localStorage.getItem(key) == null) localStorage.setItem(key, value)
  }
}

// ─── The old prefix ──────────────────────────────────────────────────────────

/**
 * One-time rename of `gainz:*` keys to `upkeep:*`.
 *
 * Each key is copied and its original deleted immediately, one at a time, so
 * progress is monotonic: a failure part-way through leaves every key either
 * fully migrated or still under the old name, never both. Doing it key-by-key
 * also keeps peak usage flat, since the copy would otherwise briefly double
 * every value, the most likely way to hit the quota in the first place.
 *
 * Anything left behind is picked up on the next load, because the loop skips
 * keys already present under the new prefix.
 */
export function migrateLegacyKeys(): number {
  let legacy: string[]
  try {
    legacy = Object.keys(localStorage).filter(k => k.startsWith(LEGACY_PREFIX))
  } catch {
    return 0
  }
  if (legacy.length === 0) return 0

  let migrated = 0
  for (const oldKey of legacy) {
    try {
      const newKey = PREFIX + oldKey.slice(LEGACY_PREFIX.length)
      const value = localStorage.getItem(oldKey)
      // Never clobber data already written under the new name; the stale
      // original is still safe to drop.
      if (value != null && localStorage.getItem(newKey) == null) {
        localStorage.setItem(newKey, value)
        migrated++
      }
      localStorage.removeItem(oldKey)
    } catch (err) {
      // Leave this key (and the rest) for the next load rather than losing it.
      console.warn(`storage migration stopped at "${oldKey}"`, err)
      break
    }
  }
  return migrated
}
