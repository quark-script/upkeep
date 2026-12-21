import { useState } from 'react'
import { Plus } from 'lucide-react'
import { resolveLibrary, searchLibrary, upsertCustom } from '../lib/library'
import type { Exercise, WorkoutType } from '../lib/types'
import { Pill, Btn, Field, SearchField, fieldClass } from './ui'
import { Sheet } from './Sheet'

interface Props {
  type: WorkoutType
  /** Ids already on the screen, left out of the list. */
  present: Set<string>
  title?: string
  /** `wasExisting` distinguishes "found your lift" from "created a new one". */
  onPick: (ex: Exercise, wasExisting: boolean) => void
  onClose: () => void
}

export function ExercisePicker({ type, present, title = 'Add exercise', onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [addingCustom, setAddingCustom] = useState(false)
  const [newExName, setNewExName] = useState('')

  const handleAddCustom = () => {
    const name = newExName.trim()
    if (!name) return
    // Snapshot first: upsertCustom silently returns an existing lift when the
    // name (or one of its aliases) is already known, and the caller needs to be
    // able to say so instead of appearing to do nothing.
    const beforeIds = new Set(resolveLibrary().map(e => e.id))
    const ex = upsertCustom(name)
    onPick(ex, beforeIds.has(ex.id))
  }

  const list = searchLibrary(query, type).filter(e => !present.has(e.id))

  return (
    <Sheet title={title} onClose={onClose}>
      {addingCustom ? (
        <form
          onSubmit={e => { e.preventDefault(); handleAddCustom() }}
          className="px-5 pb-7 flex flex-col gap-3"
        >
          <Field label="Custom exercise name">
            <input
              autoFocus
              value={newExName}
              onChange={e => setNewExName(e.target.value)}
              placeholder="e.g. Cable Pullover"
              className={fieldClass}
            />
          </Field>
          <p className="font-sans text-[12px] text-text-faint leading-[17px]">
            Saved to your library. It'll be searchable next time, and its history stays with it.
          </p>
          <div className="flex gap-2">
            <Btn variant="secondary" onClick={() => setAddingCustom(false)} className="flex-1">Back</Btn>
            <Btn type="submit" disabled={!newExName.trim()} className="flex-1">Add</Btn>
          </div>
        </form>
      ) : (
        <>
          <div className="px-5 pb-3">
            <SearchField data-autofocus value={query} onChange={setQuery} placeholder="Search exercises…" />
          </div>

          <div className="overflow-y-auto px-3 pb-3 flex-1">
            {list.length === 0 ? (
              <p className="text-center font-sans text-[13px] text-text-dim py-8">
                No matches. Add it as a custom exercise below.
              </p>
            ) : (
              list.map(ex => (
                <button
                  key={ex.id}
                  onClick={() => onPick(ex, true)}
                  className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-card text-left bg-transparent border-none cursor-pointer hover:bg-panel-inset transition-colors"
                >
                  <Plus size={14} strokeWidth={2} className="text-text-faint shrink-0" />
                  <span className="flex-1 min-w-0 font-sans text-[14px] text-text font-medium truncate">{ex.name}</span>
                  {ex.custom
                    ? <Pill color="dim">YOURS</Pill>
                    : !ex.day.includes(type) && ex.day[0] && <Pill color="dim">{ex.day[0]}</Pill>}
                  <span className="font-mono text-[10px] text-text-dim tracking-[0.04em] shrink-0">{ex.defaultReps}</span>
                </button>
              ))
            )}
          </div>

          <button
            onClick={() => { setAddingCustom(true); setNewExName(query) }}
            className="flex items-center justify-center gap-2 px-5 pt-4 pb-7 border-t border-[var(--color-divider)] bg-transparent border-x-0 border-b-0 font-sans text-[12px] text-text-dim uppercase tracking-[0.06em] font-medium cursor-pointer"
          >
            <Plus size={13} strokeWidth={1.8} /> Custom exercise
          </button>
        </>
      )}
    </Sheet>
  )
}
