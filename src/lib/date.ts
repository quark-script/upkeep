import { format, formatDistanceToNowStrict, parseISO, subDays } from 'date-fns'

// Local-timezone date key (yyyy-MM-dd). Use this everywhere instead of
// `toISOString().split('T')[0]`, which is UTC and can be off by a day.
export function dateKey(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

export function todayKey(): string {
  return dateKey(new Date())
}

// Parse a yyyy-MM-dd key back to a local Date (midnight local).
export function parseKey(k: string): Date {
  return parseISO(k)
}

export function dayBefore(key: string): string {
  return dateKey(subDays(parseKey(key), 1))
}

// The `n` calendar days up to `today`, newest first.
export function lastDays(today: string, n: number): string[] {
  const end = parseKey(today)
  return Array.from({ length: n }, (_, i) => dateKey(subDays(end, i)))
}

/** "3 days ago", or "just now" within the first minute. */
export function ago(ms: number): string {
  return Date.now() - ms < 60_000 ? 'just now' : `${formatDistanceToNowStrict(ms)} ago`
}
