import { Fragment, useMemo, useState } from 'react'
import { addDays, format, startOfWeek, subWeeks } from 'date-fns'
import { Scale } from 'lucide-react'
import { useLocation } from 'react-router'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'
import { dateKey, parseKey } from '../lib/date'
import { useLogDate } from '../lib/dateContext'
import {
  BODY_FIELDS, byDate, change, putEntry, reading, readings, TAPE_FIELDS, withReadings, type MeasureKey,
} from '../lib/measurements'
import { calcStreak, dayTypeFor, monthTally, weekTally } from '../lib/schedule'
import { finished } from '../lib/stats'
import { signed, toNumber } from '../lib/text'
import { useToast } from '../lib/toast'
import type { Session, MeasurementEntry } from '../lib/types'
import {
  Card, Stat, SectionLabel, PageTitle, Btn, Pill, Divider, EmptyState, Field, fieldClass, Sparkline, Tabs,
} from '../components/ui'
import { Sheet, SheetBody, SheetFooter } from '../components/Sheet'
import { BurnSection } from '../components/BurnSection'
import { MeasureFields } from '../components/MeasureFields'
import { BodyStory, StrengthSection, MuscleBalance, NutritionSection } from '../components/Insights'

// ─── Training calendar ───────────────────────────────────────────────────────

const WEEKS = 26

type DayState = 'trained' | 'missed' | 'rest' | 'future'

const DAY_COLORS: Record<DayState, string> = {
  trained: 'bg-accent',
  missed:  'bg-danger/30',
  rest:    'bg-panel-inset',
  future:  '',
}

/** The last 26 weeks, Monday to Sunday, and what happened on each day. */
function trainingWeeks(sessions: Session[], today: string) {
  const done = finished(sessions)
  const trained = new Set(done.map(s => s.date))
  const first = done[0]?.date ?? today
  const start = subWeeks(startOfWeek(parseKey(today), { weekStartsOn: 1 }), WEEKS - 1)

  // Training outranks the plan: a workout on a rest day still shows. Nothing was
  // missed before the first workout, or today, which isn't over.
  const stateOf = (key: string): DayState =>
    trained.has(key) ? 'trained'
      : key > today ? 'future'
      : key < first || key === today || dayTypeFor(key) === 'REST' ? 'rest'
      : 'missed'

  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = addDays(start, week * 7 + day)
      const key = dateKey(date)
      return { date, key, state: stateOf(key) }
    }))
}

function TrainingCalendar({ weeks, today }: { weeks: ReturnType<typeof trainingWeeks>; today: string }) {
  const label = 'flex items-center font-mono text-[10px] text-text-dim uppercase tracking-[0.05em] whitespace-nowrap'
  return (
    <div
      className="grid grid-flow-col gap-[3px]"
      style={{ gridTemplateRows: 'repeat(8, auto)', gridTemplateColumns: `14px repeat(${WEEKS}, minmax(0, 1fr))` }}
    >
      <span />
      {['M', '', 'W', '', 'F', '', 'S'].map((d, i) => (
        // No height of its own, or its row would be taller than the others.
        <span key={i} className={`${label} h-0 self-center`}>{d}</span>
      ))}
      {weeks.map(week => (
        <Fragment key={week[0].key}>
          <span className={`${label} h-4`}>{week[0].date.getDate() <= 7 && format(week[0].date, 'MMM')}</span>
          {week.map(day => (
            <span
              key={day.key}
              className={`aspect-square rounded-[2px] ${DAY_COLORS[day.state]} ${day.key === today ? 'ring-1 ring-text' : ''}`}
            />
          ))}
        </Fragment>
      ))}
    </div>
  )
}

// ─── Body ────────────────────────────────────────────────────────────────────

/** The latest reading, how far it has moved since the first, and its line. */
function Trend({ label, unit, values, color }: { label: string; unit: string; values: number[]; color?: string }) {
  const moved = change(values)
  return (
    <Card>
      <div className="flex justify-between items-start gap-2 mb-2">
        <Stat label={label} value={values.at(-1)?.toFixed(1) ?? '–'} unit={values.length > 0 ? unit : ''} />
        {moved !== null && <Pill>{signed(moved)}</Pill>}
      </div>
      <Sparkline data={values} color={color} />
    </Card>
  )
}

/** The last three times the tape came out. */
function TapeTable({ ms }: { ms: MeasurementEntry[] }) {
  const taped = ms.filter(m => TAPE_FIELDS.some(f => reading(m, f.key))).slice(-3)
  if (taped.length === 0) return null

  const columns = { gridTemplateColumns: `1fr repeat(${taped.length}, 56px)` }
  return (
    <div>
      <SectionLabel right="INCHES">Tape</SectionLabel>
      <Card noPad>
        <div className="grid px-3.5 py-2.5 font-mono text-[11px] text-text-dim uppercase tracking-[0.02em]" style={columns}>
          <span>Site</span>
          {taped.map(m => <span key={m.date} className="text-right">{format(parseKey(m.date), 'd MMM')}</span>)}
        </div>
        {TAPE_FIELDS.map(({ key, label }) => {
          const moved = change(readings(taped, key)) ?? 0
          const better = key === 'waist' ? moved < 0 : moved > 0
          return (
            <div key={key} className="grid px-3.5 py-3 items-baseline border-t border-[var(--color-divider)]" style={columns}>
              <span className="font-serif text-[14px] text-text font-medium">{label}</span>
              {taped.map((m, i) => (
                <span
                  key={m.date}
                  className={`text-right font-mono text-[13px] tracking-[-0.02em] ${i < taped.length - 1 ? 'text-text-dim' : better ? 'text-accent font-semibold' : 'text-text'}`}
                >
                  {reading(m, key) ?? '–'}
                </span>
              ))}
            </div>
          )
        })}
      </Card>
    </div>
  )
}

/** Log measurements for a day, or correct what it already has. */
function MeasureSheet({ ms, onSave, onDelete, onClose }: {
  ms: MeasurementEntry[]
  onSave: (entry: MeasurementEntry) => void
  onDelete: (entry: MeasurementEntry) => void
  onClose: () => void
}) {
  const { today } = useLogDate()
  const [date, setDate] = useState(today)
  const [typed, setTyped] = useState<Partial<Record<MeasureKey, string>>>({})
  const saved = ms.find(m => m.date === date)

  // What was typed, or what the day already has. Whatever is left blank wasn't
  // measured, so last time's numbers are only hints, never saved again.
  const text = (key: MeasureKey) => typed[key] ?? String((saved && reading(saved, key)) ?? '')
  const values = Object.fromEntries(
    [...BODY_FIELDS, ...TAPE_FIELDS].map(({ key }) => [key, toNumber(text(key)) ?? 0]),
  )
  const fields = {
    text,
    onType: (key: MeasureKey, value: string) => setTyped(t => ({ ...t, [key]: value })),
    hint: (key: MeasureKey) => readings(ms, key).at(-1)?.toString(),
  }

  return (
    <Sheet title="Log measurements" onClose={onClose}>
      <SheetBody>
        <Field label="Date">
          <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} className={fieldClass} />
        </Field>
        <MeasureFields title="Body" fields={BODY_FIELDS} {...fields} />
        <MeasureFields title="Tape · inches" fields={TAPE_FIELDS} {...fields} />
        <p className="font-sans text-[12px] text-text-dim leading-[17px]">
          Leave blank what you didn't measure.
        </p>
      </SheetBody>
      <SheetFooter>
        {saved && <Btn variant="secondary" onClick={() => onDelete(saved)}>Delete</Btn>}
        <Btn
          className="flex-1"
          disabled={!date || date > today || Object.values(values).every(v => v === 0)}
          onClick={() => onSave(withReadings(date, values, saved))}
        >
          Save measurements
        </Btn>
      </SheetFooter>
    </Sheet>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

type Tab = 'training' | 'body' | 'food'

const TABS: { key: Tab; label: string; kicker: string }[] = [
  { key: 'training', label: 'Training', kicker: `Last ${WEEKS} weeks` },
  { key: 'body',     label: 'Body',     kicker: 'Since you started' },
  { key: 'food',     label: 'Food',     kicker: 'Last 30 days' },
]

export default function Progress() {
  const toast = useToast()
  const { today } = useLogDate()
  const [sessions] = useLocalStorage<Session[]>(KEYS.SESSIONS, [])
  const [measurements, setMeasurements] = useLocalStorage<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])
  const [measuring, setMeasuring] = useState(false)
  // Another screen can ask for a tab.
  const [tab, setTab] = useState<Tab>(useLocation().state?.tab ?? 'training')

  const weeks  = useMemo(() => trainingWeeks(sessions, today), [sessions, today])
  const days   = (state: DayState) => weeks.flat().filter(d => d.state === state).length
  const streak = calcStreak(sessions, today)
  const ms     = byDate(measurements)

  const put = (entry: MeasurementEntry) => setMeasurements(prev => putEntry(prev, entry))

  const remove = (entry: MeasurementEntry) => {
    setMeasurements(prev => prev.filter(m => m.date !== entry.date))
    setMeasuring(false)
    toast({ message: 'Measurements deleted', actionLabel: 'Undo', onAction: () => put(entry) })
  }

  return (
    <>
      <div className="pt-6 pb-8 flex flex-col gap-5">
        <PageTitle kicker={TABS.find(t => t.key === tab)!.kicker} title="Progress." />

        <Tabs options={TABS} value={tab} onChange={setTab} />

        {tab === 'training' && (
          <>
            {/* ── Streak stats + heatmap ── */}
            <Card>
              <div className="grid grid-cols-[1fr_1fr_auto] gap-3 mb-5">
                <Stat label="Streak"  value={streak} unit={streak === 1 ? 'DAY' : 'DAYS'} accent />
                <Stat label="This wk" value={weekTally(sessions, today)} />
                <Stat label="This mo" value={monthTally(sessions, today)} />
              </div>

              <TrainingCalendar weeks={weeks} today={today} />

              <Divider className="mt-3.5 mb-3" />
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-[11px] text-text-dim uppercase tracking-[0.06em]">
                {[
                  { state: 'trained', text: `Trained · ${days('trained')}` },
                  { state: 'missed',  text: `Missed · ${days('missed')}` },
                  { state: 'rest',    text: 'Rest' },
                ].map(({ state, text }) => (
                  <span key={state} className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className={`w-2 h-2 rounded-[2px] ${DAY_COLORS[state as DayState]}`} />
                    {text}
                  </span>
                ))}
              </div>
            </Card>

            {/* ── Strength progression + PRs ── */}
            <StrengthSection sessions={sessions} />

            {/* ── Where the work actually went ── */}
            <MuscleBalance sessions={sessions} />
          </>
        )}

        {tab === 'food' && (
          <>
            <NutritionSection />
            <BurnSection />
          </>
        )}

        {tab === 'body' && (ms.length === 0 ? (
          <Card>
            <EmptyState
              icon={Scale}
              title="No measurements yet."
              sub="Log your first entry to start tracking weight and body composition."
              action={<Btn onClick={() => setMeasuring(true)}>+ Log measurements</Btn>}
            />
          </Card>
        ) : (
          <>
            <BodyStory ms={ms} />

            <div className="flex flex-col gap-2.5">
              <Trend label="Weight" unit="KG" values={readings(ms, 'weight')} />
              <div className="grid grid-cols-2 gap-2.5">
                <Trend label="Body fat" unit="%" values={readings(ms, 'bodyFat')} color="#EDEAE3" />
                <Trend label="Muscle" unit="KG" values={readings(ms, 'muscleMass')} />
              </div>
            </div>

            <TapeTable ms={ms} />

            <Btn fullWidth onClick={() => setMeasuring(true)}>+ Log new measurements</Btn>
          </>
        ))}
      </div>

      {measuring && (
        <MeasureSheet
          ms={ms}
          onSave={entry => { if (put(entry)) setMeasuring(false) }}
          onDelete={remove}
          onClose={() => setMeasuring(false)}
        />
      )}
    </>
  )
}
