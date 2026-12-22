import { useMemo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { useFoodDay } from '../hooks/useFoodDay'
import { useFoods } from '../hooks/useFoods'
import { dayBefore, parseKey, todayKey } from '../lib/date'
import { newId } from '../lib/id'
import {
  foodOf, habits, JUST_CALORIES, MEAL_SLOTS, newEntry, pastMeals, saveFood, SLOT_LABELS, slotForNow, sumMacros,
} from '../lib/nutrition'
import { searchFoods, stillToFind } from '../lib/search'
import { toNumber } from '../lib/text'
import { useToast } from '../lib/toast'
import type { Food, FoodEntry, MealSlot } from '../lib/types'
import { AddRow, Btn, Field, fieldClass, SearchField, Tabs } from './ui'
import { EntryRow } from './EntryRow'
import { FoodForm } from './FoodForm'
import { PortionStep } from './PortionStep'
import { RecipeSheet } from './RecipeSheet'
import { Sheet, SheetBody, SheetFooter } from './Sheet'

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
  const [creating, setCreating] = useState<'food' | 'recipe' | null>(null)
  const [addedIds, setAddedIds] = useState<string[]>([])

  const foods = useFoods()
  const eaten = useMemo(() => habits(slot, todayKey()), [slot, foods])
  const meals = useMemo(() => pastMeals(slot, date), [slot, date, foods])
  const usual = useMemo(() => [...eaten.values()].slice(0, 12).map(h => newEntry(foodOf(h.last), slot, h.last)), [eaten, slot])
  const found = useMemo(
    () => searchFoods(query, { eaten }).map(f => newEntry(f, slot, eaten.get(f.id)?.last)), [query, eaten, slot])

  const searching = query.trim() !== ''
  const added = entries.filter(e => addedIds.includes(e.id))
  // The one added just now stands in for the suggestion it came from.
  const rows = (searching ? found : usual).map(e => added.find(a => a.foodId === e.foodId && a.slot === slot) ?? e)
  const others = searching ? [] : added.filter(a => !rows.includes(a))

  const markAdded = (entry: FoodEntry) => {
    setAddedIds(ids => [...ids, entry.id])
    setQuery(stillToFind(query, [entry, ...added].map(e => e.foodId), { eaten }))
  }

  const save = (entry: FoodEntry) => {
    if (!put({ ...entry, slot })) return
    if (editing) return onClose()
    markAdded(entry)
    setOpen(null)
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

  const create = (food: Food) => {
    if (!saveFood(food)) return
    setCreating(null)
    // A dish made yours was open already, and shows its new numbers.
    if (!open) setOpen(newEntry(food, slot))
  }

  if (creating === 'recipe') {
    return (
      <RecipeSheet
        food={open ? foodOf(open) : undefined}
        name={query.trim()}
        onSave={create}
        onBack={() => setCreating(null)}
        onClose={onClose}
      />
    )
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
        {plain ? <CaloriesStep {...step} /> : <PortionStep food={foodOf(open)} onCook={() => setCreating('recipe')} {...step} />}
      </Sheet>
    )
  }

  if (creating) {
    return (
      <Sheet title="New food" onClose={onClose}>
        <FoodForm name={query.trim()} onSave={create}>
          <Btn variant="secondary" onClick={() => setCreating(null)}>Back</Btn>
        </FoodForm>
      </Sheet>
    )
  }

  const heading = 'font-mono text-[11px] text-text-faint uppercase tracking-[0.08em] px-2.5 pt-1.5 pb-1'

  return (
    <Sheet title="Add food" tall onClose={onClose}>
      <div className="px-5 pb-3 flex flex-col gap-2.5">
        <SlotTabs value={slot} onChange={setSlot} />
        {/* The keyboard would cover the usual foods, so it waits until there is nothing else to pick. */}
        <SearchField
          data-autofocus={usual.length === 0 || undefined}
          value={query} onChange={setQuery} placeholder="Search, like eggs + bread"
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
            toggle={added.includes(entry) ? 'added' : 'add'}
            onOpen={() => setOpen(entry)}
            onToggle={() => {
              if (added.includes(entry)) return remove(entry.id)
              if (put({ ...entry, at: Date.now() })) markAdded(entry)
            }}
          />
        ))}

        {searching && (
          <>
            {found.length === 0 && (
              <p className="text-center font-sans text-[13px] text-text-dim pt-5 pb-2">Nothing matched.</p>
            )}
            <AddRow onClick={() => setCreating('food')}>Create “{query.trim()}”</AddRow>
            <AddRow onClick={() => setCreating('recipe')}>Create it from a recipe</AddRow>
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
