import { Check, Plus, X } from 'lucide-react'
import { foodById, hasFoodPrefs, portionLabel } from '../lib/nutrition'
import type { Portion } from '../lib/types'
import { Pill } from './ui'

const TOGGLES = {
  add:    { label: 'Add', Icon: Plus },
  added:  { label: 'Take back', Icon: Check },
  remove: { label: 'Remove', Icon: X },
}

/** An amount of a food. Its text opens it, and the button adds it as it is or takes it out. */
export function EntryRow({ entry, toggle, onOpen, onToggle }: {
  entry: Portion
  toggle: keyof typeof TOGGLES
  onOpen: () => void
  onToggle: () => void
}) {
  const food = foodById(entry.foodId)
  const { label, Icon } = TOGGLES[toggle]
  return (
    <div className="flex items-center rounded-card hover:bg-panel-inset/60 transition-colors">
      <button onClick={onOpen} className="flex-1 min-w-0 px-2.5 py-2 text-left bg-transparent border-none cursor-pointer">
        <span className="flex items-center gap-2">
          <span className="font-sans text-[14px] text-text font-medium truncate">{entry.name}</span>
          {food?.needsReview
            ? <Pill color="warn">Check</Pill>
            : food && (food.source === 'custom' || hasFoodPrefs(food.id)) && <Pill>Yours</Pill>}
        </span>
        <span className="font-mono text-[11px] text-text-dim block mt-0.5 truncate">
          {[food?.brand, portionLabel(entry, food), `${Math.round(entry.macros.kcal)} kcal`].filter(Boolean).join(' · ')}
        </span>
      </button>
      <button
        onClick={onToggle}
        // Leaves the search field in focus, so the keyboard stays for the next food.
        onMouseDown={e => e.preventDefault()}
        aria-pressed={toggle === 'remove' ? undefined : toggle === 'added'}
        aria-label={`${label} ${entry.name}`}
        className="w-12 h-12 flex items-center justify-center shrink-0 bg-transparent border-none cursor-pointer"
      >
        <span className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
          toggle === 'added' ? 'bg-accent border-accent text-accent-text' : 'border-[var(--color-panel-border)] bg-panel-inset text-text-dim'
        }`}>
          <Icon size={14} strokeWidth={2} />
        </span>
      </button>
    </div>
  )
}
