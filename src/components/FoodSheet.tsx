import { useMemo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { Check, Plus } from 'lucide-react'
import { useFoodDay } from '../hooks/useFoodDay'
import { dayBefore, parseKey, todayKey } from '../lib/date'
import { newId } from '../lib/id'
import {
  foodById, foodOf, habits, JUST_CALORIES, MEAL_SLOTS, newEntry, pastMeals, portionLabel, saveFood, SLOT_LABELS,
  slotForNow, sumMacros,
} from '../lib/nutrition'
import { searchFoods } from '../lib/search'
import { toNumber } from '../lib/text'
import { useToast } from '../lib/toast'
import type { FoodEntry, MealSlot } from '../lib/types'
import { AddRow, Btn, Field, fieldClass, Pill, SearchField, Tabs } from './ui'
import { FoodForm } from './FoodForm'
import { PortionStep } from './PortionStep'
import { Sheet, SheetBody, SheetFooter } from './Sheet'

/** Something to log. Its text opens it, and the button adds it as it is or takes it back. */
function EntryRow({ entry, added, onOpen, onToggle }: {
  entry: FoodEntry
  added: boolean
  onOpen: () => void
  onToggle: () => void
}) {
  const food = foodById(entry.foodId)
  return (
    <div className="flex items-center rounded-card hover:bg-panel-inset/60 transition-colors">
      <button onClick={onOpen} className="flex-1 min-w-0 px-2.5 py-2 text-left bg-transparent border-none cursor-pointer">
        <span className="flex items-center gap-2">
          <span className="font-sans text-[14px] text-text font-medium truncate">{entry.name}</span>
          {food?.needsReview ? <Pill color="warn">Check</Pill> : food?.source === 'custom' && <Pill>Yours</Pill>}
        </span>
        <span className="font-mono text-[11px] text-text-dim block mt-0.5 truncate">
          {[food?.brand, portionLabel(entry, food), `${entry.macros.kcal} kcal`].filter(Boolean).join(' · ')}
        </span>
      </button>
      <button
        onClick={onToggle}
        // Leaves the search field in focus, so the keyboard stays for the next food.
        onMouseDown={e => e.preventDefault()}
        aria-pressed={added}
        aria-label={`${added ? 'Take back' : 'Add'} ${entry.name}`}
        className="w-12 h-12 flex items-center justify-center shrink-0 bg-transparent border-none cursor-pointer"
      >
        <span className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
          added ? 'bg-accent border-accent text-accent-text' : 'border-[var(--color-panel-border)] bg-panel-inset text-text-dim'
        }`}>
          {added ? <Check size={14} strokeWidth={2.4} /> : <Plus size={14} strokeWidth={2} />}
        </span>
      </button>
    </div>
  )
}

/** The inside of a sheet for a meal nobody can look up: just how much it was. */
function CaloriesStep({ entry, action, onSave, onBack, children }: {
  entry: FoodEntry
  action: string
  onSave: (entry: FoodEntry) => void
  onBack?: () => void
  children?: ReactNode
}) {
  const [name, setName] = useState(entry.name)
  const [kcal, setKcal] = useState(String(entry.macros.kcal || ''))
  const [protein, setProtein] = useState(String(entry.macros.protein || ''))
  const calories = Math.round(toNumber(kcal) ?? 0)

  return (
    <>
      <SheetBody>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Calories">
            <input autoFocus inputMode="numeric" value={kcal} onChange={e => setKcal(e.target.value)} placeholder="700" className={fieldClass} />
          </Field>
          <Field label="Protein, if you know">
            <input inputMode="decimal" value={protein} onChange={e => setProtein(e.target.value)} placeholder="g" className={fieldClass} />
          </Field>
        </div>
        <Field label="What was it?">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Dinner out" className={fieldClass} />
        </Field>
        {children}
      </SheetBody>
      <SheetFooter>
        {onBack && <Btn variant="secondary" onClick={onBack}>Back</Btn>}
        <Btn
          className="flex-1"
          disabled={calories === 0}
          onClick={() => onSave({
            ...entry,
            name: name.trim() || 'Meal',
            macros: { kcal: calories, protein: toNumber(protein) ?? 0, carbs: 0, fat: 0 },
          })}
        >
          {action} · {calories} kcal
        </Btn>
      </SheetFooter>
    </>
  )
}

// ─── Sheet ───────────────────────────────────────────────────────────────────

export function FoodSheet({ date, slot: firstSlot, entry: editing, onClose }: {
  date: string
  /** The meal to add to. Without it, the one that suits the time of day. */
  slot?: MealSlot
  /** An entry to change. Without it, this adds to the day until it's closed. */
  entry?: FoodEntry
  onClose: () => void
}) {
  const { entries, put, remove } = useFoodDay(date)
  const toast = useToast()
  const [slot, setSlot] = useState<MealSlot>(editing?.slot ?? firstSlot ?? slotForNow())
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<FoodEntry | null>(editing ?? null)
  const [creating, setCreating] = useState(false)
  const [addedIds, setAddedIds] = useState<string[]>([])

  const eaten = useMemo(() => habits(slot, todayKey()), [slot])
  const meals = useMemo(() => pastMeals(slot, date), [slot, date])
  const usual = useMemo(() => [...eaten.values()].slice(0, 12).map(h => newEntry(foodOf(h.last), slot, h.last)), [eaten, slot])
  const found = useMemo(
    () => searchFoods(query, 30, eaten).map(f => newEntry(f, slot, eaten.get(f.id)?.last)), [query, eaten, slot])

  const searching = query.trim() !== ''
  const added = entries.filter(e => addedIds.includes(e.id))
  // The one added just now stands in for the suggestion it came from.
  const rows = (searching ? found : usual).map(e => added.find(a => a.foodId === e.foodId && a.slot === slot) ?? e)
  const others = searching ? [] : added.filter(a => !rows.includes(a))

  const save = (entry: FoodEntry) => {
    if (!put({ ...entry, slot })) return
    if (editing) return onClose()
    setAddedIds(ids => [...ids, entry.id])
    setOpen(null)
    setQuery('')
  }

  const repeat = (meal: FoodEntry[]) => {
    if (!put(...meal)) return
    onClose()
    toast({
      message: `${SLOT_LABELS[slot]} added`,
      actionLabel: 'Undo',
      onAction: () => remove(...meal.map(e => e.id)),
    })
  }

  if (open) {
    const plain = open.foodId === JUST_CALORIES
    const step = {
      entry: open,
      action: entries.some(e => e.id === open.id) ? 'Save' : 'Add',
      onSave: save,
      onBack: editing ? undefined : () => setOpen(null),
      children: editing && <SlotTabs value={slot} onChange={setSlot} />,
    }
    return (
      <Sheet
        title={editing ? 'Edit entry' : plain ? 'Just calories' : 'How much?'}
        kicker={editing ? undefined : SLOT_LABELS[slot]}
        onClose={onClose}
      >
        {plain ? <CaloriesStep {...step} /> : <PortionStep food={foodOf(open)} {...step} />}
      </Sheet>
    )
  }

  if (creating) {
    return (
      <Sheet title="New food" onClose={onClose}>
        <FoodForm
          name={query.trim()}
          onSave={food => { if (saveFood(food)) { setCreating(false); setOpen(newEntry(food, slot)) } }}
        >
          <Btn variant="secondary" onClick={() => setCreating(false)}>Back</Btn>
        </FoodForm>
      </Sheet>
    )
  }

  const heading = 'font-mono text-[11px] text-text-faint uppercase tracking-[0.08em] px-2.5 pt-1.5 pb-1'

  return (
    <Sheet title="Add food" onClose={onClose}>
      <div className="px-5 pb-3 flex flex-col gap-2.5">
        <SlotTabs value={slot} onChange={setSlot} />
        {/* The keyboard would cover the usual foods, so it waits until there is nothing else to pick. */}
        <SearchField
          data-autofocus={usual.length === 0 || undefined}
          value={query} onChange={setQuery} placeholder="Search foods…"
        />
      </div>

      <div className="overflow-y-auto px-2.5 pb-2 flex-1">
        {!searching && usual.length === 0 && added.length === 0 && (
          <p className="text-center font-sans text-[13px] text-text-dim py-8 px-4 leading-[19px]">
            Search for a food to log it. What you eat often will show up here.
          </p>
        )}

        {!searching && meals.length > 0 && !entries.some(e => e.slot === slot) && (
          <>
            <p className={heading}>Same again</p>
            {meals.map(meal => (
              <button
                key={meal.date}
                onClick={() => repeat(meal.entries)}
                className="w-full px-2.5 py-2 rounded-card text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset/60 transition-colors"
              >
                <span className="font-sans text-[14px] text-text font-medium block truncate">
                  {meal.entries.map(e => e.name).join(', ')}
                </span>
                <span className="font-mono text-[11px] text-text-dim block mt-0.5">
                  {meal.date === dayBefore(todayKey()) ? 'Yesterday' : format(parseKey(meal.date), 'EEE d MMM')}
                  {' · '}{sumMacros(meal.entries).kcal} kcal
                </span>
              </button>
            ))}
          </>
        )}

        {!searching && rows.length > 0 && <p className={heading}>Usual</p>}
        {[...others, ...rows].map(entry => (
          <EntryRow
            key={others.includes(entry) ? entry.id : entry.foodId}
            entry={entry}
            added={added.includes(entry)}
            onOpen={() => setOpen(entry)}
            onToggle={() => {
              if (added.includes(entry)) return remove(entry.id)
              if (!put({ ...entry, at: Date.now() })) return
              setAddedIds(ids => [...ids, entry.id])
              setQuery('')
            }}
          />
        ))}

        {searching && (
          <>
            {found.length === 0 && (
              <p className="text-center font-sans text-[13px] text-text-dim pt-5 pb-2">Nothing matched.</p>
            )}
            <AddRow onClick={() => setCreating(true)}>Create “{query.trim()}”</AddRow>
          </>
        )}
      </div>

      <SheetFooter>
        <Btn
          variant="secondary"
          className="flex-1"
          onClick={() => setOpen({
            id: newId(), at: Date.now(), foodId: JUST_CALORIES, name: '', qty: 1, grams: 0,
            macros: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, slot,
          })}
        >
          Just calories
        </Btn>
        {added.length > 0 && <Btn className="flex-1" onClick={onClose}>Done · {sumMacros(added).kcal} kcal</Btn>}
      </SheetFooter>
    </Sheet>
  )
}

function SlotTabs({ value, onChange }: { value: MealSlot; onChange: (slot: MealSlot) => void }) {
  return <Tabs options={MEAL_SLOTS.map(key => ({ key, label: SLOT_LABELS[key] }))} value={value} onChange={onChange} />
}
