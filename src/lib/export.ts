import { format } from 'date-fns'
import { KEYS, DAY_PREFIXES, readJSON } from './storage'
import { lastDays, parseKey, todayKey } from './date'
import {
  sessionVolume, sessionMinutes, exerciseName, logUnit, formatSet, formatScore, formatVolume, topSet, prEvents,
  latestBodyWeightKg,
} from './stats'
import { byDate, reading, TAPE_KEYS, type MeasureKey } from './measurements'
import { targets, dayMacros, dayEntries, foodOf, isFullDay, JUST_CALORIES, portionOf } from './nutrition'
import { adherence, isDue, scheduleLabel, type Ticks } from './routines'
import { sleepDurationH, toHHMM } from './sleep'
import { count, signed } from './text'
import type { FoodEntry, Session, MeasurementEntry, Profile, SleepEntry, Medicine, SkinStep } from './types'

// ─── Shared ──────────────────────────────────────────────────────────────────

function readDayKeys<T>(prefix: string): { date: string; value: T }[] {
  return Object.keys(localStorage)
    .filter(k => k.startsWith(prefix))
    .sort()
    .map(k => ({ date: k.slice(prefix.length), value: readJSON<T | null>(k, null) }))
    .filter((x): x is { date: string; value: T } => x.value !== null)
}

/** "22:30", or null for a time that wasn't logged. */
const clock = (time: number | undefined) => (time == null ? null : toHHMM(time))

/** How a portion was entered: so many of which. */
function portion(entry: FoodEntry): { qty: number; serving: string } {
  if (entry.foodId === JUST_CALORIES) return { qty: 1, serving: 'calories only' }
  const food = foodOf(entry)
  const { servingId, qty } = portionOf(entry, food)
  return { qty, serving: food.servings.find(s => s.id === servingId)?.label ?? 'grams' }
}

/** An entry's weight and macros. One with only its calories has the rest as null. */
function amounts({ foodId, grams, macros }: FoodEntry) {
  return foodId === JUST_CALORIES
    ? { grams: null, kcal: macros.kcal, protein: macros.protein || null, carbs: null, fat: null }
    : { grams, ...macros }
}

// ─── Clean, self-describing report (JSON) ────────────────────────────────────

export function buildReport() {
  const sessions = readJSON<Session[]>(KEYS.SESSIONS, [])
  const measurements = readJSON<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])
  const profile = readJSON<Profile | null>(KEYS.PROFILE, null)

  const workouts = sessions
    .filter(s => s.finishedAt !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(s => ({
      date: s.date,
      type: s.type,
      durationMin: sessionMinutes(s) || null,
      volumeKg: Math.round(sessionVolume(s)),
      note: s.note ?? null,
      exercises: s.exercises
        .filter(ex => ex.sets.length > 0)
        .map(ex => {
          const unit = logUnit(ex)
          return {
            name: exerciseName(ex),
            loadUnit: unit,
            note: ex.note ?? null,
            skipped: ex.skipped ?? false,
            sets: ex.sets.map((st, i) =>
              unit === 'time'
                ? { set: i + 1, holdSeconds: st.reps, done: st.done }
                : { set: i + 1, weightKg: st.weight, reps: st.reps, done: st.done },
            ),
          }
        }),
    }))

  const sleep = readDayKeys<SleepEntry>(DAY_PREFIXES.sleep)
    .map(({ date, value }) => ({
      nightOf: date,
      phoneAway: clock(value.phone),
      inBed: clock(value.bed),
      awake: clock(value.awake),
      durationH: sleepDurationH(value),
      quality: value.quality ?? null,
    }))

  const today = todayKey()
  const foodLog = readDayKeys<unknown>(DAY_PREFIXES.food)
    .map(({ date }) => ({
      date,
      ...dayMacros(date),
      partial: date === today || !isFullDay(date),
      items: dayEntries(date).map(e => ({
        slot: e.slot,
        food: e.name,
        ...portion(e),
        ...amounts(e),
      })),
    }))

  // What's still open today isn't missed yet.
  const meds = readJSON<Medicine[]>(KEYS.MEDICINES, [])
  const skin = readJSON<SkinStep[]>(KEYS.SKINCARE, [])
  const medName = new Map(meds.map(m => [m.id, m.dose ? `${m.name} ${m.dose}` : m.name]))
  const skinName = new Map(skin.map(s => [s.id, s.brand ? `${s.brand} ${s.label}` : s.label]))

  const medicineLog = readDayKeys<Ticks>(DAY_PREFIXES.meds)
    .map(({ date, value }) => ({
      date,
      taken: Object.entries(value).filter(([, v]) => v).map(([id]) => medName.get(id) ?? id),
      missed: meds
        .filter(m => date < today && isDue(m, date) && !value[m.id])
        .map(m => medName.get(m.id) ?? m.id),
    }))

  const skincareLog = readDayKeys<Ticks>(DAY_PREFIXES.skin)
    .map(({ date, value }) => ({
      date,
      done: Object.entries(value).filter(([, v]) => v).map(([id]) => skinName.get(id) ?? id),
      skipped: skin
        .filter(s => date < today && isDue(s, date) && !value[s.id])
        .map(s => `${skinName.get(s.id) ?? s.id} (${s.routine.toUpperCase()})`),
    }))

  return {
    app: 'Upkeep',
    schemaVersion: 4,
    exportedAt: new Date().toISOString(),
    legend: {
      null: 'not logged or not measured; it never means zero',
      weight: 'kilograms (kg)',
      tapeInches: 'body measurements in inches',
      times: '24-hour local clock',
      sleep: 'each entry is keyed by nightOf, the date the lifter went to bed; `awake` is the following morning',
      sleepQuality: 'self-rated 1 (wrecked) to 5 (fully rested); null when not rated',
      nutrition:
        'kcal, and protein, carbs and fat in grams. targets are the current ones. ' +
        'partial = today, or a day that was not logged in full, so the totals are not the whole day.',
      loadUnit:
        'kg = weightKg is the external load. ' +
        'bodyweight = weightKg is weight ADDED to the lifter (0 means unloaded). ' +
        'time = the set is a hold, measured by holdSeconds, with no external load.',
      volumeKg:
        'sum of load × reps across completed sets; bodyweight lifts use (body weight + added weight), timed holds contribute 0',
      note: 'free-text instructions written by the lifter',
    },
    bodyWeightKgUsedForVolume: latestBodyWeightKg() || null,
    profile,
    workouts,
    measurements: byDate(measurements).map(m => ({
      date: m.date,
      weightKg: reading(m, 'weight'),
      bodyFatPct: reading(m, 'bodyFat'),
      muscleMassKg: reading(m, 'muscleMass'),
      bmi: reading(m, 'bmi'),
      bmr: reading(m, 'bmr'),
      tapeInches: Object.fromEntries(TAPE_KEYS.map(key => [key, reading(m, key)])),
    })),
    sleep,
    nutrition: { targets: targets(), log: foodLog },
    medicines: {
      regimen: meds.map(m => ({
        name: m.name,
        dose: m.dose ?? null,
        form: m.form ?? null,
        frequency: scheduleLabel(m.schedule),
        takenAt: m.schedule.kind === 'asNeeded' ? null : m.slot,
        note: m.note ?? null,
        startedOn: m.startedOn ?? null,
        active: m.active,
      })),
      log: medicineLog,
    },
    skincare: {
      routine: skin.map(s => ({
        product: s.brand ? `${s.brand} ${s.label}` : s.label,
        type: s.kind ?? null,
        routine: s.routine,
        step: s.order,
        frequency: scheduleLabel(s.schedule),
        note: s.note ?? null,
        active: s.active,
      })),
      log: skincareLog,
    },
  }
}

export function reportToJSON(): string {
  return JSON.stringify(buildReport(), null, 2)
}

// ─── CSV (human-readable) ─────────────────────────────────────────────────────

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(',')
}

export function sessionsToCSV(sessions: Session[]): string {
  const rows = [csvRow([
    'date', 'session_type', 'duration_min', 'exercise', 'load_unit', 'set_number',
    'weight_kg', 'reps', 'hold_seconds', 'done', 'exercise_note', 'workout_note',
  ])]
  for (const s of sessions.filter(s => s.finishedAt !== null)) {
    const dur = sessionMinutes(s) || ''
    for (const ex of s.exercises) {
      const name = exerciseName(ex)
      const unit = logUnit(ex)
      const isTime = unit === 'time'
      ex.sets.forEach((st, si) => {
        rows.push(csvRow([
          s.date, s.type, dur, name, unit, si + 1,
          isTime ? '' : st.weight,
          isTime ? '' : st.reps,
          isTime ? st.reps : '',
          st.done, ex.note ?? '', s.note ?? '',
        ]))
      })
    }
  }
  return rows.join('\n')
}

export function measurementsToCSV(ms: MeasurementEntry[]): string {
  const rows = [csvRow([
    'date', 'weight_kg', 'body_fat_pct', 'muscle_mass_kg', 'bmi', 'bmr',
    'neck_in', 'shoulder_in', 'chest_in', 'biceps_in', 'forearm_in', 'upper_abdomen_in',
    'lower_abdomen_in', 'waist_in', 'hips_in', 'thigh_in', 'calf_in',
  ])]
  const keys: MeasureKey[] = ['weight', 'bodyFat', 'muscleMass', 'bmi', 'bmr', ...TAPE_KEYS]
  for (const m of byDate(ms)) rows.push(csvRow([m.date, ...keys.map(key => reading(m, key))]))
  return rows.join('\n')
}

export function sleepToCSV(): string {
  const rows = [csvRow(['night_of', 'phone_away', 'in_bed', 'awake', 'duration_h', 'quality_1_5'])]
  readDayKeys<SleepEntry>(DAY_PREFIXES.sleep).forEach(({ date, value }) => {
    rows.push(csvRow([
      date, clock(value.phone), clock(value.bed), clock(value.awake), sleepDurationH(value), value.quality,
    ]))
  })
  return rows.join('\n')
}

// ─── Weekly digest (plain markdown for a human or AI trainer) ────────────────

export function buildWeeklyDigest(today = todayKey()): string {
  const week = lastDays(today, 7)
  const inWin = (d: string) => week.includes(d)
  const day = (key: string) => format(parseKey(key), 'MMM d')

  const allSessions = readJSON<Session[]>(KEYS.SESSIONS, [])
  const sessions = allSessions
    .filter(s => s.finishedAt !== null && inWin(s.date))
    .sort((a, b) => a.date.localeCompare(b.date))
  const profile = readJSON<Profile | null>(KEYS.PROFILE, null)

  const L: string[] = []
  L.push('# Upkeep weekly digest')
  L.push(`**${day(week.at(-1)!)} – ${format(parseKey(today), 'MMM d, yyyy')}**`)
  if (profile?.name) L.push(`Lifter: ${profile.name}`)
  L.push('')

  // Training
  const totalVol = sessions.reduce((a, s) => a + sessionVolume(s), 0)
  L.push(`## Training: ${count(sessions.length, 'session')} · ${Math.round(totalVol).toLocaleString()} kg total`)
  if (sessions.length === 0) L.push('_No workouts logged this week._')
  for (const s of sessions) {
    const dur = sessionMinutes(s)
    L.push(`- **${format(parseKey(s.date), 'EEE MMM d')} · ${s.type}**: ${formatVolume(s)}${dur ? `, ${dur} min` : ''}`)
    if (s.note) L.push(`  - note: ${s.note}`)
    for (const ex of s.exercises) {
      const done = ex.sets.filter(st => st.done)
      const top = topSet(ex)
      if (!top) continue
      L.push(`  - ${exerciseName(ex)}: ${count(done.length, 'set')}, top ${formatSet(top, logUnit(ex))}${ex.note ? ` (${ex.note})` : ''}`)
    }
  }
  L.push('')

  // PRs
  const prs = prEvents(allSessions).filter(e => inWin(e.session.date))
  if (prs.length > 0) {
    L.push('## New PRs (est. 1RM)')
    prs.forEach(e => L.push(`- ${exerciseName(e.log)}: **${formatScore(e.value, logUnit(e.log))}** (${day(e.session.date)})`))
    L.push('')
  }

  // Nutrition
  const t = targets()
  // A day that wasn't logged in full would pull the average down, and so would
  // today, which isn't over. They're counted apart, not silently dropped.
  const loggedDays = readDayKeys<FoodEntry[]>(DAY_PREFIXES.food)
    .filter(({ date, value }) => inWin(date) && date !== today && value.length > 0)
  const foodDays = loggedDays.filter(({ date }) => isFullDay(date)).map(({ date }) => dayMacros(date))
  const partial = loggedDays.length - foodDays.length
  if (foodDays.length > 0) {
    const avg = (pick: (m: typeof foodDays[number]) => number) =>
      Math.round(foodDays.reduce((a, m) => a + pick(m), 0) / foodDays.length)
    const targetSuffix = t ? ` (target ${t.kcal})` : ''
    L.push(`## Nutrition: ${avg(m => m.kcal)} kcal/day average${targetSuffix}`)
    L.push(`- Protein ${avg(m => m.protein)} g · carbs ${avg(m => m.carbs)} g · fat ${avg(m => m.fat)} g per day`)
    if (t) {
      const proteinHit = foodDays.filter(m => m.protein >= t.protein).length
      L.push(`- Protein target (${t.protein} g) hit on ${proteinHit} of ${count(foodDays.length, 'logged day')}`)
    }
    if (partial > 0) {
      L.push(`- ${count(partial, 'day')} not logged in full, left out of these averages`)
    }
    L.push('')
  }

  // Sleep
  const nights = readDayKeys<SleepEntry>(DAY_PREFIXES.sleep).filter(({ date }) => inWin(date))
  const durations = nights.map(({ value }) => sleepDurationH(value)).filter((d): d is number => d != null)
  const qualities = nights.map(({ value }) => value.quality).filter((q): q is number => q != null)
  if (durations.length > 0 || qualities.length > 0) {
    const parts: string[] = []
    if (durations.length > 0) {
      const avg = durations.reduce((a, d) => a + d, 0) / durations.length
      parts.push(`${avg.toFixed(1)} h average over ${count(durations.length, 'night')}`)
    }
    if (qualities.length > 0) {
      const avgQ = qualities.reduce((a, q) => a + q, 0) / qualities.length
      parts.push(`rested ${avgQ.toFixed(1)}/5`)
    }
    L.push(`## Sleep: ${parts.join(' · ')}`)
    L.push('')
  }

  // Body
  const ms = byDate(readJSON<MeasurementEntry[]>(KEYS.MEASUREMENTS, []))
  const body = ([['Weight', 'weight', ' kg'], ['Body fat', 'bodyFat', '%'], ['Muscle', 'muscleMass', ' kg']] as const)
    .flatMap(([name, key, unit]) => {
      const [last, ...earlier] = ms.filter(m => reading(m, key)).reverse()
      if (!last) return []
      // Against a week before, as from one morning to the next it's only water.
      const before = earlier.find(m => m.date < lastDays(last.date, 7)[6]) ?? earlier.at(-1)
      const moved = before && ` (${signed(reading(last, key)! - reading(before, key)!)} since ${day(before.date)})`
      return `- ${name}: ${reading(last, key)}${unit} on ${day(last.date)}${moved ?? ''}`
    })
  if (body.length > 0) L.push('## Body', ...body, '')

  // Medicines
  const meds = readJSON<Medicine[]>(KEYS.MEDICINES, []).filter(m => m.active)
  const medTicks = (key: string) => readJSON<Ticks>(KEYS.medsDay(key), {})
  if (meds.length > 0) {
    L.push('## Medicines')
    for (const m of meds) {
      const { done, due } = adherence([m], medTicks, week, today)
      const taken =
        m.schedule.kind === 'asNeeded' ? `taken on ${count(week.filter(key => medTicks(key)[m.id]).length, 'day')}`
        : due > 0 ? `${done}/${due} taken`
        : isDue(m, today) ? 'due today'
        : 'not due this week'
      L.push(`- ${m.name}${m.dose ? ` ${m.dose}` : ''} · ${scheduleLabel(m.schedule)}: ${taken}`)
    }
    L.push('')
  }

  // Skincare
  const skin = readJSON<SkinStep[]>(KEYS.SKINCARE, [])
  const skinTicks = (key: string) => readJSON<Ticks>(KEYS.skinDay(key), {})
  const routines = ([['Morning', 'am'], ['Night', 'pm']] as const).flatMap(([name, routine]) => {
    const { done, due } = adherence(skin.filter(s => s.routine === routine), skinTicks, week, today)
    return due > 0 ? `- ${name} routine: ${done}/${due} steps done` : []
  })
  if (routines.length > 0) L.push('## Skincare', ...routines, '')

  L.push('_Generated by Upkeep._')
  return L.join('\n')
}

// One row per thing eaten, plus that day's totals and targets on every row,
// so the file is useful opened in a spreadsheet without a pivot table.
export function foodToCSV(): string {
  const t = targets()
  const rows = [csvRow([
    'date', 'slot', 'food', 'qty', 'serving', 'grams',
    'kcal', 'protein_g', 'carbs_g', 'fat_g',
    'day_kcal', 'day_protein_g', 'day_carbs_g', 'day_fat_g',
    'target_kcal', 'target_protein_g', 'target_carbs_g', 'target_fat_g',
  ])]
  readDayKeys<unknown>(DAY_PREFIXES.food).forEach(({ date }) => {
    const day = dayMacros(date)
    dayEntries(date).forEach(e => {
      const { qty, serving } = portion(e)
      const { grams, kcal, protein, carbs, fat } = amounts(e)
      rows.push(csvRow([
        date, e.slot, e.name, qty, serving, grams, kcal, protein, carbs, fat,
        day.kcal, day.protein, day.carbs, day.fat,
        t?.kcal ?? '', t?.protein ?? '', t?.carbs ?? '', t?.fat ?? '',
      ]))
    })
  })
  return rows.join('\n')
}
