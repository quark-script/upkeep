import { useMemo } from 'react'
import { differenceInCalendarDays, format, startOfWeek } from 'date-fns'
import { Apple, Trophy } from 'lucide-react'
import { COMPOUND_IDS, MUSCLE_LABELS } from '../lib/data'
import { exerciseById, resolveLibrary } from '../lib/library'
import { lastDays, parseKey } from '../lib/date'
import { useLogDate } from '../lib/dateContext'
import { change, reading, readings, TAPE_FIELDS, type MeasureKey } from '../lib/measurements'
import { KEYS, readJSON } from '../lib/storage'
import { dayMacros, targets, isMigratedDay } from '../lib/nutrition'
import {
  bestE1RM, exerciseName, finished, formatScore, latestBodyWeightKg, logUnit, prEvents, setVolume,
} from '../lib/stats'
import { count, signed } from '../lib/text'
import type { Session, MeasurementEntry, Macros, MuscleGroup } from '../lib/types'
import { Card, SectionLabel, Pill, Divider, EmptyState, Sparkline } from './ui'

// ─── Body transformation story ──────────────────────────────────────────────────

// Fill style for a silhouette region given its change since baseline.
function regionStyle(delta: number | null, waist = false): { fill: string; opacity: number } {
  if (delta == null || Math.abs(delta) < 0.05) return { fill: '#26262b', opacity: 1 }
  const good = waist ? delta < 0 : delta > 0
  const mag = Math.min(Math.abs(delta) / 2.5, 1)   // ~2.5" change = full intensity
  const color = waist ? (good ? '#9CB084' : '#D5A45F') : (good ? '#B0413E' : '#D5A45F')
  return { fill: color, opacity: 0.3 + mag * 0.7 }
}

function deltaText(delta: number | null, waist = false): { text: string; cls: string } {
  if (delta == null) return { text: '–', cls: 'text-text-faint' }
  const good = waist ? delta < 0 : delta > 0
  const cls = Math.abs(delta) < 0.05 ? 'text-text-dim' : good ? 'text-accent' : 'text-warn'
  return { text: `${signed(delta)}″`, cls }
}

/** How each part has changed since it was first measured. Takes entries oldest first. */
export function BodyStory({ ms }: { ms: MeasurementEntry[] }) {
  const has2 = ms.length > 1
  const delta = (key: MeasureKey) => change(readings(ms, key))
  const weeks = Math.max(1, Math.round(differenceInCalendarDays(parseKey(ms.at(-1)!.date), parseKey(ms[0].date)) / 7))
  const muscleD = delta('muscleMass')
  const fatD = delta('bodyFat')

  const sty = {
    shoulder: regionStyle(delta('shoulder')),
    chest:    regionStyle(delta('chest')),
    biceps:   regionStyle(delta('biceps')),
    waist:    regionStyle(delta('waist'), true),
    thigh:    regionStyle(delta('thigh')),
    calf:     regionStyle(delta('calf')),
  }
  const stroke = 'rgba(255,255,255,0.10)'

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">Your transformation</p>
          <p className="font-serif text-[22px] text-text font-medium tracking-[-0.03em] mt-0.5">
            {has2 ? `${count(weeks, 'week')} in.` : 'Your starting point.'}
          </p>
        </div>
        <div className="text-right font-mono text-[11px] leading-[16px]">
          {muscleD != null && <p className={muscleD >= 0 ? 'text-accent' : 'text-warn'}>{signed(muscleD)} kg muscle</p>}
          {fatD != null && <p className={fatD <= 0 ? 'text-success' : 'text-warn'}>{signed(fatD)}% fat</p>}
        </div>
      </div>

      <div className="flex gap-4 items-center">
        {/* Silhouette */}
        <svg viewBox="0 0 120 240" style={{ width: 104, height: 208, flexShrink: 0 }}>
          <g stroke={stroke} strokeWidth={1}>
            {/* head + neck (neutral) */}
            <circle cx="60" cy="20" r="12" fill="#26262b" />
            <rect x="55" y="30" width="10" height="9" rx="2" fill="#26262b" />
            {/* shoulders */}
            <rect x="30" y="38" width="60" height="15" rx="7" fill={sty.shoulder.fill} fillOpacity={sty.shoulder.opacity} />
            {/* arms (biceps) */}
            <rect x="21" y="52" width="12" height="50" rx="6" fill={sty.biceps.fill} fillOpacity={sty.biceps.opacity} />
            <rect x="87" y="52" width="12" height="50" rx="6" fill={sty.biceps.fill} fillOpacity={sty.biceps.opacity} />
            {/* chest */}
            <rect x="40" y="51" width="40" height="34" rx="5" fill={sty.chest.fill} fillOpacity={sty.chest.opacity} />
            {/* waist / core */}
            <rect x="44" y="85" width="32" height="24" rx="3" fill={sty.waist.fill} fillOpacity={sty.waist.opacity} />
            {/* hips (neutral) */}
            <rect x="42" y="109" width="36" height="14" rx="4" fill="#26262b" />
            {/* thighs (legs) */}
            <rect x="43" y="123" width="15" height="48" rx="6" fill={sty.thigh.fill} fillOpacity={sty.thigh.opacity} />
            <rect x="62" y="123" width="15" height="48" rx="6" fill={sty.thigh.fill} fillOpacity={sty.thigh.opacity} />
            {/* calves */}
            <rect x="45" y="172" width="12" height="46" rx="5" fill={sty.calf.fill} fillOpacity={sty.calf.opacity} />
            <rect x="63" y="172" width="12" height="46" rx="5" fill={sty.calf.fill} fillOpacity={sty.calf.opacity} />
          </g>
        </svg>

        {/* Per-part stats */}
        <div className="flex-1 flex flex-col gap-2">
          {TAPE_FIELDS.map(p => {
            const waist = p.key === 'waist'
            const d = delta(p.key)
            const dt = deltaText(d, waist)
            const mag = d == null ? 0 : Math.min(Math.abs(d) / 2.5, 1)
            const good = d != null && (waist ? d < 0 : d > 0)
            return (
              <div key={p.key} className="flex items-center gap-2.5">
                <span className="font-sans text-[12px] text-text-dim w-[64px] shrink-0">{p.label}</span>
                <div className="flex-1 h-[6px] rounded-pill bg-panel-inset overflow-hidden">
                  <div
                    className="h-full rounded-pill"
                    style={{ width: `${mag * 100}%`, background: good ? (waist ? '#9CB084' : '#B0413E') : '#D5A45F' }}
                  />
                </div>
                <span className={`font-mono text-[12px] tracking-[-0.01em] w-[44px] text-right shrink-0 ${dt.cls}`}>
                  {dt.text}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {!has2 && (
        <p className="font-sans text-[12px] text-text-dim text-center mt-3.5 leading-[18px]">
          Log measurements again in a few weeks. Your silhouette fills in as each area grows.
        </p>
      )}
    </Card>
  )
}

// ─── Strength progression + PR timeline ─────────────────────────────────────────

function topE1RM(s: Session, exId: string, bw: number): number | null {
  const ex = s.exercises.find(e => e.exerciseId === exId)
  return ex ? bestE1RM(ex, bw) : null
}

export function StrengthSection({ sessions }: { sessions: Session[] }) {
  const done = finished(sessions)
  const bw = latestBodyWeightKg()

  const lifts = [...COMPOUND_IDS]
    .map(id => {
      const series = done
        .map(s => topE1RM(s, id, bw))
        .filter((v): v is number => v != null)
      return { id, name: exerciseById(id)?.name ?? id, series }
    })
    .filter(l => l.series.length > 0)

  const prs = prEvents(sessions).slice(-8).reverse()

  return (
    <>
      {lifts.length > 0 && (
        <div>
          <SectionLabel right="EST. 1RM · KG">Strength</SectionLabel>
          <div className="grid grid-cols-2 gap-2.5">
            {lifts.map(l => {
              const cur = l.series.at(-1)!
              const delta = l.series.length > 1 ? cur - l.series[0] : 0
              return (
                <Card key={l.id}>
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <p className="font-serif text-[14px] text-text font-medium leading-[17px]">{l.name}</p>
                    {delta > 0.5 && <Pill color="accent">+{Math.round(delta)}</Pill>}
                  </div>
                  <p className="font-mono text-[22px] text-text font-medium tracking-[-0.03em]">
                    {Math.round(cur)}<span className="font-sans text-[11px] text-text-dim font-normal ml-0.5">KG</span>
                  </p>
                  <div className="mt-2">
                    <Sparkline data={l.series.map(v => Math.round(v))} />
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {prs.length > 0 && (
        <div>
          <SectionLabel right={`${prs.length} RECENT`}>PR timeline</SectionLabel>
          <Card noPad>
            {prs.map((pr, i) => (
              <div key={i}>
                {i > 0 && <Divider />}
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="w-7 h-7 rounded-card bg-[var(--color-accent-soft)] flex items-center justify-center shrink-0">
                    <Trophy size={13} strokeWidth={1.7} className="text-accent" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-sans text-[13px] text-text font-medium truncate">{exerciseName(pr.log)}</p>
                    <p className="font-mono text-[11px] text-text-dim tracking-[0.03em] mt-0.5">
                      {format(parseKey(pr.session.date), 'EEE d MMM')}
                    </p>
                  </div>
                  <span className="font-mono text-[15px] text-accent font-semibold tracking-[-0.02em] shrink-0">
                    {formatScore(pr.value, logUnit(pr.log))}
                  </span>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {lifts.length === 0 && prs.length === 0 && (
        <Card>
          <EmptyState
            icon={Trophy}
            title="No strength trends yet."
            sub="Finish a few workouts, and your best lifts and records show up here."
          />
        </Card>
      )}
    </>
  )
}

// ─── Muscle-group balance ───────────────────────────────────────────────────────

// Built per call, not at import time: custom lifts carry groups too, and a
// module-level map would leave every one of them out of the balance chart.
function groupsById(): Map<string, MuscleGroup[]> {
  return new Map(resolveLibrary().filter(e => e.groups?.length).map(e => [e.id, e.groups!]))
}

const GROUP_ORDER: MuscleGroup[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core']

const BALANCE_WEEKS = 4

// Where the work actually went over the last few weeks. Catches the classic
// drift: chest and arms every session, legs and core quietly skipped.
export function MuscleBalance({ sessions }: { sessions: Session[] }) {
  const { today } = useLogDate()
  const bw = latestBodyWeightKg()
  const start = startOfWeek(parseKey(today), { weekStartsOn: 1 })
  start.setDate(start.getDate() - 7 * (BALANCE_WEEKS - 1))

  const byId = groupsById()
  const totals = new Map<MuscleGroup, { volume: number; sets: number }>(
    GROUP_ORDER.map(g => [g, { volume: 0, sets: 0 }]),
  )
  let anyWork = false

  for (const s of sessions) {
    if (!s.finishedAt || parseKey(s.date) < start) continue
    for (const ex of s.exercises) {
      const groups = byId.get(ex.exerciseId)
      if (!groups) continue                       // lift with no group tagged
      const unit = logUnit(ex)
      const done = ex.sets.filter(st => st.done)
      if (done.length === 0) continue
      const volume = done.reduce((a, st) => a + setVolume(st, unit, bw), 0)
      anyWork = true
      for (const g of groups) {
        const t = totals.get(g)!
        t.volume += volume / groups.length
        t.sets += done.length / groups.length
      }
    }
  }

  if (!anyWork) return null

  const rows = GROUP_ORDER.map(g => ({ group: g, ...totals.get(g)! }))
  const maxSets = Math.max(...rows.map(r => r.sets), 1)
  const worked = rows.filter(r => r.sets > 0)
  const laggard = worked.length === GROUP_ORDER.length
    ? rows.reduce((min, r) => (r.sets < min.sets ? r : min))
    : rows.find(r => r.sets === 0) ?? null

  return (
    <div>
      <SectionLabel right={`LAST ${BALANCE_WEEKS} WEEKS`}>Balance</SectionLabel>
      <Card>
        <div className="flex flex-col gap-2.5">
          {rows.map(r => {
            const pct = (r.sets / maxSets) * 100
            const lagging = laggard?.group === r.group
            return (
              <div key={r.group} className="flex items-center gap-2.5">
                <span className="font-sans text-[12px] text-text-dim w-[68px] shrink-0">
                  {MUSCLE_LABELS[r.group]}
                </span>
                <div className="flex-1 h-[6px] rounded-pill bg-panel-inset overflow-hidden">
                  <div
                    className="h-full rounded-pill transition-all"
                    style={{ width: `${pct}%`, background: lagging ? '#D5A45F' : '#B0413E' }}
                  />
                </div>
                <span className="font-mono text-[11px] text-text-dim tracking-[-0.01em] w-[54px] text-right shrink-0">
                  {Math.round(r.sets)} sets
                </span>
              </div>
            )
          })}
        </div>
        {laggard && (
          <p className="font-sans text-[12px] text-text-dim leading-[18px] mt-3.5 pt-3 border-t border-[var(--color-divider)]">
            <span className="text-warn font-medium">{MUSCLE_LABELS[laggard.group]}</span>{' '}
            {laggard.sets === 0
              ? `had no logged sets in ${BALANCE_WEEKS} weeks.`
              : `is your least-trained group: ${Math.round(laggard.sets)} sets in ${BALANCE_WEEKS} weeks.`}
          </p>
        )}
      </Card>
    </div>
  )
}

// ─── Nutrition ──────────────────────────────────────────────────────────────
// Calories are only interesting next to what the body did with them, so the
// weight series shares this chart's date axis rather than living elsewhere.

const NUTRITION_DAYS = 30

function macroSeries(days: string[]) {
  // `partial` marks a day rebuilt from the old protein checkboxes: it recorded
  // which supplements were ticked, not what was eaten, so it is drawn faintly
  // and left out of the averages rather than presented as a real intake.
  return days.map(d => ({ ...dayMacros(d), partial: isMigratedDay(d) }))
}

/** A dual-axis chart: calorie bars against their target, weight as a line. */
function CalorieChart({ days, kcal, partial, target, weights }: {
  days: string[]
  kcal: number[]
  partial: boolean[]
  target: number | null
  weights: (number | null)[]
}) {
  const W = 320, H = 96, PAD_X = 4, PAD_TOP = 8, PAD_BOT = 14
  const plotH = H - PAD_TOP - PAD_BOT
  const top = Math.max((target ?? 0) * 1.25, ...kcal, 1)
  const barW = (W - PAD_X * 2) / days.length

  const known = weights.filter((w): w is number => w != null)
  const wMin = known.length ? Math.min(...known) : 0
  const wMax = known.length ? Math.max(...known) : 1
  const wSpan = wMax - wMin || 1

  // Weight is measured occasionally, not daily; carry the last reading forward
  // so the line stays continuous instead of breaking into disconnected dots.
  let carried: number | null = null
  const wPts: [number, number][] = []
  weights.forEach((w, i) => {
    if (w != null) carried = w
    if (carried == null) return
    wPts.push([
      PAD_X + barW * (i + 0.5),
      PAD_TOP + (1 - (carried - wMin) / wSpan) * plotH,
    ])
  })
  const wLine = wPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const targetY = target === null ? null : PAD_TOP + (1 - target / top) * plotH

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 96, display: 'block' }}>
      {kcal.map((v, i) => {
        const h = (v / top) * plotH
        return (
          <rect
            key={i}
            x={PAD_X + barW * i + barW * 0.15}
            y={PAD_TOP + plotH - h}
            width={barW * 0.7}
            height={Math.max(v > 0 ? 1 : 0, h)}
            rx={1}
            className={target !== null && v >= target ? 'fill-success' : 'fill-accent'}
            opacity={v === 0 ? 0 : partial[i] ? 0.28 : 0.75}
          />
        )
      })}
      {targetY !== null && (
        <line
          x1={PAD_X} x2={W - PAD_X} y1={targetY} y2={targetY}
          strokeWidth="1" strokeDasharray="3 3" className="stroke-text-faint"
        />
      )}
      {wPts.length > 1 && (
        <path d={wLine} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-text-dim" />
      )}
      {wPts.length > 0 && (
        <circle cx={wPts.at(-1)![0]} cy={wPts.at(-1)![1]} r={2.5} className="fill-text-dim" />
      )}
    </svg>
  )
}

export function NutritionSection() {
  const { today } = useLogDate()
  const days = useMemo(() => lastDays(today, NUTRITION_DAYS).reverse(), [today])

  const series = useMemo(() => macroSeries(days), [days])
  const t = useMemo(() => targets(), [])

  const weights = useMemo(() => {
    const byDate = new Map(readJSON<MeasurementEntry[]>(KEYS.MEASUREMENTS, []).map(m => [m.date, reading(m, 'weight')]))
    return days.map(d => byDate.get(d) ?? null)
  }, [days])

  // Today isn't over, so it only counts while there is nothing else to go by.
  const full = series.filter(m => !m.partial && (m.kcal > 0 || m.protein > 0))
  const logged = full.length > 1 ? full.filter(m => m !== series.at(-1)) : full
  const partialCount = series.filter(m => m.partial).length
  if (full.length === 0 && partialCount === 0) {
    return (
      <Card>
        <EmptyState
          icon={Apple}
          title="No food logged yet."
          sub="Log a meal in Daily, and your averages show up here."
        />
      </Card>
    )
  }

  const avg = (pick: (m: Macros) => number) =>
    logged.length === 0 ? 0 : Math.round(logged.reduce((a, m) => a + pick(m), 0) / logged.length)

  const bars: { label: string; value: number; target: number | null }[] = [
    { label: 'Protein', value: avg(m => m.protein), target: t?.protein ?? null },
    { label: 'Carbs',   value: avg(m => m.carbs),   target: t?.carbs ?? null },
    { label: 'Fat',     value: avg(m => m.fat),     target: t?.fat ?? null },
  ]

  return (
    <div>
      <SectionLabel right={`${full.length} LOGGED`}>Nutrition</SectionLabel>
      <Card>
        <div className="flex items-baseline justify-between mb-1">
          <div>
            <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">Average day</p>
            <p className="font-serif text-[22px] text-text font-medium tracking-[-0.03em] mt-0.5">
              {logged.length > 0 ? `${avg(m => m.kcal)} kcal` : 'Nothing logged yet'}
            </p>
          </div>
          <p className="font-mono text-[11px] text-text-dim text-right leading-[16px]">
            {t ? `target ${t.kcal}` : 'no target'}
            <span className="block text-text-faint">weight ──</span>
          </p>
        </div>

        <CalorieChart
          days={days}
          kcal={series.map(m => m.kcal)}
          partial={series.map(m => m.partial)}
          target={t?.kcal ?? null}
          weights={weights}
        />

        <p className="font-mono text-[10px] text-text-faint uppercase tracking-[0.08em] flex justify-between mt-1">
          <span>{format(parseKey(days[0]), 'MMM d')}</span>
          <span>{format(parseKey(days.at(-1)!), 'MMM d')}</span>
        </p>

        {partialCount > 0 && (
          <p className="font-sans text-[11px] text-text-faint leading-[15px] mt-2">
            {partialCount} faded {partialCount === 1 ? 'day was' : 'days were'} carried over from
            protein-only logging. Those totals are a floor, so they sit outside the average.
          </p>
        )}

        <Divider className="my-3.5" />

        <div className="grid grid-cols-3 gap-3">
          {bars.map(b => (
            <div key={b.label}>
              <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.06em]">{b.label}</p>
              <p className="font-mono text-[17px] text-text font-medium tracking-[-0.02em] mt-0.5">
                {b.value}{b.target !== null && <span className="text-[11px] text-text-dim"> / {b.target} g</span>}
              </p>
              <div className="h-[3px] rounded-pill bg-panel-inset overflow-hidden mt-1.5">
                <div
                  className={`h-full ${b.target !== null && b.value >= b.target ? 'bg-success' : 'bg-accent'}`}
                  style={{ width: `${b.target !== null && b.target > 0 ? Math.min(100, (b.value / b.target) * 100) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
