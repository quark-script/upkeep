import { useMemo, useState, type InputHTMLAttributes } from 'react'
import { useNavigate } from 'react-router'
import {
  ChevronLeft, AlertTriangle, Trash2,
} from 'lucide-react'
import { useFoods } from '../hooks/useFoods'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useNumberField } from '../hooks/useNumberField'
import { useTargets } from '../hooks/useTargets'
import {
  setTargets, clearTargets, saveFood, deleteFood, clearFoodPrefs, hasFoodPrefs,
} from '../lib/nutrition'
import { KITCHEN, type Kitchen } from '../lib/recipe'
import { searchFoods } from '../lib/search'
import { KEYS } from '../lib/storage'
import { toNumber } from '../lib/text'
import { useToast } from '../lib/toast'
import type { Food, MacroTargets } from '../lib/types'
import { AddRow, PageTitle, Card, Btn, Pill, Divider, SearchField, SectionLabel } from '../components/ui'
import { FoodForm } from '../components/FoodForm'
import { RecipeSheet } from '../components/RecipeSheet'
import { Sheet, Confirm } from '../components/Sheet'

const TARGET_FIELDS: { key: keyof MacroTargets; label: string; unit: string }[] = [
  { key: 'kcal',    label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein',  unit: 'g' },
  { key: 'carbs',   label: 'Carbs',    unit: 'g' },
  { key: 'fat',     label: 'Fat',      unit: 'g' },
]

function NumberRow({ label, unit, ...input }: { label: string; unit: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex items-center gap-3">
      <span className="flex-1 font-sans text-[13.5px] text-text font-medium">{label}</span>
      <input
        {...input}
        className="w-[92px] bg-panel-inset border border-[var(--color-panel-border)] rounded-card px-2.5 py-2 font-mono text-[16px] text-center text-text outline-none focus:border-accent placeholder:text-text-faint transition-colors"
      />
      <span className="font-mono text-[11px] text-text-faint uppercase w-[34px]">{unit}</span>
    </label>
  )
}

function TargetEditor({ saved, onSave, onClear }: {
  saved: MacroTargets | null
  onSave: (targets: MacroTargets) => void
  onClear: () => void
}) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState<Partial<Record<keyof MacroTargets, string>>>({})
  const text = (key: keyof MacroTargets) => typed[key] ?? saved?.[key].toString() ?? ''
  const whole = (key: keyof MacroTargets) => Math.round(toNumber(text(key)) ?? NaN)
  const values: MacroTargets = { kcal: whole('kcal'), protein: whole('protein'), carbs: whole('carbs'), fat: whole('fat') }
  const valid = values.kcal > 0 && !Object.values(values).some(Number.isNaN)

  return (
    <div>
      <SectionLabel>Daily targets</SectionLabel>
      <Card>
        <p className="font-sans text-[12.5px] text-text-dim leading-[18px] mb-4">
          Enter your own, or use a suggestion. It takes four to six weeks of food and weight to work
          out <button
            onClick={() => navigate('/progress', { state: { tab: 'food' } })}
            className="bg-transparent border-none p-0 underline underline-offset-2 cursor-pointer"
          >what you burn</button>.
        </p>
        <div className="flex flex-col gap-3.5">
          {TARGET_FIELDS.map(({ key, label, unit }) => (
            <NumberRow
              key={key}
              label={label}
              unit={unit}
              inputMode="numeric"
              value={text(key)}
              onChange={e => setTyped(t => ({ ...t, [key]: e.target.value }))}
              placeholder="–"
            />
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          {saved && <Btn variant="secondary" onClick={() => { setTyped({}); onClear() }}>Clear</Btn>}
          <Btn className="flex-1" disabled={!valid} onClick={() => { setTyped({}); onSave(values) }}>
            Save targets
          </Btn>
        </div>
      </Card>
    </div>
  )
}

// ─── Kitchen ─────────────────────────────────────────────────────────────────

const MEASURES: { key: keyof Kitchen; label: string }[] = [
  { key: 'katori', label: 'Katori' },
  { key: 'bowl',   label: 'Bowl' },
  { key: 'glass',  label: 'Glass' },
  { key: 'cup',    label: 'Teacup' },
]

function Measure({ label, ml, onChange }: { label: string; ml: number; onChange: (ml: number) => void }) {
  // Not the 1 and the 18 on the way to 180.
  const field = useNumberField(ml, n => { if (n >= 20) onChange(n) })
  return <NumberRow label={label} unit="ml" {...field} />
}

function KitchenEditor() {
  const [own, setOwn] = useLocalStorage<Partial<Kitchen>>(KEYS.KITCHEN, {})
  return (
    <div>
      <SectionLabel>Your kitchen</SectionLabel>
      <Card>
        <p className="font-sans text-[12.5px] text-text-dim leading-[18px] mb-4">
          Built-in foods go by these sizes. To measure yours, weigh it empty and then full of water:
          the difference in grams is its size in ml.
        </p>
        <div className="flex flex-col gap-3.5">
          {MEASURES.map(({ key, label }) => (
            <Measure
              key={key}
              label={label}
              ml={own[key] ?? KITCHEN[key]}
              onChange={ml => setOwn(o => ({ ...o, [key]: ml }))}
            />
          ))}
        </div>
      </Card>
    </div>
  )
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function NutritionSettings() {
  const navigate = useNavigate()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Food | null>(null)
  const [cooking, setCooking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Food | null>(null)

  const t = useTargets()
  const all = useFoods()
  const review = all.filter(f => f.needsReview)

  // Every food is editable, seed included: a wrong per-100g value would
  // otherwise silently corrupt every total the app ever shows, with no way to
  // correct it. The ones you added or corrected are listed without a search.
  const searching = query.trim() !== ''
  const listed = useMemo(
    () => (searching ? searchFoods(query, { limit: 100 }) : all.filter(f => f.source === 'custom' || hasFoodPrefs(f.id))),
    [all, query, searching])

  const put = (value: MacroTargets, message: string) => { setTargets(value); toast({ message }) }

  // Your own recipe opens as one. Everything else opens as its numbers.
  const edit = (food: Food) => { setEditing(food); setCooking(!!food.recipe && !food.recipe.typical) }
  const done = () => { setEditing(null); setCooking(false) }
  const save = (food: Food) => {
    if (!saveFood(food)) return
    done()
    toast({ message: `${food.name} saved` })
  }

  const clear = () => {
    clearTargets()
    toast({
      message: 'Targets cleared',
      actionLabel: 'Undo',
      onAction: () => { if (t) put(t, 'Targets restored') },
    })
  }

  const reset = editing?.source === 'seed' && hasFoodPrefs(editing.id) && (
    <Btn variant="secondary" onClick={() => { clearFoodPrefs(editing.id); done() }}>Reset</Btn>
  )

  return (
    <>
      <div className="pt-6 pb-8 flex flex-col gap-5">
        <button
          onClick={() => navigate('/settings')}
          className="flex items-center gap-1.5 self-start bg-transparent border-none p-0 font-mono text-[11px] text-text-dim uppercase tracking-[0.08em] cursor-pointer hover:text-text transition-colors"
        >
          <ChevronLeft size={13} strokeWidth={2} /> Settings
        </button>

        <PageTitle kicker="Targets and foods" title="Nutrition." />

        <TargetEditor saved={t} onSave={value => put(value, 'Targets saved')} onClear={clear} />

        <KitchenEditor />

        {/* ── Needs review ── */}
        {review.length > 0 && (
          <div>
            <SectionLabel>Needs review · {review.length}</SectionLabel>
            <Card noPad>
              {review.map((f, i) => (
                <div key={f.id}>
                  {i > 0 && <Divider />}
                  <button
                    onClick={() => edit(f)}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset/50 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 bg-warn/10">
                      <AlertTriangle size={15} strokeWidth={1.7} className="text-warn" />
                    </div>
                    <span className="flex-1 min-w-0">
                      <span className="font-sans text-[14px] text-text font-medium block truncate">{f.name}</span>
                      <span className="font-sans text-[11.5px] text-text-dim block mt-0.5">
                        Brought over from your old protein log. Add its calories.
                      </span>
                    </span>
                  </button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* ── Food library ── */}
        <div>
          <SectionLabel>Food library</SectionLabel>

          <SearchField value={query} onChange={setQuery} placeholder={`Search ${all.length} foods…`} className="bg-panel mb-2.5" />
          <Card noPad>
            {listed.map((f, i) => (
              <div key={f.id}>
                {i > 0 && <Divider />}
                <div className="flex items-center gap-2 pr-3">
                  <button
                    onClick={() => edit(f)}
                    className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset/50 transition-colors"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="font-sans text-[13.5px] text-text font-medium block truncate">{f.name}</span>
                      <span className="font-mono text-[10.5px] text-text-dim block mt-0.5">
                        {f.per100.kcal} kcal · {f.per100.protein} g P per 100 {f.liquid ? 'ml' : 'g'}
                      </span>
                    </span>
                    {f.source === 'custom'
                      ? <Pill color="dim">YOURS</Pill>
                      : hasFoodPrefs(f.id) && <Pill color="accent">EDITED</Pill>}
                  </button>
                  {f.source === 'custom' && (
                    <button
                      onClick={() => setConfirmDelete(f)}
                      aria-label={`Delete ${f.name}`}
                      className="w-11 h-11 flex items-center justify-center rounded-card bg-transparent border-none cursor-pointer text-text-faint hover:text-danger transition-colors shrink-0"
                    >
                      <Trash2 size={14} strokeWidth={1.7} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {listed.length === 0 && (
              <p className="font-sans text-[13px] text-text-dim text-center py-5 px-4 leading-[19px]">
                {searching ? 'No matches.' : 'Search for a food to see its numbers or correct them. Yours will be listed here.'}
              </p>
            )}
            <Divider />
            <AddRow onClick={() => setCooking(true)}>New recipe</AddRow>
          </Card>
        </div>
      </div>

      {cooking && <RecipeSheet food={editing ?? undefined} onSave={save} onClose={done}>{reset}</RecipeSheet>}

      {editing && !cooking && (
        <Sheet title={editing.name} onClose={done}>
          <FoodForm food={editing} onSave={save} onCook={() => setCooking(true)}>{reset}</FoodForm>
        </Sheet>
      )}

      {confirmDelete && (
        <Confirm
          title={`Delete ${confirmDelete.name}?`}
          action="Delete"
          onConfirm={() => {
            deleteFood(confirmDelete.id)
            toast({ message: `${confirmDelete.name} deleted` })
            setConfirmDelete(null)
          }}
          onClose={() => setConfirmDelete(null)}
        >
          Days you already logged it keep their entries and macros: each one stored its own
          numbers at the time. You just won't find it in search any more.
        </Confirm>
      )}
    </>
  )
}
