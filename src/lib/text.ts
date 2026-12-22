/**
 * One normaliser, shared by the exercise library and the food catalog.
 *
 * It lived in both modules and drifted: the exercise side stripped a trailing
 * plural and the food side did not, so "eggs", the single most-logged word in
 * the real data, matched nothing. Search and every migration that matches a
 * typed label must agree on what counts as the same name.
 *
 * Lowercase, without accents or punctuation, one space between words. Letters
 * of every script stay: with only a to z left, all names in Hindi were equal.
 * Deliberately does NOT reorder words: "shoulder press machine" and "shoulder
 * machine press" normalise differently and are reunited by an explicit alias,
 * not by the normaliser guessing at intent.
 */
export function normaliseName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * True when two typed names mean the same thing, ignoring a trailing plural on
 * either side: "2 eggs" and "Egg", "Upright Rows" and "upright row".
 *
 * A predicate rather than a canonical form because singularising is lossy:
 * "Dips" and "Shrugs" are named plural on purpose, and collapsing them would
 * make them collide with anything ending in the same stem.
 */
export function sameName(a: string, b: string): boolean {
  const x = normaliseName(a), y = normaliseName(b)
  if (!x || !y) return a.trim() === b.trim()   // nothing but symbols
  if (x === y) return true
  return x.replace(/s$/, '') === y.replace(/s$/, '')
}

/** A typed number, with a comma or a dot for decimals. Null unless it's zero or more. */
export function toNumber(raw: string): number | null {
  const text = raw.trim().replace(',', '.')
  const n = Number(text)
  return text === '' || !Number.isFinite(n) || n < 0 ? null : n
}

/** "1 set", "3 sets". */
export function count(n: number, thing: string): string {
  return `${n} ${thing}${n === 1 ? '' : 's'}`
}

/** "1 roti" twice is "2 rotis", half of "1 bowl" is "½ bowl", and "100 g" twice is "2 × 100 g". */
export function times(portion: string, n: number): string {
  if (n === 1) return portion
  const amount = n % 1 === 0.5 ? `${Math.floor(n) || ''}½` : String(n)
  if (!portion.startsWith('1 ')) return `${amount} × ${portion}`
  const thing = portion.slice(2)
  if (n < 1 || !/[a-z]$/i.test(thing) || /\b(tsp|tbsp|small|medium|large|dry)$/i.test(thing)) return `${amount} ${thing}`
  return `${amount} ${thing}${/(s|x|ch|sh)$/i.test(thing) ? 'es' : 's'}`
}

/** A change with its sign: "+2.5", "-1", "0". Rounded, as sums of decimals aren't exact. */
export function signed(n: number): string {
  const rounded = +n.toFixed(2)
  return `${rounded > 0 ? '+' : ''}${rounded}`
}
