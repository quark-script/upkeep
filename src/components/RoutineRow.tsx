import type { ReactNode } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'

/** A medicine or a skincare step: tap to tick it off, the pencil to change it. */
export function RoutineRow({ place, name, dose, detail, due, ticked, onTick, onEdit }: {
  /** Its number, where the order matters. */
  place?: number
  name: string
  dose?: string
  detail: string
  due: boolean
  ticked: boolean
  onTick: () => void
  onEdit: () => void
}) {
  return (
    <div className="flex items-center gap-3 px-[18px]">
      <button
        role="checkbox"
        aria-checked={ticked}
        onClick={onTick}
        className="flex-1 min-w-0 flex items-center gap-3 py-3.5 text-left bg-transparent border-none cursor-pointer"
      >
        {place && <span className="font-mono text-[11px] text-text-faint w-[14px] shrink-0">{place}</span>}
        <span
          className={[
            'w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0 transition-colors',
            ticked ? 'bg-accent' : `border border-text-faint ${due ? '' : 'border-dashed'}`,
          ].join(' ')}
        >
          {ticked && <Check size={13} strokeWidth={2.4} className="text-accent-text" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-1.5">
            <span className={`font-sans text-[14px] font-medium truncate ${ticked ? 'text-text-dim line-through decoration-text-faint' : due ? 'text-text' : 'text-text-dim'}`}>
              {name}
            </span>
            {dose && <span className="font-mono text-[11px] text-accent shrink-0">{dose}</span>}
          </span>
          <span className="block font-mono text-[11px] text-text-dim tracking-[0.03em] mt-0.5 truncate">{detail}</span>
        </span>
      </button>
      <button
        onClick={onEdit}
        aria-label={`Edit ${name}`}
        className="relative after:absolute after:-inset-2 w-7 h-7 flex items-center justify-center bg-transparent border-none cursor-pointer text-text-faint hover:text-text transition-colors shrink-0"
      >
        <Pencil size={13} strokeWidth={1.8} />
      </button>
    </div>
  )
}

/** The line at the end of a list that adds to it. */
export function AddRow({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="w-full py-3 px-[18px] bg-transparent flex items-center justify-center gap-2 text-text-dim font-sans text-[12px] uppercase tracking-[0.08em] font-medium cursor-pointer hover:text-text transition-colors"
    >
      <Plus size={12} strokeWidth={1.8} /> {children}
    </button>
  )
}
