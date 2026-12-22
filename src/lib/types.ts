export type WorkoutType = 'PUSH' | 'PULL' | 'LEGS'
export type DayType = WorkoutType | 'REST'

/** What can be logged for a day. */
export type DayPart = 'workout' | 'food' | 'sleep' | 'meds' | 'skin'

// How a lift is loaded and counted:
//  · kg         → `weight` is the bar/stack load in kg, `reps` is repetitions
//  · bodyweight → `weight` is *added* kg (0 = pure bodyweight), `reps` is repetitions
//  · time       → `weight` is unused, `reps` holds the hold duration in seconds
export type LoadUnit = 'kg' | 'bodyweight' | 'time'

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core'

export interface SetEntry {
  weight: number
  reps: number
  done: boolean
}

export interface ExerciseLog {
  exerciseId: string
  name?: string       // human name captured at log time (survives export & custom lifts)
  unit?: LoadUnit     // load unit captured at log time; absent = 'kg' (pre-unit sessions)
  sets: SetEntry[]
  skipped?: boolean
  note?: string       // per-exercise note / instruction
}

export interface Session {
  id: string
  date: string        // ISO YYYY-MM-DD
  type: WorkoutType
  startedAt: number   // epoch ms
  finishedAt: number | null
  exercises: ExerciseLog[]
  note?: string       // workout-level note / instruction
}

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'other'

export interface Exercise {
  id: string
  name: string
  defaultSets: number
  defaultReps: string
  category: 'compound' | 'isolation'
  day: WorkoutType[]
  optional?: boolean    // not in the default day session; available via the picker
  unit?: LoadUnit       // absent = 'kg'
  groups?: MuscleGroup[]  // muscles trained, for weekly balance
  aliases?: string[]      // alternate spellings, matched by search, never displayed
  equipment?: Equipment
  step?: number           // load increment in kg; absent = stepFor(unit, category)
  custom?: boolean        // true = user-created, stored in upkeep:exercises
}

// Per-exercise user overrides, keyed by exercise id. Sparse by design: only
// fields the user actually changed are present, so improvements to the seed
// catalog still reach every field left untouched.
export interface ExercisePrefs {
  step?: number
  unit?: LoadUnit
  groups?: MuscleGroup[]
  defaultSets?: number
  defaultReps?: string
  hidden?: boolean
}

// The user's lift list for one workout type, replacing the `day` + `optional`
// seed defaults once set. Array order is display order.
export type DayPlan = Partial<Record<WorkoutType, string[]>>

export interface MeasurementEntry {
  date: string        // YYYY-MM-DD
  weight: number      // kg
  bodyFat: number     // %
  muscleMass: number  // kg
  bmi: number
  bmr: number
  measurements: {
    neck: number
    shoulder: number
    chest: number
    biceps: number
    forearm: number
    upperAbdomen: number
    lowerAbdomen: number
    waist: number
    hips: number
    thigh: number
    calf: number
  }
}

export interface Profile {
  name: string
}

/** Legacy: the pre-food checkbox plan. Kept only so the migration can read it. */
export interface ProteinItem {
  id: string
  label: string
  time?: string
  grams?: number    // protein content estimate; absent = 0 (e.g. creatine)
  custom?: boolean  // user-added to the standing daily plan
  oneOff?: boolean  // logged for a single day only, not part of the plan
}

// ─── Nutrition ──────────────────────────────────────────────────────────

export type FoodSource = 'seed' | 'custom'

export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner'

/** Macros per 100 g (or per 100 ml for liquids). The single source of truth:
 *  every serving is a gram weight that scales these. */
export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** A named household portion. `grams` is what it actually weighs, which is how
 *  it converts to macros, so "1 bowl" can be corrected once and every entry
 *  logged from then on stays consistent. */
export interface Serving {
  id: string
  label: string
  grams: number
}

export interface Food {
  id: string
  name: string
  brand?: string
  per100: Macros
  servings: Serving[]        // always non-empty
  defaultServingId: string
  liquid?: boolean           // label servings in ml
  raw?: boolean              // bought raw or dry, so mostly for recipes
  basis?: string             // where a built-in food's numbers are from
  recipe?: Recipe            // what they were worked out from
  source: FoodSource
  aliases?: string[]
  needsReview?: boolean      // migrated with estimated or missing macros
  createdAt: number
}

/** An amount of a food. `grams` and `macros` are resolved when it's picked and
 *  stored, NOT derived on read: correcting a food's serving weight later must
 *  improve the future without silently rewriting three months of history. */
export interface Portion {
  id: string
  foodId: string             // or JUST_CALORIES, with 0 grams
  name: string               // captured at the time, survives food deletion
  servingId?: string         // absent = a raw gram weight
  qty: number                // servings, or grams when servingId is absent
  grams: number
  macros: Macros
}

export interface Recipe {
  ingredients: Portion[]
  grams: number              // what it all weighs when it's done
  typical?: boolean          // a built-in one, not how you make it
}

/** One thing eaten. */
export interface FoodEntry extends Portion {
  slot: MealSlot
  /** Reconstructed by the protein-checkbox migration rather than logged. Such a
   *  day recorded only which supplements were ticked, so its totals are a floor,
   *  not a measurement: averages leave it out. */
  migrated?: boolean
  at: number
}

export interface MacroTargets {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** Historical target overrides read only while upgrading existing installs. */
export interface LegacyTargetOverrides extends Partial<MacroTargets> {
  activityFactor?: number    // historical BMR multiplier
  goalDelta?: number         // historical kcal adjustment
}

// One night's sleep, keyed by the date you went to bed, so `awake` is the
// following morning. Times are 24h floats; old entries go past 24 after midnight.
export interface SleepEntry {
  phone?: number
  bed?: number
  awake?: number
  quality?: number   // 1–5, how rested you felt
}

// ─── Scheduled routines (medicines, skincare) ────────────────────────────────

// When a routine item is expected. `weekly.days` uses JS weekdays (0 = Sunday).
// `interval` counts from `anchor`, so "every 3rd day" survives missed days.
export type Schedule =
  | { kind: 'daily' }
  | { kind: 'weekly'; days: number[] }
  | { kind: 'interval'; everyDays: number; anchor: string }
  | { kind: 'asNeeded' }

export type DaySlot = 'morning' | 'afternoon' | 'evening' | 'night' | 'anytime'

export type MedForm = 'tablet' | 'capsule' | 'sachet' | 'drops' | 'injection' | 'other'

export interface Medicine {
  id: string
  name: string          // display name
  dose?: string         // dose or strength
  form?: MedForm
  schedule: Schedule
  slot: DaySlot
  note?: string         // "with food", "after dinner"
  startedOn?: string    // yyyy-MM-dd; nothing is "missed" before this
  active: boolean
}

export type SkinRoutine = 'am' | 'pm'
export type SkinKind = 'cleanser' | 'active' | 'moisturiser' | 'sunscreen' | 'other'

export interface SkinStep {
  id: string
  label: string         // step name
  brand?: string        // optional brand
  kind?: SkinKind
  routine: SkinRoutine
  order: number         // application order within the routine
  schedule: Schedule
  note?: string         // "wait 1 min before next step"
  startedOn?: string    // yyyy-MM-dd; nothing counts as skipped before this
  active: boolean
}

export interface Settings {
  bedtime?: number          // target, a 24h float like the times above; absent = 10:30 PM
  proteinTargetG?: number   // set by old versions, read once to work out the first targets
}

// One set on the workout screen.
export interface LiveSet {
  done: boolean
  actW: number  // weight
  actR: number  // reps, or seconds for a hold
}

// The sets on the workout screen, keyed by exerciseId.
export type LiveLog = Record<string, LiveSet[]>

// A workout in progress (live today) or being entered/edited (past day),
// saved on every change so a reload never loses logged sets.
export interface WorkoutDraft {
  id: string                   // the id its session is saved under
  date: string                 // yyyy-MM-dd (matches the storage key)
  type: WorkoutType
  mode: 'live' | 'manual'      // live = today w/ timer; manual = past-day entry
  startedAt: number | null     // epoch ms; null = not known
  finishedAt: number | null    // set for a saved workout, or a live one that was never finished
  exercises: Exercise[]        // the lifts on screen, in order
  log: LiveLog
  note: string                 // workout-level note
  notes: Record<string, string>  // per-exercise notes, keyed by exerciseId
  editingId: string | null     // id of the saved Session being edited, if any
  updatedAt: number
}

// What storage may hold: older versions left out some fields, and kept only the
// lifts added on top of the day's plan.
export type StoredDraft =
  & Partial<WorkoutDraft>
  & Pick<WorkoutDraft, 'date' | 'type' | 'mode' | 'log' | 'updatedAt'>
  & { customExercises?: Exercise[] }
