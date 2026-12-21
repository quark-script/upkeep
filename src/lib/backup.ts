import { KEYS, LEGACY_PREFIX, PREFIX, allData, parseJSON, portable, replaceAll, writeJSON } from './storage'
import { downloadFile } from './download'
import { merge3 } from './merge'

type Data = Record<string, string>

export interface BackupFile {
  app: string
  /** `gainz-backup` files predate the rename and are still accepted. */
  kind: 'upkeep-backup' | 'gainz-backup'
  version: 1
  exportedAt: string
  /** Raw localStorage entries, values still JSON-encoded. Lossless by design. */
  data: Data
}

export type RestoreMode = 'replace' | 'merge'

/** How much a restore brought in. */
export interface RestoreResult {
  sessions: number
  measurements: number
  /** Everything else, counted by key: a day of food, a list of medicines. */
  other: number
}

// ─── Making one ──────────────────────────────────────────────────────────────

// A copy of every value as it's stored. The JSON and CSV reports are for reading;
// this is the one that can put the app back the way it was.
export function backupToJSON(data = portable(allData())): string {
  const file: BackupFile = {
    app: 'Upkeep',
    kind: 'upkeep-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  }
  return JSON.stringify(file, null, 2)
}

export function downloadBackup(): void {
  downloadFile(backupToJSON(), 'backup', 'json')
  writeJSON(KEYS.LAST_BACKUP, Date.now())
}

// ─── Restoring one ───────────────────────────────────────────────────────────

/** What a backup file holds, under today's key names. */
function contents(text: string): Data {
  const file = parseJSON<Partial<BackupFile> | null>(text, null)
  const known = file?.kind === 'upkeep-backup' || file?.kind === 'gainz-backup'
  if (!known || !file.data || Object.values(file.data).some(value => typeof value !== 'string')) {
    throw new Error('Not an Upkeep backup file. Use a file created by "Download backup".')
  }
  const data: Data = {}
  for (const [key, value] of Object.entries(file.data)) {
    if (key.startsWith(PREFIX)) data[key] = value
    else if (key.startsWith(LEGACY_PREFIX)) data[PREFIX + key.slice(LEGACY_PREFIX.length)] = value
  }
  if (Object.keys(portable(data)).length === 0) throw new Error("There's nothing in that backup.")
  return portable(data)
}

function list(raw: string | undefined): Record<string, unknown>[] {
  const value = parseJSON<unknown>(raw ?? null, [])
  return Array.isArray(value) ? value : []
}

/** `mine`, plus whatever `theirs` has under an id or date that isn't in it. */
function addMissing(mine: string, theirs: string, field: 'id' | 'date'): string {
  const here = list(mine)
  const seen = new Set(here.map(item => item[field]))
  const added = list(theirs).filter(item => item?.[field] && !seen.has(item[field]))
  return added.length ? JSON.stringify([...here, ...added]) : mine
}

/** One value from both sides. This device wins where they disagree. */
function mergeValue(key: string, mine: string, theirs: string): string {
  if (key === KEYS.SESSIONS) return addMissing(mine, theirs, 'id')
  if (key === KEYS.MEASUREMENTS) return addMissing(mine, theirs, 'date')
  return merge3(null, mine, theirs, 'local')
}

/**
 * The data migrations both sides have been through. A backup from before one
 * holds records in the old form, so it has to run again over the merged data.
 */
function sharedMigrations(mine: Data, theirs: Data): string {
  const done = parseJSON<Record<string, number>>(theirs[KEYS.MIGRATIONS] ?? null, {})
  return JSON.stringify(Object.fromEntries(
    Object.entries(parseJSON<Record<string, number>>(mine[KEYS.MIGRATIONS] ?? null, {})).filter(([id]) => id in done)))
}

/**
 * Restore a backup file. A backup that can't be read or doesn't fit changes nothing.
 *   replace: the backup takes the place of everything here
 *   merge:   everything here stays, and only what's missing is added
 */
export function restoreBackup(text: string, mode: RestoreMode): RestoreResult {
  const theirs = contents(text)
  const mine = mode === 'merge' ? allData() : {}

  const next = { ...mine }
  for (const [key, value] of Object.entries(theirs)) {
    next[key] = key in mine ? mergeValue(key, mine[key], value) : value
  }
  if (mode === 'merge') next[KEYS.MIGRATIONS] = sharedMigrations(mine, theirs)

  replaceAll(next)

  const added = (key: string) => list(next[key]).length - list(mine[key]).length
  const counted: string[] = [KEYS.SESSIONS, KEYS.MEASUREMENTS, KEYS.MIGRATIONS]
  return {
    sessions: added(KEYS.SESSIONS),
    measurements: added(KEYS.MEASUREMENTS),
    other: Object.keys(theirs).filter(key => !counted.includes(key) && next[key] !== mine[key]).length,
  }
}
