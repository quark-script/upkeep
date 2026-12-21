import { useEffect, useMemo, useReducer, useState } from 'react'
import { format } from 'date-fns'
import { Apple, ArrowRight, ChevronRight, Dumbbell, Moon, Pill, Sparkles, StickyNote, type LucideIcon } from 'lucide-react'
import { useOpenDay } from '../hooks/useOpenDay'
import { parseKey } from '../lib/date'
import { useLogDate } from '../lib/dateContext'
import { loggedDays, type LoggedDay } from '../lib/history'
import { exerciseName, formatSet, logUnit, topSet } from '../lib/stats'
import { subscribe } from '../lib/storage'
import type { DayPart, Session } from '../lib/types'
import { Btn, Card, EmptyState, PageTitle, SectionLabel } from '../components/ui'

const PAGE = 30

/** The five things Upkeep tracks, always in this order. None of them ranks above another. */
const PARTS: Record<DayPart, { label: string; Icon: LucideIcon }> = {
  workout: { label: 'Workout',  Icon: Dumbbell },
  food:    { label: 'Food',     Icon: Apple },
  sleep:   { label: 'Sleep',    Icon: Moon },
  meds:    { label: 'Meds',     Icon: Pill },
  skin:    { label: 'Skincare', Icon: Sparkles },
}

// ─── Day ──────────────────────────────────────────────────────────────────────

/** What was lifted, readable without going into the workout. */
function WorkoutDetail({ session }: { session: Session }) {
  return (
    <div className="rounded-card bg-panel-inset border border-[var(--color-panel-border)] px-3.5 py-3 flex flex-col gap-2">
      {session.note && (
        <p className="font-sans text-[12px] text-text-dim leading-[17px] flex gap-1.5 items-start">
          <StickyNote size={12} strokeWidth={1.7} className="text-text-faint shrink-0 mt-0.5" />
          {session.note}
        </p>
      )}
      {session.exercises.map(ex => {
        const top = topSet(ex)
        return top && (
          <div key={ex.exerciseId} className="flex items-baseline justify-between gap-3">
            <span className="font-sans text-[12.5px] text-text truncate">{exerciseName(ex)}</span>
            <span className="font-mono text-[11px] text-text-dim tracking-[0.02em] shrink-0">
              {ex.sets.filter(s => s.done).length}× {formatSet(top, logUnit(ex))}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function DayRow({ day, isToday, open, onToggle }: {
  day: LoggedDay
  isToday: boolean
  open: boolean
  onToggle: () => void
}) {
  const openDay = useOpenDay()
  const date = parseKey(day.date)
  return (
    <div>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left bg-transparent border-none cursor-pointer"
      >
        <div className="w-11 shrink-0 text-center font-mono">
          <p className={`text-[11px] uppercase tracking-[0.06em] ${isToday ? 'text-accent font-semibold' : 'text-text-dim'}`}>
            {format(date, 'EEE')}
          </p>
          <p className="text-[18px] text-text font-medium tracking-[-0.02em] leading-tight">{format(date, 'd')}</p>
        </div>
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {day.facts.map(({ part, text }, i) => {
            const { Icon, label } = PARTS[part]
            return (
              <span
                key={i}
                className={`flex items-center gap-1 font-mono text-[11px] tracking-[0.02em] ${part === 'workout' ? 'text-text font-medium' : 'text-text-dim'}`}
              >
                <Icon size={11} strokeWidth={1.8} aria-label={label} className="text-text-faint shrink-0" />
                {text}
              </span>
            )
          })}
        </div>
        <ChevronRight
          size={16} strokeWidth={1.8}
          className={`text-text-faint shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 flex flex-col gap-2">
          {day.workouts.map(s => <WorkoutDetail key={s.id} session={s} />)}
          {/* Every part, logged or not: a way in, not a claim that something is missing. */}
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PARTS) as DayPart[]).map(part => {
              const { Icon, label } = PARTS[part]
              return (
                <button
                  key={part}
                  onClick={() => openDay(day.date, part)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-card bg-panel-inset border border-[var(--color-panel-border)] font-sans text-[12.5px] text-text font-medium cursor-pointer"
                >
                  <Icon size={14} strokeWidth={1.7} className="text-text-dim shrink-0" />
                  <span className="flex-1 text-left">{label}</span>
                  <ArrowRight size={13} strokeWidth={1.8} className="text-text-faint shrink-0" />
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function History() {
  const { today } = useLogDate()
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)

  // An Undo offered on another screen can still be tapped here.
  const [changes, changed] = useReducer((n: number) => n + 1, 0)
  useEffect(() => subscribe(changed), [])

  const { days, more } = useMemo(() => loggedDays(limit), [limit, changes])
  const months = [...new Set(days.map(d => d.date.slice(0, 7)))]

  return (
    <div className="pt-6 pb-8 flex flex-col gap-5">
      <PageTitle kicker="Every day you logged" title="History." />

      {days.length === 0 && (
        <Card>
          <EmptyState
            icon={Dumbbell}
            title="Nothing logged yet."
            sub="Workouts, food, sleep, meds and skincare you log will show up here, newest first."
          />
        </Card>
      )}

      {months.map(month => (
        <div key={month}>
          <SectionLabel>{format(parseKey(`${month}-01`), 'MMMM yyyy')}</SectionLabel>
          <Card noPad className="divide-y divide-[var(--color-divider)]">
            {days.filter(d => d.date.startsWith(month)).map(d => (
              <DayRow
                key={d.date}
                day={d}
                isToday={d.date === today}
                open={open === d.date}
                onToggle={() => setOpen(open === d.date ? null : d.date)}
              />
            ))}
          </Card>
        </div>
      ))}

      {more && (
        <Btn variant="secondary" fullWidth onClick={() => setLimit(n => n + PAGE)}>Show older days</Btn>
      )}
    </div>
  )
}
