import { resolveFoods } from './nutrition'
import { normaliseName } from './text'
import type { Food } from './types'

/** Everything a food is called: "Roti / Chapati" is a roti and a chapati, and "Egg (boiled)" an egg. */
export function namesOf(food: Food): string[] {
  const plain = food.name.replace(/\(.*?\)/g, '')
  return [plain, food.name, ...plain.split('/'), ...(food.aliases ?? []), ...(food.brand ? [food.brand] : [])]
}

/** A name without its plural endings. */
const phraseOf = (name: string) =>
  normaliseName(name).replace(/([osx]|[cs]h)es\b/g, '$1').replace(/s\b/g, '')

/** One spelling for all that sound alike: chapati, chapatti and chappathi, or biryani and biriyani. */
const soundOf = (phrase: string) => phrase
  .replace(/c(?!h)|q/g, 'k').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j')
  .replace(/h/g, '').replace(/[ey]/g, 'i').replace(/o/g, 'u')
  .replace(/(.)\1+/g, '$1')

interface Word { text: string; sound: string }
const inSound = (text: string): Word => ({ text, sound: soundOf(text) })

// Reading a few thousand names takes longer than searching them, so it's done once.
const read = new Map<string, { phrase: string; words: Word[]; joined: Word }>()

function readName(name: string) {
  let known = read.get(name)
  if (!known) {
    const phrase = phraseOf(name)
    known = { phrase, words: phrase.split(' ').map(inSound), joined: inSound(phrase.replace(/ /g, '')) }
    read.set(name, known)
  }
  return known
}

/** Whether `word` starts with what was typed, but for one letter missing, extra, wrong or swapped. */
function nearly(typed: string, word: string): boolean {
  let i = 0
  while (i < typed.length && typed[i] === word[i]) i++
  const rest = typed.slice(i + 1)
  return word.startsWith(typed.slice(i), i + 1) || word.startsWith(rest, i) || word.startsWith(rest, i + 1) ||
    word.startsWith(typed[i + 1] + typed[i] + typed.slice(i + 2), i)
}

/** How far a typed word is from one in a name: 0 is the same, 4 one letter off. */
function distance(typed: Word, word: Word): number {
  if (word.text === typed.text) return 0
  if (word.text.startsWith(typed.text)) return 1
  // Two or three letters are part of half the names there are.
  const long = typed.text.length > 3
  if (long && word.text.endsWith(typed.text)) return 2
  if (typed.sound.length < 3) return Infinity
  if (word.sound.startsWith(typed.sound)) return 3
  return long && nearly(typed.sound, word.sound) ? 4 : Infinity
}

/**
 * The foods that match, best first: called exactly what was typed, then starting with it,
 * then the rest. Among equals the ones in `eaten` go first, then the order of the table,
 * which has the plainest form of a food at the top. Words can be in any order. A
 * misspelled or missing one only counts when nothing matches without it.
 */
export function searchFoods(query: string, { limit = 30, eaten, cooking = false }: {
  limit?: number
  eaten?: ReadonlyMap<string, unknown>
  /** For a recipe: raw food goes first among equals, and dishes go last. */
  cooking?: boolean
} = {}): Food[] {
  const { phrase, words, joined } = readName(query)
  if (!phrase) return []
  // How many is asked once a food is picked: "2 eggs" looks for eggs.
  const typed = words.filter(w => words.length === 1 || !/^\d+$/.test(w.text))

  const found = resolveFoods().map(food => {
    let hits = 0, rank = Infinity
    namesOf(food).map(readName).forEach((name, i) => {
      // All its words in one too, so "panipuri" finds pani puri.
      const near = typed.map(t => Math.min(...[...name.words, name.joined].map(w => distance(t, w)))).filter(Number.isFinite)
      if (near.length === 0 || near.length < hits) return
      if (near.length > hits) rank = Infinity
      hits = near.length
      const far = name.joined.text === joined.text ? 0 : Math.max(...near)
      // The name itself says more than what else a food is called.
      const place = name.joined.sound === joined.sound ? 0 : i > 0 ? 3 : name.phrase.startsWith(phrase) ? 1 : 2
      rank = Math.min(rank, 4 * far + place)
    })
    return { food, hits, rank }
  })

  const most = Math.max(1, ...found.map(f => f.hits))
  const best = found.filter(f => f.hits === most)
  const far = (f: { rank: number }) => Math.floor(f.rank / 4)
  const closest = Math.max(2, Math.min(...best.map(far)))
  const last = (f: Food) => Number(!!(cooking ? f.recipe : f.raw))
  const first = (f: Food) => Number(!!(cooking ? f.raw : eaten?.has(f.id)))
  return best
    .filter(f => far(f) <= closest)
    .sort((a, b) =>
      last(a.food) - last(b.food) || a.rank - b.rank || first(b.food) - first(a.food))
    .slice(0, limit)
    .map(f => f.food)
}
