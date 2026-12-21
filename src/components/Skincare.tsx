import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'
import { newId } from '../lib/id'
import { inOrder, isDue, placeStep, whenLabel, type Ticks } from '../lib/routines'
import { count } from '../lib/text'
import { useToast } from '../lib/toast'
import type { SkinKind, SkinRoutine, SkinStep } from '../lib/types'
import { AddRow, Btn, Card, CardHeader, Field, fieldClass, Pill, Tabs } from './ui'
import { RoutineRow } from './RoutineRow'
import { ScheduleEditor } from './ScheduleEditor'
import { Sheet, SheetBody, SheetFooter } from './Sheet'

const KINDS: SkinKind[] = ['cleanser', 'active', 'moisturiser', 'sunscreen', 'other']

const ROUTINES: { key: SkinRoutine; label: string; Icon: typeof Sun }[] = [
  { key: 'am', label: 'Morning', Icon: Sun },
  { key: 'pm', label: 'Night',   Icon: Moon },
]

// ─── Editor ───────────────────────────────────────────────────────────────────

function StepSheet({ step, steps, onSave, onDelete, onClose }: {
  step: SkinStep
  /** All that are saved, to tell where this one goes. */
  steps: SkinStep[]
  onSave: (step: SkinStep, after: string | undefined) => void
  onDelete: (step: SkinStep) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(step)
  const set = (patch: Partial<SkinStep>) => setDraft(d => ({ ...d, ...patch }))

  const saved  = steps.some(s => s.id === step.id)
  const others = (routine: SkinRoutine) => inOrder(steps.filter(s => s.routine === routine && s.id !== step.id))
  const [after, setAfter] = useState(() =>
    others(step.routine).filter(s => !saved || s.order < step.order).at(-1)?.id)

  return (
    <Sheet title={saved ? 'Edit step' : 'Add step'} onClose={onClose}>
      <SheetBody>
        <Field label="Product">
          <input
            data-autofocus={!saved || undefined}
            value={draft.label}
            onChange={e => set({ label: e.target.value })}
            placeholder="e.g. Evening serum"
            className={fieldClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Brand">
            <input
              value={draft.brand ?? ''}
              onChange={e => set({ brand: e.target.value })}
              placeholder="Optional"
              className={fieldClass}
            />
          </Field>
          <Field label="Type">
            <select
              value={draft.kind ?? 'other'}
              onChange={e => set({ kind: e.target.value as SkinKind })}
              className={`${fieldClass} capitalize`}
            >
              {KINDS.map(k => <option key={k} value={k}>{k}</option>)}
            </select>
          </Field>
        </div>

        <Tabs
          options={ROUTINES}
          value={draft.routine}
          onChange={routine => { set({ routine }); setAfter(others(routine).at(-1)?.id) }}
        />

        {others(draft.routine).length > 0 && (
          <Field label="Order">
            <select value={after ?? ''} onChange={e => setAfter(e.target.value || undefined)} className={fieldClass}>
              <option value="">First</option>
              {others(draft.routine).map(s => <option key={s.id} value={s.id}>After {s.label}</option>)}
            </select>
          </Field>
        )}

        <ScheduleEditor value={draft.schedule} onChange={schedule => set({ schedule })} />

        <Field label="Note">
          <input
            value={draft.note ?? ''}
            onChange={e => set({ note: e.target.value })}
            placeholder="e.g. wait a minute first"
            className={fieldClass}
          />
        </Field>
      </SheetBody>

      <SheetFooter>
        {saved && <Btn variant="secondary" onClick={() => onDelete(step)}>Delete</Btn>}
        <Btn
          className="flex-1"
          disabled={!draft.label.trim()}
          onClick={() => onSave({ ...draft, label: draft.label.trim() }, after)}
        >
          Save
        </Btn>
      </SheetFooter>
    </Sheet>
  )
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export function SkincareCard({ date, isToday }: { date: string; isToday: boolean }) {
  const toast = useToast()
  // An empty list is fine: not everyone has a routine.
  const [steps, setSteps] = useLocalStorage<SkinStep[]>(KEYS.SKINCARE, [])
  const [done, setDone] = useLocalStorage<Ticks>(KEYS.skinDay(date), {})
  const [open, setOpen] = useState<SkinStep | null>(null)

  const due  = steps.filter(s => isDue(s, date))
  const left = due.filter(s => !done[s.id]).length

  const save = (step: SkinStep, after: string | undefined) => {
    if (setSteps(prev => placeStep(prev, step, after))) setOpen(null)
  }

  const remove = (step: SkinStep) => {
    setSteps(prev => prev.filter(s => s.id !== step.id))
    setOpen(null)
    toast({ message: `${step.label} deleted`, actionLabel: 'Undo', onAction: () => setSteps(prev => [...prev, step]) })
  }

  return (
    <>
      <Card noPad className="divide-y divide-[var(--color-divider)]">
        <CardHeader
          icon={Sun}
          label={isToday ? 'Skincare today' : 'Skincare'}
          title={due.length === 0 ? 'Nothing due.' : left === 0 ? 'Routine done.' : `${count(left, 'step')} left.`}
        >
          {due.length > 0 && (
            <Pill color={left === 0 ? 'success' : 'dim'}>{due.length - left}/{due.length}</Pill>
          )}
        </CardHeader>

        {ROUTINES.map(({ key: routine, label, Icon }) => {
          const mine    = inOrder(steps.filter(s => s.active && s.routine === routine))
          const dueNow  = mine.filter(s => isDue(s, date))
          const allDone = dueNow.every(s => done[s.id])
          return (
            <div key={routine} className="divide-y divide-[var(--color-divider)]">
              <div className="px-[18px] py-2.5 bg-panel-inset/40 flex items-center gap-2">
                <Icon size={13} strokeWidth={1.8} className="text-text-dim shrink-0" />
                <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.1em] flex-1">{label}</p>
                {dueNow.length > 0 && (
                  <button
                    onClick={() => setDone(prev => ({ ...prev, ...Object.fromEntries(dueNow.map(s => [s.id, !allDone])) }))}
                    className="relative after:absolute after:-inset-3 font-mono text-[10px] uppercase tracking-[0.08em] bg-transparent border-none cursor-pointer text-text-faint hover:text-accent transition-colors"
                  >
                    {allDone ? 'Undo all' : 'Mark all'}
                  </button>
                )}
              </div>

              {mine.map((s, i) => (
                <RoutineRow
                  key={s.id}
                  place={i + 1}
                  name={s.label}
                  detail={[s.brand, whenLabel(s, date), s.note].filter(Boolean).join(' · ')}
                  due={dueNow.includes(s)}
                  ticked={!!done[s.id]}
                  onTick={() => setDone(prev => ({ ...prev, [s.id]: !prev[s.id] }))}
                  onEdit={() => setOpen(s)}
                />
              ))}

              <AddRow
                onClick={() => setOpen({
                  id: newId(), label: '', kind: 'other', routine, order: 0, schedule: { kind: 'daily' }, startedOn: date, active: true,
                })}
              >
                Add {label.toLowerCase()} step
              </AddRow>
            </div>
          )
        })}
      </Card>

      {open && (
        <StepSheet step={open} steps={steps} onSave={save} onDelete={remove} onClose={() => setOpen(null)} />
      )}
    </>
  )
}
