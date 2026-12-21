import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft, AlertTriangle, Trash2,
} from 'lucide-react'
import {
  targets, setTargets, clearTargets, userFoods, resolveFoods, saveFood, deleteFood,
  clearFoodPrefs, hasFoodPrefs, searchFoods,
} from '../lib/nutrition'
import { toNumber } from '../lib/text'
import { useToast } from '../lib/toast'
import type { Food, MacroTargets } from '../lib/types'
import { PageTitle, Card, Btn, Pill, Divider, SearchField, SectionLabel } from '../components/ui'
import { FoodForm } from '../components/FoodForm'
import { Sheet, Confirm } from '../components/Sheet'

const TARGET_FIELDS: { key: keyof MacroTargets; label: string; unit: string }[] = [
  { key: 'kcal',    label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein',  unit: 'g' },
  { key: 'carbs',   label: 'Carbs',    unit: 'g' },
  { key: 'fat',     label: 'Fat',      unit: 'g' },
]

function TargetEditor({ saved, onSave, onClear }: {
  saved: MacroTargets | null
  onSave: (targets: MacroTargets) => void
  onClear: () => void
}) {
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
          Enter targets that fit your own plan. Upkeep will not estimate them for you.
        </p>
        <div className="flex flex-col gap-3.5">
          {TARGET_FIELDS.map(({ key, label, unit }) => (
            <label key={key} className="flex items-center gap-3">
              <span className="flex-1 font-sans text-[13.5px] text-text font-medium">{label}</span>
              <input
                inputMode="numeric"
                value={text(key)}
                onChange={e => setTyped(t => ({ ...t, [key]: e.target.value }))}
                placeholder="–"
                className="w-[92px] bg-panel-inset border border-[var(--color-panel-border)] rounded-card px-2.5 py-2 font-mono text-[16px] text-center text-text outline-none focus:border-accent placeholder:text-text-faint transition-colors"
              />
              <span className="font-mono text-[11px] text-text-faint uppercase w-[34px]">{unit}</span>
            </label>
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

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function NutritionSettings() {
  const navigate = useNavigate()
  const toast = useToast()
  const [version, setVersion] = useState(0)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Food | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Food | null>(null)

  const bump = () => setVersion(v => v + 1)
  const t = useMemo(() => targets(), [version])
  const mine = useMemo(() => userFoods(), [version])
  const all = useMemo(() => resolveFoods(), [version])
  const review = useMemo(() => resolveFoods().filter(f => f.needsReview), [version])

  // Every food is editable, seed included: a wrong per-100g value would
  // otherwise silently corrupt every total the app ever shows, with no way to
  // correct it. Yours first, since those are the ones people look for.
  const filtered = useMemo(() => {
    const q = query.trim()
    if (!q) return [...mine, ...all.filter(f => f.source !== 'custom')]
    const hits = searchFoods(q, 200)
    return [...hits.filter(f => f.source === 'custom'), ...hits.filter(f => f.source !== 'custom')]
  }, [mine, all, query, version])

  const put = (value: MacroTargets, message: string) => { setTargets(value); bump(); toast({ message }) }

  const clear = () => {
    clearTargets()
    bump()
    toast({
      message: 'Targets cleared',
      actionLabel: 'Undo',
      onAction: () => { if (t) put(t, 'Targets restored') },
    })
  }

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

        {/* ── Needs review ── */}
        {review.length > 0 && (
          <div>
            <SectionLabel>Needs review · {review.length}</SectionLabel>
            <Card noPad>
              {review.map((f, i) => (
                <div key={f.id}>
                  {i > 0 && <Divider />}
                  <button
                    onClick={() => setEditing(f)}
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

        {/* ── Your foods ── */}
        <div>
          <SectionLabel>Food library · {all.length}{mine.length > 0 ? ` · ${mine.length} yours` : ''}</SectionLabel>

          <SearchField value={query} onChange={setQuery} placeholder="Search foods…" className="bg-panel mb-2.5" />
          <Card noPad>
            {filtered.map((f, i) => (
              <div key={f.id}>
                {i > 0 && <Divider />}
                <div className="flex items-center gap-2 pr-3">
                  <button
                    onClick={() => setEditing(f)}
                    className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset/50 transition-colors"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="font-sans text-[13.5px] text-text font-medium block truncate">{f.name}</span>
                      <span className="font-mono text-[10.5px] text-text-dim block mt-0.5">
                        {f.per100.kcal} kcal · {f.per100.protein} g P per 100 g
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
            {filtered.length === 0 && (
              <p className="font-sans text-[13px] text-text-dim text-center py-5">No matches.</p>
            )}
          </Card>
        </div>
      </div>

      {editing && (
        <Sheet title={editing.name} onClose={() => setEditing(null)}>
          <FoodForm
            food={editing}
            onSave={food => {
              if (!saveFood(food)) return
              bump()
              setEditing(null)
              toast({ message: `${food.name} saved` })
            }}
          >
            {editing.source === 'seed' && hasFoodPrefs(editing.id) && (
              <Btn variant="secondary" onClick={() => { clearFoodPrefs(editing.id); bump(); setEditing(null) }}>
                Reset
              </Btn>
            )}
          </FoodForm>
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
            bump()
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
