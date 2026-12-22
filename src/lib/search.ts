import { resolveFoods } from './nutrition'
import { normaliseName } from './text'
import type { Food } from './types'

/** What it says it is: "Roti / Chapati" is a roti and a chapati, and "Egg (boiled)" an egg. */
function calledOf(food: Food): string[] {
  const plain = food.name.replace(/\(.*?\)/g, '')
  return [plain, ...plain.split('/')]
}

/** Everything a food is called, the way it's shown last. "Cola (Coke, Pepsi)" is a Pepsi too. */
export function namesOf(food: Food): string[] {
  const brands = food.name.match(/\(([A-Z].*?)\)/)?.[1].split(',') ?? []
  return [...calledOf(food), ...brands, ...(food.aliases ?? []), ...(food.brand ? [food.brand] : []), food.name]
}

/** A name without its plural endings and the words that only join others. "Sugar free" is no sugar, in one word. */
const phraseOf = (name: string) => normaliseName(name)
  .replace(/ (and|with|aur|ka|ki|ke)\b/g, '').replace(/\b(?:no|without) (\w+)|\b(\w+) free\b/g, 'no$1$2')
  .replace(/([osx]|[cs]h)es\b/g, '$1').replace(/s\b/g, '')

/** One spelling for all that sound alike: chapati, chapatti and chappathi, or biryani and biriyani. */
const soundOf = (phrase: string) => phrase
  .replace(/c(?!h)|q/g, 'k').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j')
  .replace(/\Bh/g, '').replace(/[ey]/g, 'i').replace(/o/g, 'u')
  .replace(/(.)\1+/g, '$1')

interface Word { text: string; sound: string }
interface Name { words: Word[]; joined: Word }

const inSound = (text: string): Word => ({ text, sound: soundOf(text) })
const joinedOf = (words: Word[]): Word => inSound(words.map(w => w.text).join(''))

// Reading a few thousand names takes longer than searching them, so it's done once.
const read = new Map<string, Name>()

function readName(name: string): Name {
  let known = read.get(name)
  if (!known) {
    const words = phraseOf(name).split(' ').filter(Boolean).map(inSound)
    read.set(name, known = { words, joined: joinedOf(words) })
  }
  return known
}

/** How far a typed word is from one in a name: 0 is the same, 3 is only the same in sound. */
function distance(typed: Word, word: Word): number {
  if (word.text === typed.text) return 0
  if (word.text.startsWith(typed.text)) return 1
  // Two or three letters are part of half the names there are.
  if (typed.text.length > 3 && word.text.endsWith(typed.text)) return 2
  return typed.sound.length > 2 && word.sound.startsWith(typed.sound) ? 3 : Infinity
}

/** 4 when it's the word but for one letter missing, extra, wrong or swapped, and 5 when the word only starts so. */
function misspelled({ text, sound: typed }: Word, { sound: word }: Word): number {
  if (text.length < 4 || typed.length < 3) return Infinity
  let i = 0
  while (i < typed.length && typed[i] === word[i]) i++
  const rest = typed.slice(i + 1)
  const ends = ([[typed.slice(i), i + 1], [rest, i], [rest, i + 1], [typed[i + 1] + typed[i] + typed.slice(i + 2), i]] as const)
    .flatMap(([left, at]) => (word.startsWith(left, at) ? at + left.length : []))
  return ends.length === 0 ? Infinity : ends.includes(word.length) ? 4 : 5
}

interface Order {
  eaten?: ReadonlyMap<string, unknown>
  /** For a recipe: raw food goes first among equals, and dishes go last. */
  cooking?: boolean
}

/** Left out of a search: how much is asked once a food is picked, and a creamy one isn't cream. */
const ASIDE = /\b(\d+\s*(g|gms?|grams?|ml)?|(cup|bowl|katori|glasse?|plate|piece|slice|scoop|spoon|pack(et)?|can|peg)s?|tbsp|tsp|handful|half|small|medium|big|large|little|some|an?|of|(spic|cream|chees|juic|butter)y)\b/gi

/** What one search needs: every name there is, and which of them have the words typed. */
function finder({ eaten, cooking }: Order) {
  const table = resolveFoods().map(food => ({ food, names: namesOf(food).map(readName) }))
  const known = new Map<string, Map<Name, number>>()

  /** The names that have a word, and how far off it is. Only one that no name has can be misspelled. */
  function having(word: Word): Map<Name, number> {
    let found = known.get(word.text)
    if (found) return found
    found = new Map()
    for (const way of [distance, misspelled]) {
      for (const name of table.flatMap(t => t.names)) {
        // All its words in one too, so "panipuri" finds pani puri.
        const far = Math.min(...[...name.words, name.joined].map(w => way(word, w)))
        if (far < Infinity) found.set(name, far)
      }
      if (found.size > 0) break
    }
    known.set(word.text, found)
    return found
  }

  const isGuess = (word: Word) => (having(word).values().next().value ?? 0) > 3

  /** The words typed, but for how much: that's asked once a food is picked. Chicken 65 is a dish, though. */
  function wordsOf(typed: string): Word[] {
    const { words, joined } = readName(typed), some = readName(typed.replace(ASIDE, ' ')).words
    return some.length === 0 || table.some(t => t.names.some(name => name.joined.text.startsWith(joined.text))) ? words : some
  }

  /**
   * The foods with the most of these words, best first: with nothing else in the name, then
   * starting with them, then the rest. Among equals the ones in `eaten` go first, then the order
   * of the table, which has the plainest form of a food at the top. Another spelling only
   * counts when nothing matches as typed. `all` is whether the best one has every word.
   */
  function match(words: Word[]): { foods: Food[]; all: boolean } {
    const whole = joinedOf(words)
    const found = table.map(({ food, names }) => {
      let hits = 0, rank = Infinity
      names.forEach((name, i) => {
        const near = words.flatMap(w => having(w).get(name) ?? []), same = name.joined.text === whole.text
        // "Paneer pa" has two words, and paneer is only one of them.
        const has = same ? near.length : Math.min(near.length, name.words.length)
        if (has === 0 || has < hits) return
        if (has > hits) rank = Infinity
        hits = has
        const far = same ? 0 : Math.max(...near)
        // The name itself says more than what else a food is called.
        const place = whole.sound.includes(name.joined.sound) ? 0 : i > 0 ? 3 : name.joined.text.startsWith(whole.text) ? 1 : 2
        rank = Math.min(rank, 4 * far + place)
      })
      return { food, names, hits, rank }
    })

    const most = Math.max(1, ...found.map(f => f.hits))
    const best = found.filter(f => f.hits === most)
    const far = (f: { rank: number }) => Math.floor(f.rank / 4)
    const closest = Math.max(2, Math.min(...best.map(far)))
    const last = (f: Food) => Number(!!(cooking ? f.recipe : f.raw))
    const first = (f: Food) => Number(!!(cooking ? f.raw : eaten?.has(f.id)))
    const sorted = best
      .filter(f => far(f) <= closest)
      .sort((a, b) => last(a.food) - last(b.food) || a.rank - b.rank || first(b.food) - first(a.food))
    return {
      foods: sorted.map(f => f.food),
      all: sorted.length > 0 && words.every(w => sorted[0].names.some(name => having(w).has(name))),
    }
  }

  /** Whether a food is called this: all of it in a row in one of its names. The last word can be half typed. */
  function isCalled(food: Food, words: Word[], typing: boolean): boolean {
    const is = (typed: Word, word: Word | undefined, i: number) => !!word && (typed.sound === word.sound ||
      (typing && i === words.length - 1 && typed.text.length > 2 && word.text.startsWith(typed.text)) ||
      // Many short words are a letter from a food's, so a guess needs a long one or others with it.
      (isGuess(typed) && misspelled(typed, word) === 4 && typed.sound[0] === word.sound[0] &&
        (words.length > 1 || typed.sound.length > 4)))
    const names = namesOf(food).slice(0, -1).map(readName)
    return names.some(name => name.joined.sound === joinedOf(words).sound) || (words.length > 1
      ? names.some(name => name.words.some((_, at) => words.every((w, i) => is(w, name.words[at + i], i))))
      // White bread is a bread, but not a white.
      : calledOf(food).some(name => is(words[0], readName(name).words.at(-1), 0)))
  }

  /** A list for each food typed: the most words in a row that are one, then what comes after them. */
  function each(words: Word[]): Food[][] {
    for (let n = words.length; n > 0; n--) {
      const some = words.slice(0, n)
      // Most words in a row are in no one name, and that's quick to see.
      if (![...having(some[0]).keys()].some(name => some.every(w => having(w).has(name)))) continue
      const { foods } = match(some)
      if (isCalled(foods[0], some, n === words.length)) return [foods, ...each(words.slice(n))]
    }
    return words.length > 0 ? each(words.slice(1)) : []
  }

  return {
    match: (typed: string) => match(wordsOf(typed)),
    each: (typed: string) => typed.split(/[+,&]/).map(wordsOf)
      .flatMap(words => (words.length === 1 ? [match(words).foods] : each(words))).filter(foods => foods.length > 0),
  }
}

/**
 * The foods for what was typed, with its words in any order. When that's several foods, as
 * in "eggs + bread" or just "eggs bread", the best of each go first.
 */
export function searchFoods(query: string, { limit = 30, ...order }: Order & { limit?: number } = {}): Food[] {
  const { match, each } = finder(order)
  const { foods, all } = match(query), several = each(query)
  // One dish can be all of it, as bread and butter is. One that's most of it goes after, and so does any for a recipe.
  const lists = all && several.length < 2 ? [foods] : all && !order.cooking ? [foods, ...several] : [...several, foods]
  const mixed = Array.from({ length: Math.max(...lists.map(l => l.length)) }, (_, i) => lists.flatMap(l => l[i] ?? []))
  return [...new Set(mixed.flat())].slice(0, limit)
}

/** What stays in the search once these foods are picked: all of it while others typed aren't yet. */
export function stillToFind(query: string, picked: string[], order: Order): string {
  const done = finder(order).each(query).map(foods => foods.some(f => picked.includes(f.id)))
  return done.includes(true) && done.includes(false) ? query : ''
}
