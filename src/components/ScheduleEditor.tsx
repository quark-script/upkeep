import { useNumberField } from '../hooks/useNumberField'
import { todayKey } from '../lib/date'
import type { Schedule } from '../lib/types'
import { Field, fieldClass } from './ui'

type Interval = Extract<Schedule, { kind: 'interval' }>

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const KINDS: { kind: Schedule['kind']; label: string }[] = [
  { kind: 'daily',    label: 'Daily' },
  { kind: 'weekly',   label: 'Weekly' },
  { kind: 'interval', label: 'Every N days' },
  { kind: 'asNeeded', label: 'As needed' },
]

const chip = (on: boolean) =>
  [
    'py-2 rounded-card border font-sans text-[11px] font-semibold uppercase tracking-[0.04em] cursor-pointer transition-colors',
    on
      ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
      : 'bg-panel-inset border-[var(--color-panel-border)] text-text-dim',
  ].join(' ')

function IntervalFields({ value, onChange }: { value: Interval; onChange: (s: Schedule) => void }) {
  const days = useNumberField(value.everyDays, n =>
    onChange({ ...value, everyDays: Math.min(365, Math.max(1, Math.round(n))) }))

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Field label="Days apart">
        <input {...days} inputMode="numeric" className={fieldClass} />
      </Field>
      <Field label="Counting from">
        <input
          type="date"
          value={value.anchor}
          onChange={e => { if (e.target.value) onChange({ ...value, anchor: e.target.value }) }}
          className={fieldClass}
        />
      </Field>
    </div>
  )
}

export function ScheduleEditor({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const setKind = (kind: Schedule['kind']) => {
    if (kind === value.kind) return
    switch (kind) {
      case 'daily':    return onChange({ kind })
      case 'weekly':   return onChange({ kind, days: [new Date().getDay()] })
      case 'interval': return onChange({ kind, everyDays: 2, anchor: todayKey() })
      case 'asNeeded': return onChange({ kind })
    }
  }

  // The last day can't be switched off: it would never be due again.
  const toggleDay = (days: number[], day: number) => {
    const next = days.includes(day) ? days.filter(d => d !== day) : [...days, day]
    if (next.length > 0) onChange({ kind: 'weekly', days: next })
  }

  return (
    <div className="flex flex-col gap-2.5">
      <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em]">How often</p>

      <div className="grid grid-cols-2 gap-1.5">
        {KINDS.map(k => (
          <button
            key={k.kind}
            onClick={() => setKind(k.kind)}
            aria-pressed={value.kind === k.kind}
            className={chip(value.kind === k.kind)}
          >
            {k.label}
          </button>
        ))}
      </div>

      {value.kind === 'weekly' && (
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((name, day) => (
            <button
              key={name}
              onClick={() => toggleDay(value.days, day)}
              aria-label={name}
              aria-pressed={value.days.includes(day)}
              className={chip(value.days.includes(day))}
            >
              {name[0]}
            </button>
          ))}
        </div>
      )}

      {value.kind === 'interval' && <IntervalFields value={value} onChange={onChange} />}
    </div>
  )
}
