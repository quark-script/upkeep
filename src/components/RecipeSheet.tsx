import { useState, type ReactNode } from 'react'
import { newId } from '../lib/id'
import { foodById, foodOf, macrosFor, newPortion } from '../lib/nutrition'
import { cook, piecesOf, r1, unitsOf } from '../lib/recipe'
import { searchFoods, stillToFind } from '../lib/search'
import { times, toNumber } from '../lib/text'
import type { Food, Portion } from '../lib/types'
import { Btn, Chip, Field, fieldClass, SearchField } from './ui'
import { EntryRow } from './EntryRow'
import { MacroRow, PortionStep } from './PortionStep'
import { Confirm, Sheet, SheetBody, SheetFooter } from './Sheet'

/** What most cooking starts with, one tap away. */
const COMMON = ['oil', 'ghee', 'onion', 'tomato', 'potato-raw', 'curd', 'sugar']

/** A sheet for what goes into a dish: a new one, or one you have the way you make it. */
export function RecipeSheet({ food, name: initialName = '', onSave, onBack, onClose, children }: {
  /** The dish to change. Without it, this makes a new one. */
  food?: Food
  /** What to call a new one, until it's changed. */
  name?: string
  onSave: (food: Food) => void
  onBack?: () => void
  onClose: () => void
  /** Another button, next to Save. */
  children?: ReactNode
}) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [ingredients, setIngredients] = useState<Portion[]>(food?.recipe?.ingredients ?? [])
  const [open, setOpen] = useState<Portion | null>(null)
  const [query, setQuery] = useState('')
  const [leaving, setLeaving] = useState<(() => void) | null>(null)

  const units = unitsOf(food)
  const [unit, setUnit] = useState(() => piecesOf(food)?.unit ?? units[0])
  const [count, setCount] = useState(() => piecesOf(food)?.count.toString() ?? '')
  const [grams, setGrams] = useState('')

  const dish = cook(ingredients, { unit, count: toNumber(count), grams: toNumber(grams) }, food)
  const portion = dish?.servings.find(s => s.id === unit.id) ?? dish?.servings[0]
  const measure = dish?.liquid ? 'ml' : 'g'

  // It takes a while to enter, so a stray tap must not lose it.
  const changed = ingredients.length > 0 && ingredients !== food?.recipe?.ingredients
  const leave = (go: () => void) => () => (changed ? setLeaving(() => go) : go())
  const put = (entry: Portion) => {
    setIngredients(list => (list.some(i => i.id === entry.id) ? list.map(i => (i.id === entry.id ? entry : i)) : [...list, entry]))
    setOpen(null)
    setQuery(stillToFind(query, [entry, ...ingredients].map(i => i.foodId), { cooking: true }))
  }
  const remove = (entry: Portion) => setIngredients(list => list.filter(i => i.id !== entry.id))

  const lost = leaving && (
    <Confirm title="Leave this recipe?" action="Leave" cancel="Stay" onConfirm={leaving} onClose={() => setLeaving(null)}>
      What you changed isn't saved yet.
    </Confirm>
  )

  if (open) {
    return (
      <>
        <Sheet title="How much?" kicker={name} onClose={leave(onClose)}>
          <PortionStep
            food={foodOf(open)}
            entry={open}
            action={ingredients.some(i => i.id === open.id) ? 'Save' : 'Add'}
            onSave={put}
            onBack={() => setOpen(null)}
          />
        </Sheet>
        {lost}
      </>
    )
  }

  const searching = query.trim() !== ''
  const rows = searching
    ? searchFoods(query, { cooking: true }).map(f => ingredients.find(i => i.foodId === f.id) ?? newPortion(f))
    : ingredients

  return (
    <>
      <Sheet title={food ? 'Your recipe' : 'New recipe'} tall onClose={leave(onClose)}>
        <SheetBody>
          {!searching && (
            <Field label="Name">
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Dish name" className={fieldClass} />
            </Field>
          )}

          <div>
            {!searching && <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em] mb-1.5">What goes in</p>}
            <SearchField value={query} onChange={setQuery} placeholder="Add an ingredient…" />
            {!searching && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {COMMON.filter(id => !ingredients.some(i => i.foodId === id)).map(id => foodById(id)!).map(f => (
                  <Chip key={f.id} onClick={() => put(newPortion(f))}>+ {f.name.replace(/ [(/].*/, '')}</Chip>
                ))}
              </div>
            )}
            <div className="-mx-2.5 mt-1.5">
              {rows.map(entry => {
                const added = ingredients.includes(entry)
                return (
                  <EntryRow
                    key={entry.foodId}
                    entry={entry}
                    toggle={!searching ? 'remove' : added ? 'added' : 'add'}
                    onOpen={() => setOpen(entry)}
                    onToggle={() => (added ? remove(entry) : put(entry))}
                  />
                )
              })}
            </div>
            {searching && rows.length === 0 && (
              <p className="text-center font-sans text-[13px] text-text-dim py-5">Nothing matched.</p>
            )}
          </div>

          {!searching && (
            <>
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={`How many ${times(unit.label, 2).slice(2)}`}>
                    <input
                      inputMode="decimal"
                      value={count}
                      onChange={e => setCount(e.target.value)}
                      placeholder={dish && unit.grams ? String(r1(dish.recipe!.grams / unit.grams)) : '–'}
                      className={fieldClass}
                    />
                  </Field>
                  <Field label={`Or in all, ${measure}`}>
                    <input
                      inputMode="decimal"
                      value={grams}
                      onChange={e => setGrams(e.target.value)}
                      placeholder={dish ? String(dish.recipe!.grams) : '–'}
                      className={fieldClass}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {units.map(u => (
                    <Chip key={u.id} on={u.id === unit.id} onClick={() => setUnit(u)}>{u.label.slice(2)}</Chip>
                  ))}
                </div>
                <p className="font-sans text-[11.5px] text-text-faint leading-[16px]">
                  Leave out the water. Count what the finished dish fills, or weigh it.
                </p>
              </div>

              {dish && portion && (
                <div>
                  <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em] mb-1.5">
                    In {portion.label}{portion.label.startsWith('1 ') && ` · ${r1(portion.grams)} ${measure}`}
                  </p>
                  <MacroRow macros={macrosFor(dish, portion.id, 1).macros} />
                </div>
              )}
            </>
          )}
        </SheetBody>

        {!searching && (
          <SheetFooter>
            {onBack && <Btn variant="secondary" onClick={leave(onBack)}>Back</Btn>}
            {children}
            <Btn
              className="flex-1"
              disabled={!name.trim() || !dish}
              onClick={() => dish && onSave({
                ...(food ?? { id: `custom:${newId()}`, source: 'custom', createdAt: Date.now() }),
                name: name.trim(),
                ...dish,
              })}
            >
              Save recipe
            </Btn>
          </SheetFooter>
        )}
      </Sheet>
      {lost}
    </>
  )
}
