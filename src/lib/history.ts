import { dayMacros, targets } from './nutrition'
import { dayTally, type Ticks } from './routines'
import { sleepDurationH } from './sleep'
import { finished, formatVolume } from './stats'
import { DAY_PREFIXES, KEYS, readJSON } from './storage'
import type { DayPart, Medicine, Session, SkinStep, SleepEntry } from './types'

export interface LoggedDay {
  date: string
  workouts: Session[]
  /** What was logged, in a few characters each. What wasn't is left out: having dinner says nothing about training. */
  facts: { part: DayPart; text: string }[]
}

/** The latest days with something logged, newest first, and whether there are more before them. */
export function loggedDays(limit: number): { days: LoggedDay[]; more: boolean } {
  const sessions = finished(readJSON<Session[]>(KEYS.SESSIONS, []))
  const meds = readJSON<Medicine[]>(KEYS.MEDICINES, [])
  const skin = readJSON<SkinStep[]>(KEYS.SKINCARE, [])
  const protein = targets()?.protein ?? 0

  const dates = new Set(sessions.map(s => s.date))
  const prefixes = [DAY_PREFIXES.food, DAY_PREFIXES.sleep, DAY_PREFIXES.meds, DAY_PREFIXES.skin]
  for (const key of Object.keys(localStorage)) {
    const prefix = prefixes.find(p => key.startsWith(p))
    if (prefix) dates.add(key.slice(prefix.length))
  }

  const days: LoggedDay[] = []
  for (const date of [...dates].sort().reverse()) {
    const workouts = sessions.filter(s => s.date === date)
    const facts: LoggedDay['facts'] = workouts.map(s => ({ part: 'workout', text: `${s.type} · ${formatVolume(s)}` }))

    const eaten = dayMacros(date)
    if (eaten.kcal > 0 || eaten.protein > 0) {
      const hit = protein > 0 && eaten.protein >= protein
      facts.push({ part: 'food', text: `${eaten.kcal} kcal · ${Math.round(eaten.protein)} g P${hit ? ' ✓' : ''}` })
    }

    const sleep = readJSON<SleepEntry>(KEYS.sleepDay(date), {})
    const hours = sleepDurationH(sleep)
    if (Object.keys(sleep).length > 0) facts.push({ part: 'sleep', text: hours ? `${hours.toFixed(1)} h` : 'logged' })

    const taken = dayTally(meds, readJSON<Ticks>(KEYS.medsDay(date), {}), date)
    if (taken) facts.push({ part: 'meds', text: taken })

    const done = dayTally(skin, readJSON<Ticks>(KEYS.skinDay(date), {}), date)
    if (done) facts.push({ part: 'skin', text: done })

    if (facts.length === 0) continue   // ticked and unticked again, say
    if (days.length === limit) return { days, more: true }
    days.push({ date, workouts, facts })
  }
  return { days, more: false }
}
