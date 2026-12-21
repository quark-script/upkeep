import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowRight, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS, removeKey } from '../lib/storage'
import { DAY_MUSCLES } from '../lib/data'
import { useLogDate } from '../lib/dateContext'
import { parseKey } from '../lib/date'
import { doneSets, readDraft } from '../lib/draft'
import { workoutTypeFor } from '../lib/schedule'
import { finished, prEvents, sessionVolume } from '../lib/stats'
import {
  planFor, planIdsFor, setPlan, countSkips, resetSkipStreak, dropFromPlan, swapInPlan,
} from '../lib/library'
import { applyBump, parseRepRange, prefillFor } from '../lib/progression'
import {
  changeType, editSession, newWorkout, nextLift, resumeDraft, sessionsBefore, startWorkout, toSession,
} from '../lib/workout'
import { useToast } from '../lib/toast'
import type { Exercise, LiveSet, Session, StoredDraft, WorkoutDraft, WorkoutType } from '../lib/types'
import { Card, Btn, fieldClass } from '../components/ui'
import { Confirm } from '../components/Sheet'
import { DateStrip } from '../components/DateStrip'
import { ExerciseCard } from '../components/ExerciseCard'
import { ExerciseHistorySheet } from '../components/ExerciseHistory'
import { ExercisePicker } from '../components/ExercisePicker'
import { WorkoutSummary } from '../components/WorkoutSummary'

const TYPES: WorkoutType[] = ['PUSH', 'PULL', 'LEGS']

const quietButton =
  'w-full py-2.5 bg-transparent border-none font-sans text-[12px] text-text-dim uppercase tracking-[0.06em] cursor-pointer flex items-center justify-center gap-1.5'

export default function Workout() {
  const navigate = useNavigate()
  const { activeDate } = useLogDate()
  // Held up here because finishing a workout after midnight moves the app on to
  // the new day, and its summary must survive that.
  const [summary, setSummary] = useState<Session | null>(null)

  if (summary) return <WorkoutSummary session={summary} onDone={() => navigate('/today')} />
  return <WorkoutForDate key={activeDate} date={activeDate} onFinish={setSummary} />
}

// ─── One day ─────────────────────────────────────────────────────────────────

/** Decides what a day opens to: a workout under way, a saved one, or a new one. */
function WorkoutForDate({ date, onFinish }: { date: string; onFinish: (s: Session) => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { today } = useLogDate()
  const [sessions, setSessions] = useLocalStorage<Session[]>(KEYS.SESSIONS, [])
  const [draft, setDraft] = useLocalStorage<StoredDraft | null>(KEYS.workoutDraft(date), null)
  const [type, setType] = useState(() => workoutTypeFor(date))

  // A day can hold more than one workout. The latest opens unless another is picked.
  const [picked, setPicked] = useState<string | null>(null)
  const saved = finished(sessions).filter(s => s.date === date)
  const session = picked === 'new' ? undefined : saved.find(s => s.id === picked) ?? saved.at(-1)

  // Nothing is stored until something changes, so looking at a day leaves no trace.
  const w = useMemo(() => {
    if (draft) return resumeDraft(draft, today)
    if (session) return editSession(session)
    return date === today ? null : newWorkout(date, workoutTypeFor(date), 'manual', sessions)
  }, [draft, session, date, today, sessions])

  if (!w) {
    return (
      <div className="pt-6 pb-8 flex flex-col gap-4">
        <DateStrip />
        <div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em]">Ready</p>
          <h1 className="font-serif text-[30px] leading-[34px] text-text font-medium tracking-[-0.04em] mt-1 capitalize">
            {type.toLowerCase()} day
          </h1>
        </div>
        <TypePicker value={type} onChange={setType} />
        <Card>
          <p className="font-sans text-[14px] text-text-dim leading-[22px]">{DAY_MUSCLES[type]}</p>
          <p className="font-mono text-[11px] text-text-faint mt-2 tracking-[0.04em]">
            {planFor(type).length} exercises · tap Begin when you're ready
          </p>
        </Card>
        <Btn fullWidth onClick={() => startWorkout(date, type, sessions)}>
          Begin workout <ArrowRight size={16} strokeWidth={1.6} />
        </Btn>
        <button onClick={() => navigate('/today')} className={quietButton}>Back</button>
      </div>
    )
  }

  const change = (fn: (w: WorkoutDraft) => WorkoutDraft) =>
    setDraft(stored => ({ ...fn(stored ? resumeDraft(stored, today) : w), updatedAt: Date.now() }))

  const discard = () => removeKey(KEYS.workoutDraft(date))

  const save = () => {
    const done = toSession(w, sessions)
    const kept = setSessions(prev => prev.some(s => s.id === done.id)
      ? prev.map(s => (s.id === done.id ? done : s))
      : [...prev, done])
    if (!kept) return
    discard()
    if (w.editingId) {
      toast({ message: 'Changes saved' })
    } else {
      countSkips(done)
      onFinish(done)
    }
  }

  const remove = () => {
    const gone = sessions.find(s => s.id === w.editingId)
    setSessions(prev => prev.filter(s => s.id !== w.editingId))
    discard()
    navigate('/today')
    if (gone) toast({
      message: 'Workout deleted',
      actionLabel: 'Undo',
      onAction: () => setSessions(prev => prev.some(s => s.id === gone.id) ? prev : [...prev, gone]),
    })
  }

  return (
    <div className="pt-6 pb-8 flex flex-col gap-3.5">
      <DateStrip />
      {saved.length > 1 && !draft && (
        <div className="flex gap-1.5">
          {saved.map(s => (
            <Choice key={s.id} on={s === session} onClick={() => setPicked(s.id)}>
              {s.type} · {format(s.startedAt, 'h:mm a')}
            </Choice>
          ))}
        </div>
      )}
      <WorkoutEditor
        key={w.id}
        w={w}
        changed={!!draft}
        sessions={sessions}
        change={change}
        onSave={save}
        onDiscard={() => { discard(); if (!w.editingId) navigate('/today') }}
        onDelete={remove}
        onAnother={() => setPicked('new')}
      />
    </div>
  )
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={[
        'flex-1 py-2 rounded-card border font-sans text-[11px] font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors',
        on
          ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
          : 'bg-panel-inset border-[var(--color-panel-border)] text-text-dim',
      ].join(' ')}
    >
      {children}
    </button>
  )
}

function TypePicker({ value, onChange }: { value: WorkoutType; onChange: (t: WorkoutType) => void }) {
  return (
    <div className="flex gap-1.5">
      {TYPES.map(t => <Choice key={t} on={t === value} onClick={() => onChange(t)}>{t}</Choice>)}
    </div>
  )
}

/** Time since the start. On its own, so the rest of the screen isn't redrawn every second. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return <>{(parts[0] ? parts : parts.slice(1)).map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':')}</>
}

// ─── One workout ─────────────────────────────────────────────────────────────

function WorkoutEditor({ w, changed, sessions, change, onSave, onDiscard, onDelete, onAnother }: {
  w: WorkoutDraft
  /** There is something to save or throw away. */
  changed: boolean
  sessions: Session[]
  change: (fn: (w: WorkoutDraft) => WorkoutDraft) => void
  onSave: () => void
  onDiscard: () => void
  onDelete: () => void
  onAnother: () => void
}) {
  const toast = useToast()
  const [streaks] = useLocalStorage<Record<string, number>>(KEYS.SKIP_STREAKS, {})
  const [open, setOpen] = useState(() => nextLift(w, null))
  // The picker, adding a lift or choosing one to take another's place.
  const [picking, setPicking] = useState<{ insteadOf?: Exercise } | null>(null)
  const [historyFor, setHistoryFor] = useState<Exercise | null>(null)
  // Increases waved off. Not stored: the offer returns next time if it's still earned.
  const [waved, setWaved] = useState<string[]>([])
  const [showNote, setShowNote] = useState(w.note !== '')
  const [asking, setAsking] = useState<'discard' | 'delete' | null>(null)

  const editing = w.editingId !== null
  const live = w.mode === 'live'

  const before = useMemo(() => sessionsBefore(w, sessions), [w.id, w.date, sessions])
  const best = useMemo(() => {
    const best = new Map<string, number>()
    prEvents(before, best)
    return best
  }, [before])
  const result = useMemo(() => toSession(w, sessions), [w, sessions])
  const records = new Set(prEvents([result], new Map(best)).map(e => e.log.exerciseId))

  const done = doneSets(w)
  const total = w.exercises.reduce((n, ex) => n + (w.log[ex.id]?.length ?? 0), 0)
  const volume = `${Math.round(sessionVolume(result)).toLocaleString()} kg`

  const setSets = (id: string, sets: LiveSet[]) => {
    const next = nextLift(w, id)
    const justFinished = sets.every(s => s.done) && !w.log[id]?.every(s => s.done)
    change(w => ({ ...w, log: { ...w.log, [id]: sets } }))
    if (justFinished && next) setTimeout(() => setOpen(cur => (cur === id ? next : cur)), 200)
  }

  const pick = (ex: Exercise, wasExisting: boolean) => {
    const old = picking?.insteadOf
    setPicking(null)
    setOpen(ex.id)
    if (w.exercises.some(e => e.id === ex.id)) return
    if (old) {
      // Swapping a planned lift changes the plan for good, not just today.
      if (planIdsFor(w.type).includes(old.id)) swapInPlan(w.type, old.id, ex.id)
      else resetSkipStreak(old.id)
      toast({ message: `Swapped in ${ex.name}` })
    } else if (!wasExisting) {
      toast({ message: `${ex.name} saved to your library` })
    }
    change(w => ({
      ...w,
      exercises: old ? w.exercises.map(e => (e.id === old.id ? ex : e)) : [...w.exercises, ex],
      log: { ...w.log, [ex.id]: prefillFor(ex, before).sets },
    }))
  }

  const drop = (ex: Exercise) => {
    const plan = planIdsFor(w.type)
    const planned = plan.includes(ex.id)
    const at = w.exercises.indexOf(ex)
    if (planned) dropFromPlan(w.type, ex.id)
    else resetSkipStreak(ex.id)
    change(w => ({ ...w, exercises: w.exercises.filter(e => e.id !== ex.id) }))
    toast({
      message: `${ex.name} removed${planned ? ` from ${w.type.toLowerCase()} days` : ''}`,
      actionLabel: 'Undo',
      onAction: () => {
        if (planned) setPlan(w.type, plan)
        // The workout may have been finished or thrown away since.
        if (readDraft(w.date)) change(w => ({
          ...w, exercises: [...w.exercises.slice(0, at), ex, ...w.exercises.slice(at)],
        }))
      },
    })
  }

  return (
    <>
      {asking === 'discard' && (
        <Confirm
          title={editing ? 'Discard changes?' : 'Discard session?'}
          action="Discard"
          cancel="Keep going"
          onConfirm={() => { setAsking(null); onDiscard() }}
          onClose={() => setAsking(null)}
        >
          {editing
            ? 'Your edits to this entry will be lost. The saved version stays as it was.'
            : "Nothing will be saved. This session won't appear in your history."}
        </Confirm>
      )}
      {asking === 'delete' && (
        <Confirm title="Delete this workout?" action="Delete" onConfirm={onDelete} onClose={() => setAsking(null)}>
          It will be removed from your history, records and charts.
        </Confirm>
      )}
      {historyFor && (
        <ExerciseHistorySheet
          name={historyFor.name}
          exerciseId={historyFor.id}
          unit={historyFor.unit ?? 'kg'}
          sessions={sessions}
          onClose={() => setHistoryFor(null)}
        />
      )}
      {picking && (
        <ExercisePicker
          type={w.type}
          title={picking.insteadOf ? `Swap ${picking.insteadOf.name}` : 'Add exercise'}
          present={new Set(w.exercises.map(e => e.id))}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      )}

      {/* ── Header ── */}
      <div className="flex justify-between items-end">
        <div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em]">
            {live ? 'In session' : `${!editing ? 'Manual entry' : changed ? 'Editing' : 'Saved'} · ${format(parseKey(w.date), 'EEE MMM d')}`}
          </p>
          <h1 className="font-serif text-[30px] leading-[34px] text-text font-medium tracking-[-0.04em] mt-1 capitalize">
            {w.type.toLowerCase()} day
          </h1>
          {changed && (
            <button
              onClick={() => setAsking('discard')}
              className="mt-1 bg-transparent border-none font-mono text-[10px] text-text-faint uppercase tracking-[0.08em] cursor-pointer hover:text-danger transition-colors p-0"
            >
              {editing ? 'Discard changes' : 'Discard session'}
            </button>
          )}
        </div>
        {live && w.startedAt !== null && (
          <div className="text-right">
            <p className="font-mono text-[10px] text-text-dim uppercase tracking-[0.1em]">Elapsed</p>
            <p className="font-mono text-[24px] text-text font-medium tracking-[-0.02em]">
              <Elapsed since={w.startedAt} />
            </p>
          </div>
        )}
      </div>

      {!live && <TypePicker value={w.type} onChange={t => change(w => changeType(w, t, sessions))} />}

      {/* ── Progress bar ── */}
      <div>
        <div className="flex justify-between items-center mb-1.5 font-mono text-[10px] text-text-dim uppercase tracking-[0.08em]">
          <span>Sets · {done}/{total}</span>
          <span>Volume · <span className="text-text">{volume}</span></span>
        </div>
        <div className="h-[3px] rounded-pill bg-panel-inset overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-300 ease-out"
            style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* ── Lifts ── */}
      <div className="flex flex-col gap-2.5">
        {w.exercises.map((ex, i) => {
          const { last, bump } = prefillFor(ex, before)
          const sets = w.log[ex.id] ?? []
          return (
            <ExerciseCard
              key={ex.id}
              exercise={ex}
              number={i + 1}
              open={open === ex.id}
              onToggle={() => setOpen(open === ex.id ? null : ex.id)}
              sets={sets}
              onSets={next => setSets(ex.id, next)}
              last={last}
              isRecord={records.has(ex.id)}
              note={w.notes[ex.id] ?? ''}
              onNote={v => change(w => ({ ...w, notes: { ...w.notes, [ex.id]: v } }))}
              onHistory={() => setHistoryFor(ex)}
              onSkip={() => setOpen(nextLift(w, ex.id))}
              bump={editing || waved.includes(ex.id) ? null : bump}
              onBump={() => setSets(ex.id, applyBump(sets, bump!, parseRepRange(ex.defaultReps)?.min ?? 8))}
              onWaveOff={() => setWaved(ids => [...ids, ex.id])}
              skippedFor={editing ? 0 : streaks[ex.id] ?? 0}
              onKeep={() => resetSkipStreak(ex.id)}
              onDrop={() => drop(ex)}
              onSwap={() => setPicking({ insteadOf: ex })}
            />
          )
        })}
      </div>

      <button
        onClick={() => setPicking({})}
        className="w-full py-3.5 rounded-card-lg bg-transparent border border-dashed border-[var(--color-panel-border)] text-text-dim font-sans text-xs uppercase tracking-[0.08em] font-medium flex items-center justify-center gap-2 cursor-pointer"
      >
        <Plus size={14} strokeWidth={1.8} /> Add exercise
      </button>

      {/* ── Workout note ── */}
      {showNote ? (
        <label className="bg-panel border border-[var(--color-panel-border)] rounded-card-lg p-4 flex flex-col gap-2">
          <span className="font-mono text-[10px] text-text-dim uppercase tracking-[0.08em] flex items-center gap-1.5">
            <StickyNote size={12} strokeWidth={1.7} /> Workout note
          </span>
          <textarea
            value={w.note}
            onChange={e => { const note = e.target.value; change(w => ({ ...w, note })) }}
            rows={2}
            placeholder="e.g. Felt strong today. Trainer: please check my squat depth."
            className={`${fieldClass} resize-none`}
          />
        </label>
      ) : (
        <button onClick={() => setShowNote(true)} className={quietButton}>
          <StickyNote size={13} strokeWidth={1.7} /> Add workout note
        </button>
      )}

      {/* ── Finish / Save ── */}
      {done === 0 && (
        <p className="-mb-2 text-center font-sans text-[12px] text-text-dim">
          Log at least one set to save this workout.
        </p>
      )}
      {(changed || !editing) && (
        <Btn fullWidth onClick={onSave} disabled={done === 0}>
          {live ? 'Finish workout' : editing ? 'Save changes' : 'Save entry'} · {volume}
          <ArrowRight size={16} strokeWidth={1.6} />
        </Btn>
      )}
      {editing && !changed && (
        <Btn variant="secondary" fullWidth onClick={onAnother}>
          <Plus size={14} strokeWidth={1.8} /> Log another workout
        </Btn>
      )}
      {editing && (
        <button onClick={() => setAsking('delete')} className={`${quietButton} hover:text-danger transition-colors`}>
          <Trash2 size={13} strokeWidth={1.8} /> Delete workout
        </button>
      )}
    </>
  )
}
