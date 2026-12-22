import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { X, Pencil } from 'lucide-react'
import { useToast } from '../lib/toast'
import { useFoodDay } from '../hooks/useFoodDay'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useTargets } from '../hooks/useTargets'
import { KEYS } from '../lib/storage'
import {
  groupBySlot, isFullDay, kcalStatus, MEAL_SLOTS, portionLabel, SLOT_LABELS, sumMacros,
} from '../lib/nutrition'
import type { FoodEntry, MealSlot } from '../lib/types'
import { AddRow, Card } from './ui'
import { FoodSheet } from './FoodSheet'

// ─── Calorie ring ────────────────────────────────────────────────────────────
// Colours come from Tailwind's stroke-*/fill-* utilities so the SVG stays tied
// to the palette in tailwind.config.ts rather than repeating hex values.

function CalorieRing({ value, total, size = 84, stroke = 5 }: {
  value: number; total: number; size?: number; stroke?: number
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.min(1, value / total)
  const color = { under: 'stroke-accent', hit: 'stroke-success', over: 'stroke-warn' }[kcalStatus(value, total)]
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-panel-inset" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        strokeWidth={stroke} className={color}
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.4s ease' }}
      />
      <text
        x="50%" y="45%" dominantBaseline="central" textAnchor="middle"
        fontSize={size * 0.26} className="font-mono font-medium fill-text"
      >
        {Math.round(value)}
      </text>
      <text
        x="50%" y="67%" dominantBaseline="central" textAnchor="middle"
        fontSize={size * 0.13} className="font-mono fill-text-dim"
      >
        /{total} KCAL
      </text>
    </svg>
  )
}

function MacroBar({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = target > 0 ? Math.min(1, value / target) : 0
  const hit = target > 0 && value >= target
  return (
    <div>
      <div className="flex justify-between items-baseline font-mono text-[11px] tracking-[0.06em] mb-1">
        <span className="text-text-dim uppercase">{label}</span>
        <span className={hit ? 'text-success' : 'text-text-dim'}>
          <span className="text-text">{Math.round(value)}</span>/{target} g
        </span>
      </div>
      <div className="h-[3px] rounded-pill bg-panel-inset overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ease-out ${hit ? 'bg-success' : 'bg-accent'}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>
    </div>
  )
}

export function FoodDay({ date, isToday, label }: { date: string; isToday: boolean; label: string }) {
  const { entries, put, remove } = useFoodDay(date)
  const [, setFullDays] = useLocalStorage<Record<string, boolean>>(KEYS.FULL_DAYS, {})
  // The sheet, when it's open: for one entry, or to add to a meal.
  const [open, setOpen] = useState<{ slot?: MealSlot; entry?: FoodEntry } | null>(null)
  const navigate = useNavigate()
  const toast = useToast()

  const t = useTargets()

  const total  = useMemo(() => sumMacros(entries), [entries])
  const bySlot = useMemo(() => groupBySlot(entries), [entries])
  const full = isFullDay(date)

  // Undo rather than a confirm: deleting one row is cheap to reverse and a
  // dialog on every tap would make correcting a day tedious.
  const removeEntry = (entry: FoodEntry) => {
    remove(entry.id)
    toast({ message: `${entry.name} removed`, actionLabel: 'Undo', onAction: () => put(entry) })
  }

  const kicker = isToday ? 'Food today' : `Food · ${label}`

  return (
    <>
      <Card noPad className="divide-y divide-[var(--color-divider)]">
        {t ? (
          <div className="px-[18px] py-4 flex items-center gap-4">
            <CalorieRing value={total.kcal} total={t.kcal} />
            <div className="flex-1 min-w-0">
              <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">{kicker}</p>
              <p className="font-serif text-[24px] text-text font-medium tracking-[-0.03em] mt-1">
                {{
                  under: `${t.kcal - total.kcal} kcal to go.`,
                  hit: 'Target hit.',
                  over: `${total.kcal - t.kcal} kcal over.`,
                }[kcalStatus(total.kcal, t.kcal)]}
              </p>
              <div className="flex flex-col gap-2 mt-2.5">
                <MacroBar label="Protein" value={total.protein} target={t.protein} />
                <MacroBar label="Carbs" value={total.carbs} target={t.carbs} />
                <MacroBar label="Fat" value={total.fat} target={t.fat} />
              </div>
            </div>
          </div>
        ) : (
          <div className="px-[18px] py-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">{kicker}</p>
              <p className="font-serif text-[22px] text-text font-medium tracking-[-0.03em] mt-1">
                Set your targets.
              </p>
              <p className="font-sans text-[12px] text-text-dim mt-1">
                Food logging still works without them.
              </p>
            </div>
            <button
              onClick={() => navigate('/settings/nutrition')}
              className="shrink-0 bg-accent text-accent-text rounded-pill px-3.5 py-2 font-sans text-[11px] uppercase tracking-[0.06em] font-medium cursor-pointer"
            >
              Set targets
            </button>
          </div>
        )}

        {entries.length === 0 && (
          <p className="px-[18px] py-7 text-center font-sans text-[13px] text-text-dim">
            Nothing logged {isToday ? 'yet today' : 'this day'}.
          </p>
        )}

        {/* A meal without anything in it isn't listed: a quiet day should look
            calm, not like four unfinished chores. */}
        {MEAL_SLOTS.filter(s => bySlot[s].length > 0).map(slot => (
          <div key={slot} className="divide-y divide-[var(--color-divider)]">
            <div className="px-[18px] py-2 bg-panel-inset/40 flex items-center justify-between font-mono text-[10px] text-text-faint uppercase tracking-[0.1em]">
              <p>{SLOT_LABELS[slot]}</p>
              <button
                onClick={() => setOpen({ slot })}
                aria-label={`Add to ${SLOT_LABELS[slot]}`}
                className="relative after:absolute after:-inset-3 bg-transparent border-none p-0 uppercase tracking-[0.1em] cursor-pointer hover:text-text-dim transition-colors"
              >
                + Add
              </button>
            </div>
            {bySlot[slot].map(e => (
              <div key={e.id} className="px-[18px] py-2.5 flex items-center gap-3">
                <button
                  onClick={() => setOpen({ entry: e })}
                  aria-label={`Edit ${e.name}`}
                  className="flex-1 min-w-0 text-left bg-transparent border-none p-0 cursor-pointer group"
                >
                  <span className="font-sans text-[14px] text-text block truncate">{e.name}</span>
                  <span className="font-mono text-[10.5px] text-text-dim mt-0.5 flex items-center gap-1">
                    {portionLabel(e)}
                    <Pencil size={9} strokeWidth={1.8} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </button>
                <span className="font-mono text-[11px] text-text-dim tracking-[0.02em] shrink-0 text-right">
                  <span className="text-text">{e.macros.kcal}</span> kcal
                  {(e.grams > 0 || e.macros.protein > 0) && <span className="block text-[11px]">{e.macros.protein} g P</span>}
                </span>
                <button
                  onClick={() => removeEntry(e)}
                  aria-label={`Remove ${e.name}`}
                  className="relative after:absolute after:-inset-2 w-6 h-6 flex items-center justify-center bg-transparent border-none cursor-pointer text-text-faint hover:text-danger transition-colors shrink-0"
                >
                  <X size={12} strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
        ))}

        <AddRow onClick={() => setOpen({})}>Add food</AddRow>

        {/* Today isn't over, so it never counts yet. */}
        {!isToday && entries.length > 0 && (
          <div className="px-[18px] py-3 flex items-center justify-between gap-4">
            <p className="font-sans text-[12px] text-text-dim leading-[16px]">
              {full ? 'Counts towards your averages.' : 'Not a full day of food, so your averages leave it out.'}
            </p>
            <button
              onClick={() => setFullDays(days => ({ ...days, [date]: !full }))}
              className="relative after:absolute after:-inset-3 shrink-0 bg-transparent border-none p-0 font-mono text-[11px] text-accent uppercase tracking-[0.06em] cursor-pointer"
            >
              {full ? 'Leave out' : 'Count it'}
            </button>
          </div>
        )}
      </Card>

      {open && <FoodSheet date={date} {...open} onClose={() => setOpen(null)} />}
    </>
  )
}
