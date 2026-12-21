import { useState } from 'react'
import { Moon, Clock, Sunrise, X } from 'lucide-react'
import { format } from 'date-fns'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS, readJSON } from '../lib/storage'
import {
  averageTime, bedtimeStatus, DEFAULT_BEDTIME, formatTime, fromHHMM, hoursBetween, sleepDurationH, toHHMM,
} from '../lib/sleep'
import { useClock, useLogDate } from '../lib/dateContext'
import { dayBefore, lastDays, parseKey } from '../lib/date'
import type { Settings, SleepEntry } from '../lib/types'
import { Card, PageTitle, Divider } from '../components/ui'
import { DateStrip } from '../components/DateStrip'
import { MedicinesCard } from '../components/Medicines'
import { SkincareCard } from '../components/Skincare'
import { FoodDay } from '../components/FoodDay'

// ─── SleepTracker ─────────────────────────────────────────────────────────────

const nowTime = () => new Date().getHours() + new Date().getMinutes() / 60

// The chart runs from an hour before the target bedtime.
const CHART_HOURS = 11

/** Where a time falls on the chart, in %. */
function toX(time: number, target: number): number {
  const middle = target - 1 + CHART_HOURS / 2
  const x = (hoursBetween(middle % 24, time) + CHART_HOURS / 2) / CHART_HOURS
  return Math.max(0, Math.min(100, x * 100))
}

const BAR_COLORS = { 'on time': 'bg-success', late: 'bg-warn', 'very late': 'bg-danger' }

type SleepStage = 'phone' | 'bed' | 'awake'

const SLEEP_STAGES: { k: SleepStage; label: string }[] = [
  { k: 'phone', label: 'Phone away' },
  { k: 'bed',   label: 'In bed'     },
  { k: 'awake', label: 'Awake'      },
]

const QUALITY_LABELS = ['Wrecked', 'Rough', 'OK', 'Good', 'Fully rested']

function SleepTracker({ date, isToday, label }: { date: string; isToday: boolean; label: string }) {
  const { today } = useLogDate()
  const [sleep, setSleep] = useLocalStorage<SleepEntry>(KEYS.sleepDay(date), {})
  // The night before the one being edited, where a morning wake-up belongs.
  const prevKey = dayBefore(date)
  const [prevSleep, setPrevSleep] = useLocalStorage<SleepEntry>(KEYS.sleepDay(prevKey), {})
  const [{ bedtime: target = DEFAULT_BEDTIME }, setSettings] = useLocalStorage<Settings>(KEYS.SETTINGS, {})
  const isMorning = useClock(() => new Date().getHours() < 12)

  // Week chart always reflects the real trailing 7 days.
  const week = lastDays(today, 7).reverse().map(key => {
    const entry = readJSON<SleepEntry>(KEYS.sleepDay(key), {})
    return { key, ...entry, hours: sleepDurationH(entry) }
  })
  const nights = week.flatMap(d => d.hours ?? [])
  const avgHours = nights.length > 0 ? nights.reduce((a, h) => a + h, 0) / nights.length : null

  const setStage = (k: SleepStage, v: number | undefined) => {
    setSleep(prev => {
      const next = { ...prev }
      if (v == null) delete next[k]
      else next[k] = v
      return next
    })
  }

  const anyLogged = sleep.phone != null || sleep.bed != null || sleep.awake != null || sleep.quality != null

  // Duration of the night being edited, shown live as the times go in.
  const thisDuration = sleepDurationH(sleep)

  // You wake up on *this* date, but the night is filed under yesterday. Rather
  // than make you go find it, offer to fill it in from here.
  //
  // Only this morning: the button stores the time on the clock, which says nothing
  // about a night further back, or about when you woke once it's the afternoon.
  const needsPrevWake = isToday && isMorning && prevSleep.bed != null && prevSleep.awake == null
  const nightLabel = format(parseKey(date), 'EEE d MMM')

  return (
    <Card noPad>
      {/* Header */}
      <div className="px-[18px] py-4 border-b border-[var(--color-divider)] flex items-center gap-3">
        <div className="w-10 h-10 rounded-card bg-panel-inset border border-[var(--color-panel-border)] flex items-center justify-center shrink-0">
          <Moon size={18} strokeWidth={1.6} className="text-text" />
        </div>
        <div className="flex-1">
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">Sleep · this week</p>
          <p className="font-serif text-[20px] text-text font-medium tracking-[-0.03em] mt-0.5">
            Avg ·{' '}
            <span className="font-mono">{avgHours != null ? `${avgHours.toFixed(1)}h` : '–'}</span>
          </p>
        </div>
        <label className="text-right cursor-pointer">
          <span className="block font-mono text-[10px] text-text-dim uppercase tracking-[0.12em]">Target</span>
          <input
            type="time"
            aria-label="Target bedtime"
            value={toHHMM(target)}
            onChange={e => {
              const bedtime = fromHHMM(e.target.value)
              if (bedtime !== undefined) setSettings(s => ({ ...s, bedtime }))
            }}
            className="bg-transparent border-none outline-none p-0 font-mono text-[16px] text-accent font-semibold"
          />
        </label>
      </div>

      {/* Averages strip */}
      <div className="grid grid-cols-3 border-b border-[var(--color-divider)]">
        {SLEEP_STAGES.map((s, i) => {
          const avg = averageTime(week.flatMap(d => d[s.k] ?? []))
          return (
            <div key={s.k} className={`px-3.5 py-3 ${i > 0 ? 'border-l border-[var(--color-divider)]' : ''}`}>
              <p className="font-mono text-[10px] text-text-dim uppercase tracking-[0.09em]">{s.label}</p>
              <p className="font-mono text-[17px] text-text font-medium tracking-[-0.02em] mt-1">
                {avg != null ? formatTime(avg) : '–'}
              </p>
            </div>
          )
        })}
      </div>

      {/* Per-day timeline */}
      <div className="px-3.5 pt-4 pb-2">
        {/* axis labels */}
        <div className="relative h-[15px] mb-1.5 ml-[36px] mr-[60px]">
          {[0, 2, 4, 6, 8, 10].map(i => {
            const h = (Math.ceil(target - 1) + i) % 24
            return (
              <span
                key={i}
                className="absolute -translate-x-1/2 font-mono text-[10px] text-text-faint tracking-[0.06em]"
                style={{ left: `${toX(h, target)}%` }}
              >
                {h % 12 || 12}{h < 12 ? 'A' : 'P'}
              </span>
            )
          })}
        </div>

        {week.map(d => {
          const px = d.phone != null ? toX(d.phone, target) : null
          const bx = d.bed   != null ? toX(d.bed,   target) : null
          const ax = d.awake != null ? toX(d.awake, target) : null

          return (
            <div
              key={d.key}
              className="grid items-center gap-2 py-1.5"
              style={{ gridTemplateColumns: '28px 1fr 52px' }}
            >
              <span
                className={`font-mono text-[11px] uppercase tracking-[0.06em] ${d.key === today ? 'text-accent font-semibold' : 'text-text-dim'}`}
              >
                {format(parseKey(d.key), 'EEEEEE')}
              </span>

              {/* track */}
              <div className="relative h-[18px]">
                {/* base track */}
                <div className="absolute left-0 right-0 top-[7px] h-[3px] rounded-pill bg-panel-inset" />

                {/* asleep bar (bed → awake) */}
                {d.hours != null && (
                  <div
                    className={`absolute top-[5px] h-[7px] rounded-pill opacity-[0.85] ${BAR_COLORS[bedtimeStatus(d.bed!, target)]}`}
                    style={{ left: `${bx}%`, width: `${ax! - bx!}%` }}
                  />
                )}

                {/* phone marker (vertical tick) */}
                {px != null && (
                  <div
                    className="absolute top-[2px] w-[2px] h-[14px] bg-text-dim"
                    style={{ left: `${px}%`, transform: 'translateX(-1px)' }}
                  />
                )}

                {/* bed marker (white dot) */}
                {bx != null && (
                  <div
                    className="absolute top-0 flex items-center justify-center h-[18px]"
                    style={{ left: `${bx}%`, width: 8, transform: 'translateX(-4px)' }}
                  >
                    <div className="w-2 h-2 rounded-pill bg-text" />
                  </div>
                )}

                {/* awake marker (accent dot) */}
                {ax != null && (
                  <div
                    className="absolute top-0 flex items-center justify-center h-[18px]"
                    style={{ left: `${ax}%`, width: 10, transform: 'translateX(-5px)' }}
                  >
                    <div className="w-2.5 h-2.5 rounded-pill bg-accent ring-2 ring-bg" />
                  </div>
                )}

                {/* target line */}
                <div
                  className="absolute top-[-2px] bottom-[-2px] w-px bg-accent opacity-20"
                  style={{ left: `${toX(target, target)}%` }}
                />
              </div>

              <div className="font-mono text-[11px] text-text-dim tracking-[-0.01em] text-right">
                {d.hours != null ? `${d.hours.toFixed(1)}h` : '–'}
              </div>
            </div>
          )
        })}
      </div>

      {/* Legend */}
      <div className="px-[18px] pb-3 flex gap-4 font-mono text-[10px] text-text-faint uppercase tracking-[0.06em]">
        <span className="flex items-center gap-1.5">
          <span className="w-[2px] h-3 bg-text-dim inline-block" />Phone away
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-pill bg-text inline-block" />In bed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-pill bg-accent inline-block" />Awake
        </span>
      </div>

      <Divider />

      {/* Last night's wake-up, logged from the morning you're actually in */}
      {needsPrevWake && (
        <div className="px-[18px] py-3 bg-[var(--color-accent-soft)] border-b border-[var(--color-divider)] flex items-center gap-3">
          <Sunrise size={16} strokeWidth={1.7} className="text-accent shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-sans text-[13px] text-text font-medium">Woke up this morning?</p>
            <p className="font-sans text-[12px] text-text-dim leading-[16px] mt-0.5">
              {format(parseKey(prevKey), 'EEE')} night has a bedtime but no wake time.
            </p>
          </div>
          <button
            onClick={() => setPrevSleep(prev => ({ ...prev, awake: nowTime() }))}
            className="shrink-0 px-3 py-2 rounded-card bg-accent text-accent-text font-mono text-[11px] font-semibold uppercase tracking-[0.06em] border-none cursor-pointer"
          >
            Log now
          </button>
        </div>
      )}

      {/* Day cycle logger: editable times, any order, log later */}
      <div className="px-[18px] py-4">
        <div className="flex justify-between items-center mb-1">
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">
            {isToday ? 'Tonight · cycle' : `${label} · cycle`}
          </p>
          {anyLogged && (
            <button
              onClick={() => setSleep({})}
              className="font-mono text-[10px] text-text-faint uppercase tracking-[0.06em] bg-transparent border-none cursor-pointer hover:text-warn transition-colors"
            >
              Clear
            </button>
          )}
        </div>
        <p className="font-sans text-[11px] text-text-faint leading-[15px] mb-3">
          Night of {nightLabel}. "Awake" is the next morning.
          {thisDuration != null && (
            <span className="text-text-dim"> · <span className="font-mono">{thisDuration.toFixed(1)}h</span> in bed</span>
          )}
        </p>

        <div className="flex flex-col gap-2">
          {SLEEP_STAGES.map(s => {
            const val = sleep[s.k]
            const on = val != null
            return (
              <div
                key={s.k}
                className={[
                  'flex items-center gap-3 px-3 py-2.5 rounded-card border transition-colors',
                  on ? 'bg-[var(--color-accent-soft)] border-accent' : 'bg-panel-inset border-[var(--color-panel-border)]',
                ].join(' ')}
              >
                <span className={`font-mono text-[11px] uppercase tracking-[0.08em] font-semibold w-[78px] shrink-0 ${on ? 'text-accent' : 'text-text-dim'}`}>
                  {s.label}
                </span>
                <input
                  type="time"
                  aria-label={s.label}
                  value={on ? toHHMM(val) : ''}
                  onChange={e => setStage(s.k, fromHHMM(e.target.value))}
                  className="flex-1 min-w-0 bg-transparent border-none outline-none font-mono text-[16px] text-text"
                />
                <button
                  onClick={() => setStage(s.k, nowTime())}
                  className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.06em] text-text-dim hover:text-accent bg-transparent border-none cursor-pointer shrink-0 px-1.5 py-1"
                >
                  <Clock size={11} strokeWidth={1.8} /> Now
                </button>
                {on && (
                  <button
                    onClick={() => setStage(s.k, undefined)}
                    className="w-5 h-5 flex items-center justify-center rounded-full bg-panel border border-[var(--color-panel-border)] cursor-pointer shrink-0"
                    aria-label={`Clear ${s.label.toLowerCase()}`}
                  >
                    <X size={10} strokeWidth={2} className="text-text-dim" />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {/* Quality: the part a clock can't measure */}
        <div className="mt-3.5 pt-3.5 border-t border-[var(--color-divider)]">
          <div className="flex items-center justify-between mb-2">
            <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.1em]">How rested</p>
            {sleep.quality != null && (
              <span className="font-sans text-[11px] text-text-dim">{QUALITY_LABELS[sleep.quality - 1]}</span>
            )}
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map(q => {
              const on = sleep.quality === q
              return (
                <button
                  key={q}
                  aria-label={`${QUALITY_LABELS[q - 1]} (${q} of 5)`}
                  onClick={() => setSleep(prev => ({ ...prev, quality: prev.quality === q ? undefined : q }))}
                  className={[
                    'flex-1 py-2.5 rounded-card border font-mono text-[13px] font-medium cursor-pointer transition-colors',
                    on
                      ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
                      : 'bg-panel-inset border-[var(--color-panel-border)] text-text-dim',
                  ].join(' ')}
                >
                  {q}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </Card>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

type Section = 'food' | 'sleep' | 'meds' | 'skin'

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'food',  label: 'Food' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'meds',  label: 'Meds' },
  { key: 'skin',  label: 'Skin' },
]

export default function Daily() {
  const { activeDate, isToday } = useLogDate()
  // Remembered across visits so you land where you last worked. Held here as
  // well, so the tabs still switch when storage is full.
  const [lastSection, setLastSection] = useLocalStorage<Section>(KEYS.DAILY_SECTION, 'food')
  const [section, setSection] = useState(lastSection)
  const date = parseKey(activeDate)
  const label = isToday ? 'Today' : format(date, 'EEE · MMM d')

  return (
    <div className="pt-6 pb-8 flex flex-col gap-5">
      <PageTitle kicker={format(date, 'EEE · MMM d')} title="Daily." />
      <DateStrip />

      <div className="grid grid-cols-4 gap-1.5">
        {SECTIONS.map(s => (
          <button
            key={s.key}
            onClick={() => { setSection(s.key); setLastSection(s.key) }}
            className={[
              'py-2 rounded-card border font-sans text-[11px] font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors',
              s.key === section
                ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
                : 'bg-panel-inset border-[var(--color-panel-border)] text-text-dim',
            ].join(' ')}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'food'  && <FoodDay key={`f-${activeDate}`} date={activeDate} isToday={isToday} label={label} />}
      {section === 'sleep' && <SleepTracker     key={`s-${activeDate}`} date={activeDate} isToday={isToday} label={label} />}
      {section === 'meds'  && <MedicinesCard    key={`m-${activeDate}`} date={activeDate} isToday={isToday} />}
      {section === 'skin'  && <SkincareCard     key={`k-${activeDate}`} date={activeDate} isToday={isToday} />}

      {!isToday && (
        <p className="text-center font-mono text-[11px] text-text-dim uppercase tracking-[0.14em]">
          Editing a past day
        </p>
      )}
    </div>
  )
}
