import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Moon, AlertTriangle, ArrowRight, Dumbbell, History as HistoryIcon, Settings, ChevronRight } from 'lucide-react'
import { format, startOfWeek, eachDayOfInterval, endOfWeek, isAfter, isBefore } from 'date-fns'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'
import { dateKey, dayBefore, parseKey } from '../lib/date'
import { doneSets, unfinishedDraft } from '../lib/draft'
import { useClock, useLogDate } from '../lib/dateContext'
import { SPLIT, DAY_MUSCLES, COMPOUND_IDS } from '../lib/data'
import { planFor } from '../lib/library'
import { targets } from '../lib/nutrition'
import { calcStreak, dayTypeFor, TRAINING_DAYS_PER_WEEK } from '../lib/schedule'
import { finished, sessionMinutes, sessionVolume } from '../lib/stats'
import { startWorkout } from '../lib/workout'
import { sleepDurationH } from '../lib/sleep'
import { count } from '../lib/text'
import { useToast } from '../lib/toast'
import type { Session, MeasurementEntry, SleepEntry, WorkoutType, DayType, StoredDraft, Profile, FoodEntry } from '../lib/types'
import { Card, Pill, Stat, SectionLabel, Divider, EmptyState } from '../components/ui'
import { Sheet } from '../components/Sheet'
import { InstallPrompt } from '../components/InstallPrompt'
import { RoutineSummary } from '../components/RoutineSummary'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

const volume = (s: Session) => `${Math.round(sessionVolume(s)).toLocaleString()} kg`

const heroSecondary =
  'px-[18px] py-3.5 bg-transparent text-text-dim font-sans text-[12px] font-medium uppercase tracking-[0.04em] border-none cursor-pointer'

function fmtSleepTime(h: number): string {
  const hh = Math.floor(h) % 24
  const mm = Math.round((h - Math.floor(h)) * 60)
  const ampm = hh < 12 ? 'AM' : 'PM'
  const disp = hh === 0 ? 12 : hh > 12 ? hh - 12 : hh
  return `${disp}:${String(mm).padStart(2, '0')} ${ampm}`
}

function stalledCompound(sessions: Session[], type: WorkoutType) {
  for (const ex of planFor(type).filter(e => COMPOUND_IDS.has(e.id))) {
    const past = sessions
      .filter(s => s.type === type && s.finishedAt)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 3)
    if (past.length < 3) continue
    const ws = past
      .map(s => {
        const el = s.exercises.find(e => e.exerciseId === ex.id)
        if (!el?.sets.length) return null
        return Math.max(...el.sets.map(s => s.weight))
      })
      .filter((w): w is number => w !== null)
    if (ws.length === 3 && ws[0] === ws[1] && ws[1] === ws[2]) {
      return { name: ex.name, weight: ws[0] }
    }
  }
  return null
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function Today() {
  const navigate = useNavigate()
  const toast = useToast()
  const [sessions]     = useLocalStorage<Session[]>(KEYS.SESSIONS, [])
  const [measurements] = useLocalStorage<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])
  const [profile]      = useLocalStorage<Profile | null>(KEYS.PROFILE, null)
  const [showChange, setShowChange] = useState(false)
  const [, setDailySection] = useLocalStorage<string>(KEYS.DAILY_SECTION, 'food')
  const hello = useClock(greeting)
  const { today: todayStr, setActiveDate } = useLogDate()
  const today = parseKey(todayStr)

  const [draft]         = useLocalStorage<StoredDraft | null>(KEYS.workoutDraft(todayStr), null)

  const [foodToday]     = useLocalStorage<FoodEntry[]>(KEYS.foodDay(todayStr), [])
  const [sleepLast]     = useLocalStorage<SleepEntry>(KEYS.sleepDay(dayBefore(todayStr)), {})
  const [dayOverride, setDayOverride] = useLocalStorage<DayType | null>(KEYS.dayOverride(todayStr), null)
  const planned = dayOverride ?? SPLIT[today.getDay()]

  // The day's workout: one under way, one already done, or the plan.
  const allDone   = finished(sessions)
  const underway  = draft && !draft.editingId ? draft : null
  const done      = allDone.filter(s => s.date === todayStr).at(-1)
  const dayType   = underway?.type ?? done?.type ?? planned
  const unfinished = unfinishedDraft(todayStr)

  const openWorkout = (date: string) => { setActiveDate(date); navigate('/workout') }
  const start = (type: WorkoutType) => { if (startWorkout(todayStr, type, sessions)) openWorkout(todayStr) }

  const latestMeasure = [...measurements].sort((a, b) => b.date.localeCompare(a.date))[0]
  const bodyWeight    = latestMeasure?.weight

  const streak = calcStreak(sessions, todayStr)

  const weekStart       = startOfWeek(today, { weekStartsOn: 1 })
  const weekDays        = eachDayOfInterval({ start: weekStart, end: endOfWeek(today, { weekStartsOn: 1 }) })
  const weekSessionCount = sessions.filter(s => {
    const d = parseKey(s.date)
    return !isBefore(d, weekStart) && !isAfter(d, today) && s.finishedAt
  }).length

  // Summed from the hook's own value, so the tiles follow a log without a reload.
  const eatenToday = foodToday.reduce(
    (a, e) => ({ kcal: a.kcal + e.macros.kcal, protein: a.protein + e.macros.protein }),
    { kcal: 0, protein: 0 },
  )
  const macroTargets = targets()

  const stall = !done && dayType !== 'REST' ? stalledCompound(sessions, dayType) : null

  const recentSessions = allDone.slice(-4).reverse()

  const dotStates = weekDays.map(day => {
    const d   = day.getDay()
    const str = dateKey(day)
    const isToday = str === todayStr
    const isRest = dayTypeFor(str) === 'REST'
    const done   = allDone.some(s => s.date === str)
    // Days from before the first workout weren't missed.
    const missed = !done && !isRest && str < todayStr && str > (allDone[0]?.date ?? todayStr)
    return { label: ['S','M','T','W','T','F','S'][d], isRest, isToday, done, missed }
  })

  // A restore reloads the app; surface the result once we're back on Today.
  useEffect(() => {
    const note = sessionStorage.getItem('upkeep:restore-note')
    if (note) {
      sessionStorage.removeItem('upkeep:restore-note')
      toast({ message: note })
    }
  }, [toast])

  const sleepHours = sleepDurationH(sleepLast ?? {})
  const sleepDetail = [
    sleepLast?.phone != null ? `PHONE ${fmtSleepTime(sleepLast.phone)}` : null,
    sleepLast?.quality != null ? `RESTED ${sleepLast.quality}/5` : null,
  ].filter(Boolean).join(' · ')

  const sleepBedTime = sleepLast?.bed
  const sleepStatus  =
    sleepBedTime == null ? null :
    sleepBedTime < 22.75 ? 'on target' :
    sleepBedTime < 23.5  ? 'late'      : 'very late'

  return (
    <div className="pt-6 pb-8 flex flex-col gap-4">
      {/* ── Greeting ── */}
      <div className="flex justify-between items-end">
        <div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em]">
            {format(today, "EEE · MMM d · 'Week' w")}
          </p>
          <h1 className="font-serif text-[30px] leading-[34px] text-text font-medium tracking-[-0.04em] mt-1">
            {hello},<br />{profile?.name ?? 'there'}.
          </h1>
        </div>
        <button
          onClick={() => navigate('/settings')}
          aria-label="Settings"
          className="relative w-[38px] h-[38px] rounded-pill bg-[var(--color-accent-soft)] border border-[var(--color-panel-border)] flex items-center justify-center font-mono text-[12px] text-accent font-semibold shrink-0 cursor-pointer transition-transform active:scale-95"
        >
          {profile?.name ? profile.name.slice(0, 2).toUpperCase() : 'UK'}
          <span className="absolute -bottom-0.5 -right-0.5 w-[15px] h-[15px] rounded-full bg-panel border border-[var(--color-panel-border)] flex items-center justify-center">
            <Settings size={9} strokeWidth={2} className="text-text-dim" />
          </span>
        </button>
      </div>

      {/* ── Today's session hero ── */}
      <Card noPad className="overflow-hidden">
        <div className="px-[18px] pt-[18px] pb-3.5 flex justify-between items-start gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em]">Today's session</p>
            <h2 className="font-serif text-[38px] leading-[40px] text-text font-medium tracking-[-0.06em] mt-1.5 capitalize">
              {dayType === 'REST' ? 'Rest day.' : `${dayType.toLowerCase()} day.`}
            </h2>
            <p className="font-sans text-[13px] text-text-dim mt-1.5">
              {underway ? `Under way · ${count(doneSets(underway), 'set')} logged`
                : done ? ['Done', sessionMinutes(done) && `${sessionMinutes(done)} min`, volume(done)].filter(Boolean).join(' · ')
                : dayType === 'REST' ? 'Walk, hydrate, recover.'
                : `${DAY_MUSCLES[dayType]} · ${count(planFor(dayType).length, 'lift')}`}
            </p>
          </div>
          {streak > 0 && <Pill color="accent" className="shrink-0 mt-1">{streak}d streak</Pill>}
        </div>
        <Divider />
        <div className="flex">
          {underway || (dayType !== 'REST' && !done) ? (
            <button
              onClick={() => (underway ? openWorkout(todayStr) : start(dayType as WorkoutType))}
              className="flex-1 py-3.5 px-4 bg-accent text-accent-text font-sans text-[13px] font-semibold uppercase tracking-[0.06em] flex items-center justify-center gap-2 border-none cursor-pointer"
            >
              {underway ? 'Resume workout' : 'Start workout'} <ArrowRight size={14} strokeWidth={2} />
            </button>
          ) : done && (
            <button onClick={() => openWorkout(todayStr)} className={`flex-1 ${heroSecondary}`}>
              View workout
            </button>
          )}
          {!underway && !done && (
            <button onClick={() => setShowChange(true)} className={`${dayType === 'REST' ? 'flex-1' : ''} ${heroSecondary}`}>
              Change
            </button>
          )}
        </div>
      </Card>

      {/* ── A workout from an earlier day that was never finished ── */}
      {unfinished && (
        <Card className="flex gap-3 items-center" onClick={() => openWorkout(unfinished.date)}>
          <Dumbbell size={16} strokeWidth={1.6} className="text-warn shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-sans text-[13px] text-text font-semibold">
              Unfinished workout · {format(parseKey(unfinished.date), 'EEE d MMM')}
            </p>
            <p className="font-sans text-[12px] text-text-dim mt-0.5 leading-[17px]">
              {count(doneSets(unfinished), 'set')} logged but not saved. Open it to save or discard.
            </p>
          </div>
          <ChevronRight size={14} strokeWidth={1.6} className="text-text-faint shrink-0" />
        </Card>
      )}

      {/* ── Stall alert ── */}
      {stall && (
        <Card warnBorder className="flex gap-3 items-start">
          <AlertTriangle size={16} strokeWidth={1.6} className="text-warn mt-0.5 shrink-0" />
          <div>
            <p className="font-sans text-[13px] text-text font-semibold">{stall.name} stalled</p>
            <p className="font-sans text-[12px] text-text-dim mt-0.5 leading-[17px]">
              {stall.weight} kg for 3 sessions running. Push harder or check form.
            </p>
          </div>
        </Card>
      )}

      <InstallPrompt />

      {/* ── Snapshot ── */}
      <div>
        <SectionLabel right={`WEEK ${format(today, 'w')}`}>Snapshot</SectionLabel>
        <Card>
          <div className="grid grid-cols-2 gap-x-4 gap-y-5">
            <Stat label="Body weight" value={bodyWeight != null ? bodyWeight.toFixed(1) : '–'} unit={bodyWeight != null ? 'KG' : ''} />
            <Stat label="This week"   value={`${weekSessionCount}/${TRAINING_DAYS_PER_WEEK}`} unit="sessions" />
            <Stat
              label="Calories"
              value={eatenToday.kcal}
              unit={macroTargets ? `/ ${macroTargets.kcal}` : 'KCAL'}
              accent={!!macroTargets && eatenToday.kcal >= macroTargets.kcal}
            />
            <Stat
              label="Protein"
              value={Math.round(eatenToday.protein)}
              unit={macroTargets ? `/ ${macroTargets.protein} G` : 'G'}
              accent={!!macroTargets && eatenToday.protein >= macroTargets.protein}
            />
          </div>
          {/* week dots */}
          <div className="mt-5 flex justify-between">
            {dotStates.map((dot, i) => (
              <div key={i} className="flex flex-col items-center gap-1.5">
                <span className="font-mono text-[11px] text-text-dim tracking-[0.05em]">{dot.label}</span>
                <div
                  className={[
                    'w-[18px] h-[18px] transition-colors',
                    dot.done                              ? 'bg-accent'      : '',
                    dot.isToday && !dot.done              ? 'border border-dashed border-accent bg-transparent' : '',
                    dot.missed                            ? 'bg-danger/30'   : '',
                    !dot.done && !dot.isToday && !dot.missed ? 'bg-panel-inset' : '',
                  ].filter(Boolean).join(' ')}
                  style={{
                    borderRadius: dot.isRest ? 0 : 4,
                    transform: dot.isRest ? 'rotate(45deg) scale(0.6)' : 'none',
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ── Meds & skincare due today ── */}
      <RoutineSummary date={todayStr} />

      {/* ── Last night's sleep ── */}
      <Card
        className="flex items-center gap-3.5"
        onClick={() => { setActiveDate(dayBefore(todayStr)); setDailySection('sleep'); navigate('/daily') }}
      >
        <div className="w-10 h-10 rounded-card bg-panel-inset border border-[var(--color-panel-border)] flex items-center justify-center shrink-0">
          <Moon size={18} strokeWidth={1.6} className="text-text-dim" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">Last night</p>
          {sleepHours != null ? (
            <>
              <div className="flex items-center gap-2.5 mt-0.5">
                <p className="font-mono text-[22px] text-text font-medium tracking-[-0.02em]">
                  {sleepHours.toFixed(1)}h
                </p>
                {sleepStatus && (
                  <Pill color={sleepStatus === 'on target' ? 'success' : sleepStatus === 'late' ? 'warn' : 'danger'}>
                    {sleepStatus}
                  </Pill>
                )}
              </div>
              {sleepDetail && (
                <p className="font-mono text-[11px] text-text-dim tracking-[0.04em] mt-0.5">{sleepDetail}</p>
              )}
            </>
          ) : (
            <p className="font-sans text-[14px] text-text-dim mt-1">Not logged yet. Tap to add it.</p>
          )}
        </div>
        <ChevronRight size={14} strokeWidth={1.6} className="text-text-faint shrink-0" />
      </Card>

      {/* ── Recent sessions ── */}
      {recentSessions.length === 0 ? (
        <Card>
          <EmptyState
            icon={Dumbbell}
            title="No sessions yet."
            sub="Complete your first workout and it'll appear here."
          />
        </Card>
      ) : (
        <div>
          <SectionLabel>Recent</SectionLabel>
          <Card noPad>
            {recentSessions.map((s, i) => {
              const dur = sessionMinutes(s)
              return (
                <div
                  key={s.id}
                  className={`flex items-center px-4 py-3.5 ${i < recentSessions.length - 1 ? 'border-b border-[var(--color-divider)]' : ''}`}
                >
                  <div
                    className={`w-1.5 h-9 rounded-full mr-3.5 shrink-0 ${s.type === 'PUSH' ? 'bg-accent' : s.type === 'PULL' ? 'bg-success/70' : 'bg-warn/70'}`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-sans text-[13px] text-text font-medium">
                      {s.type}{' '}
                      <span className="text-text-dim font-normal">· {format(parseKey(s.date), 'EEE d MMM')}</span>
                    </p>
                    <p className="font-mono text-[11px] text-text-dim mt-0.5 tracking-[0.03em]">
                      {volume(s).toUpperCase()} VOL{dur ? ` · ${dur} MIN` : ''}
                    </p>
                  </div>
                </div>
              )
            })}
          </Card>
        </div>
      )}

      {/* ── View history ── */}
      <button
        onClick={() => navigate('/history')}
        className="flex items-center justify-center gap-2 py-2.5 bg-transparent border-none font-sans text-[12px] text-text-dim uppercase tracking-[0.06em] font-medium cursor-pointer hover:text-text transition-colors"
      >
        <HistoryIcon size={13} strokeWidth={1.8} /> View past days
      </button>

      {/* ── Day override modal ── */}
      {showChange && (
        <Sheet title="Change today's session" onClose={() => setShowChange(false)}>
          <div className="px-5 pb-7 flex flex-col gap-2">
            {(['PUSH', 'PULL', 'LEGS', 'REST'] as const).map(type => (
              <button
                key={type}
                onClick={() => { setDayOverride(type); setShowChange(false) }}
                className={`w-full px-4 py-3 rounded-card text-left font-sans text-[14px] font-medium border cursor-pointer transition-colors ${dayType === type ? 'bg-[var(--color-accent-soft)] border-accent text-accent' : 'bg-panel-inset border-[var(--color-panel-border)] text-text'}`}
              >
                {type === 'REST' ? 'Rest day' : `${type} · ${DAY_MUSCLES[type]}`}
              </button>
            ))}
            {dayOverride && (
              <button
                onClick={() => { setDayOverride(null); setShowChange(false) }}
                className="w-full pt-2 text-center font-mono text-[11px] text-text-dim uppercase tracking-[0.06em] bg-transparent border-none cursor-pointer"
              >
                Reset to default ({SPLIT[today.getDay()]})
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}
