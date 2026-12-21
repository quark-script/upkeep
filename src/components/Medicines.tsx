import { useMemo, useState } from 'react'
import { Pill as PillIcon } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS, readJSON } from '../lib/storage'
import { lastDays } from '../lib/date'
import { useLogDate } from '../lib/dateContext'
import { newId } from '../lib/id'
import { adherence, bySlot, isDue, SLOTS, whenLabel, type Ticks } from '../lib/routines'
import { useToast } from '../lib/toast'
import type { DaySlot, Medicine, MedForm } from '../lib/types'
import { AddRow, Btn, Card, CardHeader, Field, fieldClass, Pill } from './ui'
import { RoutineRow } from './RoutineRow'
import { ScheduleEditor } from './ScheduleEditor'
import { Sheet, SheetBody, SheetFooter } from './Sheet'

const FORMS: MedForm[] = ['tablet', 'capsule', 'sachet', 'drops', 'injection', 'other']

// ─── Editor ───────────────────────────────────────────────────────────────────

function MedicineSheet({ med, saved, onSave, onDelete, onClose }: {
  med: Medicine
  /** Already on the list, rather than being added. */
  saved: boolean
  onSave: (med: Medicine) => void
  onDelete: (med: Medicine) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(med)
  const set = (patch: Partial<Medicine>) => setDraft(d => ({ ...d, ...patch }))

  return (
    <Sheet title={saved ? 'Edit medicine' : 'Add medicine'} onClose={onClose}>
      <SheetBody>
        <Field label="Name">
          <input
            data-autofocus={!saved || undefined}
            value={draft.name}
            onChange={e => set({ name: e.target.value })}
            placeholder="Medicine"
            className={fieldClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Dose">
            <input
              value={draft.dose ?? ''}
              onChange={e => set({ dose: e.target.value })}
              placeholder="e.g. 500 mg"
              className={fieldClass}
            />
          </Field>
          <Field label="Form">
            <select
              value={draft.form ?? 'tablet'}
              onChange={e => set({ form: e.target.value as MedForm })}
              className={`${fieldClass} capitalize`}
            >
              {FORMS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </Field>
        </div>

        <ScheduleEditor value={draft.schedule} onChange={schedule => set({ schedule })} />

        {draft.schedule.kind !== 'asNeeded' && (
          <Field label="Time of day">
            <select
              value={draft.slot}
              onChange={e => set({ slot: e.target.value as DaySlot })}
              className={fieldClass}
            >
              {SLOTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
        )}

        <Field label="Note">
          <input
            value={draft.note ?? ''}
            onChange={e => set({ note: e.target.value })}
            placeholder="e.g. with food"
            className={fieldClass}
          />
        </Field>
      </SheetBody>

      <SheetFooter>
        {saved && <Btn variant="secondary" onClick={() => onDelete(med)}>Delete</Btn>}
        <Btn
          className="flex-1"
          disabled={!draft.name.trim()}
          onClick={() => onSave({ ...draft, name: draft.name.trim() })}
        >
          Save
        </Btn>
      </SheetFooter>
    </Sheet>
  )
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export function MedicinesCard({ date, isToday }: { date: string; isToday: boolean }) {
  const toast = useToast()
  const { today } = useLogDate()
  // An empty list is fine: not everyone takes medicines.
  const [meds, setMeds] = useLocalStorage<Medicine[]>(KEYS.MEDICINES, [])
  const [taken, setTaken] = useLocalStorage<Ticks>(KEYS.medsDay(date), {})
  const [open, setOpen] = useState<Medicine | null>(null)

  const active = bySlot(meds.filter(m => m.active))
  const due    = active.filter(m => isDue(m, date))
  const notDue = active.filter(m => !isDue(m, date))
  const left   = due.filter(m => !taken[m.id]).length

  const percent = useMemo(() => {
    const ticks = (key: string) => (key === date ? taken : readJSON<Ticks>(KEYS.medsDay(key), {}))
    const month = adherence(meds, ticks, lastDays(date, 30), today)
    return month.due > 0 ? Math.round((month.done / month.due) * 100) : null
  }, [meds, taken, date, today])

  const save = (med: Medicine) => {
    const ok = setMeds(prev =>
      prev.some(m => m.id === med.id) ? prev.map(m => (m.id === med.id ? med : m)) : [...prev, med])
    if (ok) setOpen(null)
  }

  const remove = (med: Medicine) => {
    const at = meds.findIndex(m => m.id === med.id)
    setMeds(prev => prev.filter(m => m.id !== med.id))
    setOpen(null)
    toast({
      message: `${med.name} deleted`,
      actionLabel: 'Undo',
      onAction: () => setMeds(prev => [...prev.slice(0, at), med, ...prev.slice(at)]),
    })
  }

  const row = (m: Medicine) => (
    <RoutineRow
      key={m.id}
      name={m.name}
      dose={m.dose}
      detail={[
        m.schedule.kind !== 'asNeeded' && SLOTS.find(s => s.key === m.slot)?.label,
        whenLabel(m, date),
        m.note,
      ].filter(Boolean).join(' · ')}
      due={due.includes(m)}
      ticked={!!taken[m.id]}
      onTick={() => setTaken(prev => ({ ...prev, [m.id]: !prev[m.id] }))}
      onEdit={() => setOpen(m)}
    />
  )

  return (
    <>
      <Card noPad className="divide-y divide-[var(--color-divider)]">
        <CardHeader
          icon={PillIcon}
          label={isToday ? 'Medicines today' : 'Medicines'}
          title={due.length === 0 ? 'Nothing due.' : left === 0 ? 'All taken.' : `${left} to take.`}
        >
          {percent !== null && (
            <Pill color={percent >= 90 ? 'success' : percent >= 70 ? 'warn' : 'danger'}>{percent}% · 30D</Pill>
          )}
        </CardHeader>

        {due.map(row)}

        {notDue.length > 0 && (
          <p className="px-[18px] py-2 bg-panel-inset/40 font-mono text-[10px] text-text-faint uppercase tracking-[0.1em]">
            Not due {isToday ? 'today' : 'this day'}
          </p>
        )}
        {notDue.map(row)}

        {active.length === 0 && (
          <p className="font-sans text-[13px] text-text-dim text-center px-6 py-8 leading-[19px]">
            No medicines yet. Add what you take and how often, and Upkeep tracks the rest.
          </p>
        )}

        <AddRow
          onClick={() => setOpen({
            id: newId(), name: '', form: 'tablet', schedule: { kind: 'daily' }, slot: 'morning', startedOn: date, active: true,
          })}
        >
          Add medicine
        </AddRow>
      </Card>

      {open && (
        <MedicineSheet
          med={open}
          saved={meds.some(m => m.id === open.id)}
          onSave={save}
          onDelete={remove}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
