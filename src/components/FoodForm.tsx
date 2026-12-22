import { useState, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { newId } from '../lib/id'
import { toNumber } from '../lib/text'
import type { Food, Macros } from '../lib/types'
import { Btn, Field, fieldClass } from './ui'
import { Source } from './PortionStep'
import { SheetBody, SheetFooter } from './Sheet'

const MACROS: { key: keyof Macros; label: string }[] = [
  { key: 'kcal',    label: 'Kcal' },
  { key: 'protein', label: 'Protein' },
  { key: 'carbs',   label: 'Carbs' },
  { key: 'fat',     label: 'Fat' },
]

const blankPortion = () => ({ id: newId(), label: '', grams: '' })

/** The inside of a sheet for adding a food, or correcting one. */
export function FoodForm({ food, name: initialName = '', onSave, onCook, children }: {
  /** The one to correct. Without it, this makes a new one. */
  food?: Food
  /** What to call a new one, until it's changed. */
  name?: string
  onSave: (food: Food) => void
  /** Opens the recipe of a dish, to change that instead. */
  onCook?: () => void
  /** A second button, next to Save. */
  children?: ReactNode
}) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [brand, setBrand] = useState(food?.brand ?? '')
  const [per100, setPer100] = useState<Partial<Record<keyof Macros, string>>>(() =>
    Object.fromEntries(MACROS.map(({ key }) => [key, food?.per100[key].toString()])))
  const [portions, setPortions] = useState(() =>
    food?.servings.map(s => ({ ...s, grams: String(s.grams) })) ?? [blankPortion()])

  const unit = food?.liquid ? 'ml' : 'g'
  const macro = (key: keyof Macros) => toNumber(per100[key] ?? '') ?? 0
  const macros: Macros = { kcal: macro('kcal'), protein: macro('protein'), carbs: macro('carbs'), fat: macro('fat') }
  const derived = macros.protein * 4 + macros.carbs * 4 + macros.fat * 9
  // A hint, never a blocker: labels genuinely disagree sometimes.
  const mismatch = macros.kcal > 0 && Math.abs(derived - macros.kcal) > Math.max(20, macros.kcal * 0.2)

  const editPortion = (id: string, patch: { label?: string; grams?: string }) =>
    setPortions(ps => ps.map(p => (p.id === id ? { ...p, ...patch } : p)))

  const save = () => {
    const servings = portions.flatMap(p => {
      const grams = toNumber(p.grams)
      return p.label.trim() && grams ? [{ id: p.id, label: p.label.trim(), grams }] : []
    })
    if (!servings.some(s => s.grams === 100)) servings.push({ id: newId(), label: `100 ${unit}`, grams: 100 })
    const typed = MACROS.some(({ key }) => macros[key] !== food?.per100[key])

    onSave({
      ...(food ?? { id: `custom:${newId()}`, source: 'custom', createdAt: Date.now() }),
      // Numbers typed here are from neither.
      ...(typed && { basis: undefined, recipe: undefined }),
      name: name.trim(),
      brand: brand.trim() || undefined,
      per100: macros,
      servings,
      defaultServingId: servings.find(s => s.id === food?.defaultServingId)?.id ?? servings[0].id,
      // Only its numbers clear the flag, and nothing sets it again: water has no calories either.
      needsReview: food?.needsReview && macros.kcal === 0 && macros.protein === 0,
    })
  }

  return (
    <>
      <SheetBody>
        <Field label="Name">
          <input
            autoFocus={!food}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Food name"
            className={fieldClass}
          />
        </Field>
        <Field label="Brand">
          <input value={brand} onChange={e => setBrand(e.target.value)} placeholder="Optional" className={fieldClass} />
        </Field>

        <div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em] mb-2">
            Per 100 {unit}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {MACROS.map(({ key, label }) => (
              <label key={key} className="min-w-0">
                <input
                  inputMode="decimal"
                  value={per100[key] ?? ''}
                  onChange={e => setPer100(p => ({ ...p, [key]: e.target.value }))}
                  placeholder="0"
                  className={`${fieldClass} w-full px-2 text-center`}
                />
                <span className="block mt-1 font-mono text-[10px] text-text-dim uppercase tracking-[0.06em] text-center">{label}</span>
              </label>
            ))}
          </div>
          {mismatch && (
            <p className="flex items-start gap-1.5 mt-2.5 font-sans text-[11.5px] text-warn leading-[15px]">
              <AlertTriangle size={12} strokeWidth={1.8} className="shrink-0 mt-0.5" />
              These macros work out to {Math.round(derived)} kcal. Save anyway if the label says otherwise.
            </p>
          )}
          {food && <div className="mt-2.5"><Source food={food} onCook={onCook} /></div>}
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em]">Portions, and how much they are</p>
          {portions.map(p => (
            <div key={p.id} className="flex items-center gap-2">
              <input
                aria-label="Portion"
                value={p.label}
                onChange={e => editPortion(p.id, { label: e.target.value })}
                placeholder="1 bowl"
                className={`${fieldClass} flex-1`}
              />
              <input
                aria-label={`How many ${unit}`}
                inputMode="decimal"
                value={p.grams}
                onChange={e => editPortion(p.id, { grams: e.target.value })}
                placeholder="150"
                className={`${fieldClass} w-[84px] text-center`}
              />
              <span className="font-mono text-[11px] text-text-dim">{unit}</span>
            </div>
          ))}
          <button
            onClick={() => setPortions(ps => [...ps, blankPortion()])}
            className="self-start bg-transparent border-none py-1.5 font-mono text-[11px] text-text-dim uppercase tracking-[0.06em] cursor-pointer hover:text-text transition-colors"
          >
            + Another portion
          </button>
          <p className="font-sans text-[11.5px] text-text-faint leading-[15px]">
            Blank ones are left out. You can always log by weight too.
          </p>
        </div>
      </SheetBody>

      <SheetFooter>
        {children}
        <Btn className="flex-1" onClick={save} disabled={!name.trim()}>Save food</Btn>
      </SheetFooter>
    </>
  )
}
