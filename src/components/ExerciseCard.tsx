import { useEffect, useState } from 'react'
import { ArrowUp, Check, LineChart, Minus, Plus, StickyNote, X } from 'lucide-react'
import { stepsFor, unitLabels, type Bump } from '../lib/progression'
import { formatSet } from '../lib/stats'
import { toNumber } from '../lib/text'
import type { Exercise, LiveSet, LoadUnit, SetEntry } from '../lib/types'
import { Btn, Pill } from './ui'

/** Sessions in a row a planned lift can be skipped before the card asks about it. */
const SKIP_PROMPT_AFTER = 3

const change = (now: number, before: number) => +(now - before).toFixed(2)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

// ─── NumField ─────────────────────────────────────────────────────────────────

function NumField({ value, onChange, label, suffix, done }: {
  value: number
  onChange: (v: number) => void
  label: string
  suffix: string
  done: boolean
}) {
  const [raw, setRaw] = useState(String(value))

  useEffect(() => setRaw(String(value)), [value])

  return (
    <div className="flex items-baseline gap-1.5 min-w-0">
      <input
        inputMode="decimal"
        aria-label={label}
        value={raw}
        onChange={e => {
          setRaw(e.target.value)
          const n = toNumber(e.target.value)
          if (n !== null) onChange(n)
        }}
        onFocus={e => e.target.select()}
        // Never leave a blank or half-typed number on show while another one is saved.
        onBlur={() => setRaw(String(value))}
        // Grows with the value: a fixed width clipped decimals like "72.5".
        style={{ width: `${Math.max(2.4, raw.length + 0.5)}ch` }}
        className={`bg-transparent border-none outline-none p-0 m-0 font-mono text-[18px] font-medium tracking-[-0.02em] text-left ${done ? 'text-accent' : 'text-text'}`}
      />
      {suffix && <span className="font-mono text-[10px] text-text-dim tracking-[0.04em]">{suffix}</span>}
    </div>
  )
}

// ─── Stepper ──────────────────────────────────────────────────────────────────
// Typing "62.5" mid-set is the slowest moment in the app; one tap beats a keypad.

function Stepper({ onStep, label }: { onStep: (dir: 1 | -1) => void; label: string }) {
  const btn =
    'w-7 h-7 rounded-card bg-panel-inset border border-[var(--color-panel-border)] flex items-center justify-center cursor-pointer transition-transform active:scale-90 shrink-0'
  return (
    <div className="flex items-center gap-1">
      <button onClick={() => onStep(-1)} className={btn} aria-label={`Decrease by ${label}`}>
        <Minus size={12} strokeWidth={2.2} className="text-text-dim" />
      </button>
      <span className="font-mono text-[9px] text-text-faint uppercase tracking-[0.04em] min-w-[26px] text-center">
        {label}
      </span>
      <button onClick={() => onStep(1)} className={btn} aria-label={`Increase by ${label}`}>
        <Plus size={12} strokeWidth={2.2} className="text-text-dim" />
      </button>
    </div>
  )
}

// ─── SetRow ───────────────────────────────────────────────────────────────────

const columns = (isTime: boolean) => ({ gridTemplateColumns: isTime ? '28px 1fr 60px 44px' : '28px 1fr 1fr 60px 44px' })

/** How a set compares with last time: what to match before it's done, the difference after. */
function VersusLast({ set, last, isTime }: { set: LiveSet; last: SetEntry | null; isTime: boolean }) {
  if (!last) return <span className="text-text-faint">–</span>
  if (!set.done) {
    return <span className="text-text-faint">↳ {isTime ? `${last.reps}s` : `${last.weight}×${last.reps}`}</span>
  }
  const load = isTime ? 0 : change(set.actW, last.weight)
  const count = change(set.actR, last.reps)
  if (load === 0 && count === 0) return <span className="text-text-dim">= last</span>
  return (
    <span className={load > 0 || (load === 0 && count > 0) ? 'text-accent' : 'text-warn'}>
      {[load !== 0 && `${signed(load)}kg`, count !== 0 && `${signed(count)}${isTime ? 's' : 'r'}`]
        .filter(Boolean).join(' · ')}
    </span>
  )
}

function SetRow({ n, set, unit, step, last, active, onChange }: {
  n: number
  set: LiveSet
  unit: LoadUnit
  step: { load: number; count: number }
  last: SetEntry | null
  active: boolean
  onChange: (s: LiveSet) => void
}) {
  const { done } = set
  const isTime = unit === 'time'
  const labels = unitLabels(unit)
  const nudge = (field: 'actW' | 'actR', by: number) =>
    onChange({ ...set, [field]: Math.max(0, +(set[field] + by).toFixed(2)) })

  return (
    <div className={`transition-colors ${n > 1 ? 'border-t border-[var(--color-divider)]' : ''} ${done ? 'bg-[var(--color-accent-soft)]' : ''}`}>
      <div className="grid items-center gap-2 px-3.5 py-2.5" style={columns(isTime)}>
        <span className="font-mono text-[11px] text-text-dim tracking-[0.06em]">{String(n).padStart(2, '0')}</span>

        {!isTime && (
          <NumField label={`Set ${n} weight`} value={set.actW} suffix={labels.load} done={done} onChange={v => onChange({ ...set, actW: v })} />
        )}
        <NumField label={`Set ${n} ${isTime ? 'seconds' : 'reps'}`} value={set.actR} suffix={labels.count} done={done} onChange={v => onChange({ ...set, actR: v })} />

        <div className="text-right font-mono text-[10px] tracking-[0.04em]">
          <VersusLast set={set} last={last} isTime={isTime} />
        </div>

        <button
          onClick={() => { if (!done) navigator.vibrate?.(15); onChange({ ...set, done: !done }) }}
          aria-label={done ? `Unlog set ${n}` : `Log set ${n}`}
          className={`w-8 h-8 rounded-card flex items-center justify-center justify-self-end transition-colors ${done ? 'bg-accent' : 'bg-transparent border border-[var(--color-panel-border)]'}`}
        >
          {done && <Check size={15} strokeWidth={2} className="text-accent-text" />}
        </button>
      </div>

      {/* Steppers ride on the set you're about to do; no clutter on the rest. */}
      {active && (
        <div className="flex items-center gap-3 pl-[46px] pr-3.5 pb-2.5 -mt-0.5 flex-wrap">
          {!isTime && <Stepper label={String(step.load)} onStep={dir => nudge('actW', dir * step.load)} />}
          <Stepper label={isTime ? `${step.count}s` : `${step.count} rep`} onStep={dir => nudge('actR', dir * step.count)} />
        </div>
      )}
    </div>
  )
}

// ─── ExerciseCard ─────────────────────────────────────────────────────────────

const footerButton =
  'flex items-center gap-1.5 font-sans text-[11px] uppercase tracking-[0.06em] bg-transparent border-none cursor-pointer'

export function ExerciseCard({
  exercise, number, open, onToggle, sets, onSets, last, isRecord, note, onNote, onHistory, onSkip,
  bump, onBump, onWaveOff, skippedFor, onKeep, onDrop, onSwap,
}: {
  exercise: Exercise
  number: number
  open: boolean
  onToggle: () => void
  sets: LiveSet[]
  onSets: (sets: LiveSet[]) => void
  /** The top set last time. Null the first time the lift is logged. */
  last: SetEntry | null
  isRecord: boolean
  note: string
  onNote: (v: string) => void
  onHistory: () => void
  onSkip: () => void
  /** More weight, once it's been earned. */
  bump: Bump | null
  onBump: () => void
  onWaveOff: () => void
  /** Sessions in a row this lift was skipped. */
  skippedFor: number
  onKeep: () => void
  onDrop: () => void
  onSwap: () => void
}) {
  const unit = exercise.unit ?? 'kg'
  const isTime = unit === 'time'
  const doneCount = sets.filter(s => s.done).length
  const allDone = sets.length > 0 && doneCount === sets.length
  const next = sets.findIndex(s => !s.done)
  // Aiming higher, asking about a skipped lift: all for one you haven't started.
  // Once a set is logged there is nothing left to decide.
  const untouched = doneCount === 0
  const first = sets[0]
  const raised = !untouched || !last || !first ? 0
    : isTime ? change(first.actR, last.reps) : change(first.actW, last.weight)

  const addSet = () => {
    const like = sets.at(-1) ?? { actW: last?.weight ?? 0, actR: last?.reps ?? 10 }
    onSets([...sets, { ...like, done: false }])
  }

  return (
    <div
      className={`bg-panel rounded-card-lg overflow-hidden border shadow-card transition-colors ${open ? 'border-accent' : 'border-[var(--color-panel-border)]'}`}
    >
      {/* ── Header ── */}
      <div className="flex items-start">
        <button
          onClick={onToggle}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-start gap-2.5 pl-4 pr-1.5 py-3.5 text-left bg-transparent border-none cursor-pointer"
        >
          <span
            className={`w-[22px] h-[22px] rounded-pill shrink-0 mt-0.5 flex items-center justify-center font-mono text-[10px] font-semibold transition-colors ${allDone ? 'bg-accent text-accent-text' : 'bg-transparent text-text-dim border border-[var(--color-panel-border)]'}`}
          >
            {allDone ? <Check size={12} strokeWidth={2.5} /> : number}
          </span>

          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="font-serif text-[17px] text-text font-medium tracking-[-0.02em]">{exercise.name}</span>
              {isRecord && <Pill color="accent">NEW PR</Pill>}
              {raised > 0 && <Pill color="success">TARGET +{raised}{isTime ? 'S' : 'KG'}</Pill>}
              {note.trim() && <Pill color="dim">NOTE</Pill>}
            </span>
            <span className="flex items-center gap-3 mt-1 font-mono text-[11px] text-text-dim tracking-[0.04em]">
              <span>{exercise.defaultSets} × {exercise.defaultReps}</span>
              <span className="opacity-40">·</span>
              <span>{last ? `LAST: ${formatSet(last, unit)}` : 'FIRST TIME'}</span>
            </span>
          </span>

          <span className="shrink-0 pt-1 font-mono text-[13px] text-text-dim font-medium tracking-[0.04em]">
            {doneCount}/{sets.length}
          </span>
        </button>
        <button
          onClick={onHistory}
          aria-label={`History for ${exercise.name}`}
          className="shrink-0 mt-3 mr-3 w-7 h-7 rounded-card flex items-center justify-center bg-transparent border-none cursor-pointer text-text-faint hover:text-text transition-colors"
        >
          <LineChart size={14} strokeWidth={1.8} />
        </button>
      </div>

      {/* ── Earned increase ── */}
      {bump && untouched && raised <= 0 && (
        <div className="flex items-center gap-1 pl-[46px] pr-4 pb-3.5 -mt-1.5">
          <button
            onClick={onBump}
            title={bump.reason}
            className="flex items-center gap-1 px-2 py-[3px] rounded-pill border border-accent bg-[var(--color-accent-soft)] font-mono text-[10px] text-accent uppercase tracking-[0.06em] font-medium cursor-pointer shrink-0"
          >
            <ArrowUp size={10} strokeWidth={2.5} />
            {bump.to}{isTime ? 's' : ' kg'} ready
          </button>
          <button
            onClick={onWaveOff}
            aria-label="Not today"
            className="w-5 h-5 flex items-center justify-center rounded-full bg-transparent border-none cursor-pointer text-text-faint hover:text-text-dim transition-colors shrink-0"
          >
            <X size={11} strokeWidth={2} />
          </button>
        </div>
      )}

      {/* ── Plan drift ── */}
      {skippedFor >= SKIP_PROMPT_AFTER && untouched && (
        <div className="mx-4 mb-3 px-3 py-2.5 rounded-card bg-panel-inset border border-[var(--color-panel-border)]">
          <p className="font-sans text-[12px] text-text-dim leading-[17px]">
            Skipped {skippedFor} sessions running. Still training this?
          </p>
          <div className="flex gap-2 mt-2.5">
            <Btn variant="secondary" onClick={onKeep} className="flex-1 !py-2 !text-[11px]">Keep</Btn>
            <Btn variant="secondary" onClick={onDrop} className="flex-1 !py-2 !text-[11px]">Drop</Btn>
            <Btn variant="secondary" onClick={onSwap} className="flex-1 !py-2 !text-[11px]">Swap</Btn>
          </div>
        </div>
      )}

      {/* ── Sets ── */}
      {open && (
        <div className="border-t border-[var(--color-divider)]">
          <div
            className="grid items-center gap-2 px-3.5 py-2 font-mono text-[9px] text-text-faint uppercase tracking-[0.08em]"
            style={columns(isTime)}
          >
            <span>Set</span>
            {!isTime && <span>Weight</span>}
            <span>{isTime ? 'Hold' : 'Reps'}</span>
            <span className="text-right">vs last</span><span />
          </div>

          {sets.map((s, i) => (
            <SetRow
              key={i}
              n={i + 1}
              set={s}
              unit={unit}
              step={stepsFor(exercise)}
              last={last}
              active={i === next}
              onChange={ns => onSets(sets.map((x, j) => (j === i ? ns : x)))}
            />
          ))}

          <div className="px-3.5 py-2.5 border-t border-[var(--color-divider)] flex items-center gap-4">
            <button onClick={addSet} className={`${footerButton} text-text-dim`}>
              <Plus size={12} strokeWidth={1.8} /> Add set
            </button>
            {sets.length > 1 && !sets.at(-1)!.done && (
              <button onClick={() => onSets(sets.slice(0, -1))} className={`${footerButton} text-text-faint`}>
                <Minus size={12} strokeWidth={1.8} /> Remove set
              </button>
            )}
            <button onClick={onSkip} className={`${footerButton} text-text-faint ml-auto`}>Skip</button>
          </div>

          <div className="px-3.5 py-2.5 border-t border-[var(--color-divider)] flex items-center gap-2">
            <StickyNote size={13} strokeWidth={1.7} className="text-text-faint shrink-0" />
            <input
              value={note}
              onChange={e => onNote(e.target.value)}
              placeholder="Note for this exercise…"
              aria-label={`Note for ${exercise.name}`}
              className="flex-1 min-w-0 bg-transparent border-none outline-none font-sans text-[16px] text-text placeholder:text-text-faint"
            />
          </div>
        </div>
      )}
    </div>
  )
}
