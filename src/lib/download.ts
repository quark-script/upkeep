import { todayKey } from './date'

const TYPES = { json: 'application/json', csv: 'text/csv', md: 'text/markdown' }

/** Save text as a file: `upkeep-backup-2026-12-21.json`. */
export function downloadFile(content: string, name: string, kind: keyof typeof TYPES): void {
  const url = URL.createObjectURL(new Blob([content], { type: TYPES[kind] }))
  const link = document.createElement('a')
  link.href = url
  link.download = `upkeep-${name}-${todayKey()}.${kind}`
  link.click()
  // Safari reads the file some time after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
