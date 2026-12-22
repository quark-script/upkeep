import { useState, type ReactNode } from 'react'
import { useNumberField } from '../hooks/useNumberField'
import { macrosFor, portionLabel, portionOf } from '../lib/nutrition'
import { kitchen, type Kitchen } from '../lib/recipe'
import { times } from '../lib/text'
import type { Food, Macros, Portion } from '../lib/types'
import { Btn, Chip, fieldClass } from './ui'
import { SheetBody, SheetFooter } from './Sheet'

/** The four numbers, in the order everyone reads them. */
export function MacroRow({ macros }: { macros: Macros }) {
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

/** Where a food's numbers are from, so you can tell how well they fit yours. */
export function Source({ food: { basis, recipe, liquid }, onCook }: {
  food: Food
  /** Opens the recipe, to change it to yours. */
  onCook?: () => void
}) {
  if (!basis && !recipe) return null
  return (
    <p className="font-sans text-[11.5px] text-text-faint leading-[16px]">
      {recipe
        ? `${recipe.typical ? 'Typical' : 'Your'} recipe: ${recipe.ingredients.map(i => `${i.name} ${portionLabel(i)}`).join(', ')}. Makes ${recipe.grams} ${liquid ? 'ml' : 'g'}. `
        : `${basis}.`}
      {recipe && onCook && (
        <button
          onClick={onCook}
          className="relative after:absolute after:-inset-2.5 p-0 bg-transparent border-none text-text-dim underline underline-offset-2 cursor-pointer"
        >
          {recipe.typical ? 'Make it yours' : 'Change it'}
        </button>
      )}
    </p>
  )
}

/** The inside of a sheet for how much of a food. It starts at the entry's portion. */
export function PortionStep<T extends Portion>({ food, entry, action, onSave, onCook, onBack, children }: {
  food: Food
  entry: T
  /** What the button does, before its calories: "Add" or "Save". */
  action: string
  onSave: (entry: T) => void
  onCook?: () => void
  onBack?: () => void
  /** Whatever else there is to choose, below the amount. */
  children?: ReactNode
}) {
  const [{ servingId, qty }, setPortion] = useState<ReturnType<typeof portionOf>>(() => portionOf(entry, food))
  const serving = food.servings.find(s => s.id === servingId)
  const unit = food.liquid ? 'ml' : 'g'
  const { grams, macros } = macrosFor(food, servingId, qty)
  // How big a katori is taken to be decides more than anything else here.
  const size = serving && food.source === 'seed' && !food.liquid && kitchen()[serving.id as keyof Kitchen]

  const setQty = (n: number) => setPortion({ servingId, qty: Math.round(n * 100) / 100 })
  const typed = useNumberField(qty, n => { if (n > 0) setQty(n) })

  // A portion means one of it, as its button says. Switching to a weight keeps the
  // amount: "1 bowl" becomes "150 g", not "1 g".
  const measureBy = (id: string | undefined) => {
    if (id !== servingId) setPortion({ servingId: id, qty: id ? 1 : Math.max(1, Math.round(grams)) })
  }

  return (
    <>
      <SheetBody>
        <div>
          <p className="font-serif text-[20px] text-text font-medium tracking-[-0.02em]">{food.name}</p>
          {food.brand && <p className="font-sans text-[12px] text-text-dim mt-0.5">{food.brand}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <MacroRow macros={macros} />
          <Source food={food} onCook={onCook} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {food.servings.map(s => (
            <Chip key={s.id} on={servingId === s.id} onClick={() => measureBy(s.id)}>{s.label}</Chip>
          ))}
          <Chip on={!serving} onClick={() => measureBy(undefined)}>{food.liquid ? 'ml' : 'grams'}</Chip>
        </div>

        <div>
          <div className="flex gap-1.5">
            {(serving ? [0.5, 1, 1.5, 2, 3, 4] : [50, 100, 150, 200]).map(n => (
              <Chip key={n} on={qty === n} onClick={() => setQty(n)} className="flex-1">
                {String(n).replace(/^0?(\d?)\.5$/, '$1½')}
              </Chip>
            ))}
            <input {...typed} aria-label="Amount" className={`${fieldClass} w-[76px] px-2 font-mono text-center`} />
          </div>
          <p className="font-sans text-[12px] text-text-dim text-center mt-2.5">
            {serving && (size || serving.grams !== grams) && `${times(serving.label, qty)}${size ? ` of ${size} ml` : ''} · `}
            {grams} {unit}
          </p>
        </div>

        {children}
      </SheetBody>

      <SheetFooter>
        {onBack && <Btn variant="secondary" onClick={onBack}>Back</Btn>}
        <Btn className="flex-1" onClick={() => onSave({ ...entry, name: food.name, servingId, qty, grams, macros })}>
          {action} · {macros.kcal} kcal
        </Btn>
      </SheetFooter>
    </>
  )
}
