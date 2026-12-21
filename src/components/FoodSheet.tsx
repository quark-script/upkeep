import { useMemo, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useNumberField } from '../hooks/useNumberField'
import {
  foodOf, macrosFor, MEAL_SLOTS, portionOf, recentFoods, saveFood, searchFoods, SLOT_LABELS, slotForNow,
} from '../lib/nutrition'
import { newId } from '../lib/id'
import type { Food, FoodEntry, Macros, MealSlot } from '../lib/types'
import { Btn, fieldClass, Pill, SearchField, Tabs } from './ui'
import { FoodForm } from './FoodForm'
import { Sheet, SheetBody, SheetFooter } from './Sheet'

/** The four numbers, in the order everyone reads them. */
function MacroRow({ macros }: { macros: Macros }) {
  const cells: [string, string][] = [
    ['kcal', String(macros.kcal)],
    ['P', `${macros.protein} g`],
    ['C', `${macros.carbs} g`],
    ['F', `${macros.fat} g`],
  ]
  return (
    <div className="grid grid-cols-4 gap-2">
      {cells.map(([label, value]) => (
        <div key={label} className="bg-panel-inset border border-[var(--color-panel-border)] rounded-card py-2 text-center">
          <p className="font-mono text-[15px] text-text font-medium tabular-nums">{value}</p>
          <p className="font-mono text-[10px] text-text-dim uppercase tracking-[0.08em] mt-0.5">{label}</p>
        </div>
      ))}
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`px-3 py-2 rounded-pill border font-mono text-[11px] uppercase tracking-[0.04em] font-medium cursor-pointer transition-colors ${
        on ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
           : 'bg-transparent border-[var(--color-panel-border)] text-text-dim'
      }`}
    >
      {children}
    </button>
  )
}

// ─── How much ────────────────────────────────────────────────────────────────

function PortionStep({ food, entry, slot: defaultSlot, onSave, onBack }: {
  food: Food
  /** The one being changed, if it isn't a new one. */
  entry: FoodEntry | null
  slot: MealSlot | undefined
  onSave: (entry: FoodEntry) => void
  onBack?: () => void
}) {
  const [{ servingId, qty }, setPortion] = useState<ReturnType<typeof portionOf>>(() =>
    entry ? portionOf(entry, food) : { servingId: food.defaultServingId, qty: 1 })
  const [slot, setSlot] = useState<MealSlot>(entry?.slot ?? defaultSlot ?? slotForNow())

  const serving = food.servings.find(s => s.id === servingId)
  const unit = food.liquid ? 'ml' : 'g'
  const step = serving ? 0.5 : 10
  const { grams, macros } = macrosFor(food, servingId, qty)

  const setQty = (n: number) => setPortion({ servingId, qty: Math.round(n * 100) / 100 })
  const typed = useNumberField(qty, n => { if (n > 0) setQty(n) })

  // Switching between a portion and a weight keeps the amount: "1 bowl" becomes
  // "150 g", not "1 g".
  const measureBy = (id: string | undefined) => {
    const next = food.servings.find(s => s.id === id)
    setPortion({
      servingId: id,
      qty: next ? Math.max(0.5, Math.round((grams / next.grams) * 2) / 2) : Math.max(1, Math.round(grams)),
    })
  }

  const stepBtn = 'w-11 h-11 rounded-card flex items-center justify-center bg-panel-inset border border-[var(--color-panel-border)] cursor-pointer text-text-dim disabled:opacity-30 disabled:cursor-not-allowed'

  return (
    <>
      <SheetBody>
        <div>
          <p className="font-serif text-[20px] text-text font-medium tracking-[-0.02em]">{food.name}</p>
          {food.brand && <p className="font-sans text-[12px] text-text-dim mt-0.5">{food.brand}</p>}
        </div>

        <MacroRow macros={macros} />

        <div className="flex flex-wrap gap-1.5">
          {food.servings.map(s => (
            <Chip key={s.id} on={servingId === s.id} onClick={() => measureBy(s.id)}>{s.label}</Chip>
          ))}
          <Chip on={!serving} onClick={() => measureBy(undefined)}>{food.liquid ? 'ml' : 'grams'}</Chip>
        </div>

        <div>
          <div className="flex items-center gap-3">
            <button className={stepBtn} disabled={qty <= step} onClick={() => setQty(Math.max(step, qty - step))} aria-label="Less">
              <Minus size={13} strokeWidth={2} />
            </button>
            <input {...typed} aria-label="Amount" className={`${fieldClass} flex-1 font-mono text-center`} />
            <button className={stepBtn} onClick={() => setQty(qty + step)} aria-label="More">
              <Plus size={13} strokeWidth={2} />
            </button>
          </div>
          <p className="font-sans text-[11.5px] text-text-dim text-center mt-2">
            {serving ? `${qty} × ${serving.label} · ${grams} ${unit}` : `${grams} ${unit}`}
          </p>
        </div>

        <Tabs options={MEAL_SLOTS.map(key => ({ key, label: SLOT_LABELS[key] }))} value={slot} onChange={setSlot} />
      </SheetBody>

      <SheetFooter>
        {onBack && <Btn variant="secondary" onClick={onBack}>Back</Btn>}
        <Btn
          className="flex-1"
          onClick={() => onSave({
            id: newId(), at: Date.now(), ...entry,
            foodId: food.id, name: food.name, servingId, qty, grams, macros, slot,
          })}
        >
          {entry ? 'Save' : 'Add'} · {macros.kcal} kcal
        </Btn>
      </SheetFooter>
    </>
  )
}

// ─── Sheet ───────────────────────────────────────────────────────────────────

export function FoodSheet({ slot, entry, onSave, onClose }: {
  /** The meal to add to. Without it, the one that suits the time of day. */
  slot: MealSlot | undefined
  /** The one to change. Without it, this adds one. */
  entry: FoodEntry | null
  onSave: (entry: FoodEntry) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Food | null>(() => entry && foodOf(entry))
  const [creating, setCreating] = useState(false)

  const searching = query.trim() !== ''
  const found  = useMemo(() => (searching ? searchFoods(query) : []), [query, searching])
  const recent = useMemo(() => (searching ? [] : recentFoods().slice(0, 12)), [searching])

  if (picked) {
    return (
      <Sheet title={entry ? 'Edit entry' : 'How much?'} onClose={onClose}>
        <PortionStep
          food={picked}
          entry={entry}
          slot={slot}
          onSave={onSave}
          onBack={entry ? undefined : () => setPicked(null)}
        />
      </Sheet>
    )
  }

  if (creating) {
    return (
      <Sheet title="New food" onClose={onClose}>
        <FoodForm
          name={query.trim()}
          onSave={food => { if (saveFood(food)) { setCreating(false); setPicked(food) } }}
        >
          <Btn variant="secondary" onClick={() => setCreating(false)}>Back</Btn>
        </FoodForm>
      </Sheet>
    )
  }

  return (
    <Sheet title="Add food" onClose={onClose}>
      <div className="px-5 pb-3">
        <SearchField data-autofocus value={query} onChange={setQuery} placeholder="Search foods…" />
      </div>

      <div className="overflow-y-auto px-3 pb-3 flex-1">
        {!searching && recent.length === 0 && (
          <p className="text-center font-sans text-[13px] text-text-dim py-8 px-4 leading-[19px]">
            Search for a food to log it. What you eat often will show up here.
          </p>
        )}

        {recent.length > 0 && (
          <>
            <p className="font-mono text-[11px] text-text-faint uppercase tracking-[0.08em] px-2.5 pb-2">Recent</p>
            <div className="grid grid-cols-2 gap-2 px-1.5 pb-3">
              {recent.map(f => (
                <button
                  key={f.id}
                  onClick={() => setPicked(f)}
                  className="px-3 py-2.5 rounded-card bg-panel-inset border border-[var(--color-panel-border)] text-left cursor-pointer hover:border-accent transition-colors"
                >
                  <span className="font-sans text-[13px] text-text font-medium block truncate">{f.name}</span>
                  <span className="font-mono text-[11px] text-text-dim block mt-0.5 truncate">
                    {f.servings.find(s => s.id === f.defaultServingId)?.label ?? '100 g'}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {found.map(f => (
          <button
            key={f.id}
            onClick={() => setPicked(f)}
            className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-card text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset transition-colors"
          >
            <Plus size={14} strokeWidth={2} className="text-text-faint shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="font-sans text-[14px] text-text font-medium block truncate">{f.name}</span>
              {f.brand && <span className="font-sans text-[11.5px] text-text-dim block truncate">{f.brand}</span>}
            </span>
            {f.needsReview && <Pill color="warn">CHECK</Pill>}
            {f.source === 'custom' && !f.needsReview && <Pill color="dim">YOURS</Pill>}
            <span className="font-mono text-[11px] text-text-dim tracking-[0.04em] shrink-0">
              {f.per100.kcal} kcal
            </span>
          </button>
        ))}

        {searching && found.length === 0 && (
          <p className="text-center font-sans text-[13px] text-text-dim py-6">
            Nothing matched. Create it below and it stays in your library.
          </p>
        )}
      </div>

      <SheetFooter>
        <Btn variant="secondary" fullWidth onClick={() => setCreating(true)}>
          <Plus size={13} strokeWidth={1.8} /> Create food
        </Btn>
      </SheetFooter>
    </Sheet>
  )
}
