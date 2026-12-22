import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Btn } from './ui'

// The browser's own dialog keeps focus inside, closes on Escape and on
// Android's back gesture, and hands focus back afterwards. React's `autoFocus`
// runs before the dialog is showing, so mark the field with `data-autofocus`.
function Dialog({ labelledBy, onClose, className, children }: {
  labelledBy: string
  onClose: () => void
  className: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    // A phone's keyboard covers the bottom of the page without resizing it, so
    // the dialog keeps to the part that can be seen.
    const view = window.visualViewport
    const fit = () => {
      if (!view || view.scale > 1) return   // zoomed in, which is no keyboard
      el.style.top = `${view.offsetTop}px`
      el.style.height = `${view.height}px`
      if (el.contains(document.activeElement)) document.activeElement!.scrollIntoView({ block: 'nearest' })
    }
    fit()
    view?.addEventListener('resize', fit)
    view?.addEventListener('scroll', fit)
    return () => {
      view?.removeEventListener('resize', fit)
      view?.removeEventListener('scroll', fit)
      el.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={e => { e.preventDefault(); onClose() }}
      className={`fixed inset-0 m-0 p-0 w-full h-full max-w-none max-h-none bg-transparent backdrop:bg-transparent text-text open:flex justify-center ${className}`}
    >
      <div className="absolute inset-0 bg-bg/80 backdrop-blur-sm" onClick={onClose} />
      {children}
    </dialog>
  )
}

// ─── Sheet ───────────────────────────────────────────────────────────────────
// Slides up from the bottom on a phone, sits in the middle on a wider screen.

export function Sheet({ title, kicker, tall, onClose, children }: {
  title: string
  kicker?: string
  /** As high as it goes, so a search field stays put while the results change. */
  tall?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <Dialog labelledBy={id} onClose={onClose} className="items-end md:items-center">
      <div className={`relative w-full max-w-md ${tall ? 'h-[86%]' : 'max-h-[86%]'} flex flex-col bg-panel border border-[var(--color-panel-border)] rounded-t-[24px] md:rounded-card-lg shadow-card pb-[max(12px,env(safe-area-inset-bottom))] md:pb-0`}>
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 shrink-0">
          <div className="min-w-0">
            {kicker && (
              <p className="font-mono text-[10px] text-text-dim uppercase tracking-[0.12em] mb-0.5">{kicker}</p>
            )}
            <h2 id={id} className="font-serif text-[18px] font-medium text-text tracking-[-0.02em]">{title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="relative after:absolute after:-inset-2 w-7 h-7 flex items-center justify-center rounded-full bg-panel-inset border border-[var(--color-panel-border)] cursor-pointer shrink-0"
          >
            <X size={13} strokeWidth={2} className="text-text-dim" />
          </button>
        </div>
        {children}
      </div>
    </Dialog>
  )
}

/** The scrolling part of a sheet. */
export function SheetBody({ children }: { children: ReactNode }) {
  return <div className="overflow-y-auto flex-1 px-5 pb-4 flex flex-col gap-4">{children}</div>
}

/** The buttons under it, always in view. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return <div className="px-5 pt-3 pb-4 shrink-0 border-t border-[var(--color-divider)] flex gap-2">{children}</div>
}

// ─── Confirm ─────────────────────────────────────────────────────────────────

export function Confirm({ title, action, cancel = 'Cancel', onConfirm, onClose, children }: {
  title: string
  action: string
  cancel?: string
  onConfirm: () => void
  onClose: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <Dialog labelledBy={id} onClose={onClose} className="items-center px-5">
      <div className="relative w-full max-w-sm bg-panel border border-[var(--color-panel-border)] rounded-card-lg shadow-card p-5">
        <h2 id={id} className="font-serif text-[19px] font-medium text-text tracking-[-0.02em]">{title}</h2>
        <div className="font-sans text-[13px] text-text-dim leading-[18px] mt-2">{children}</div>
        <div className="flex gap-2 mt-5">
          <Btn variant="secondary" onClick={onClose} className="flex-1">{cancel}</Btn>
          <Btn onClick={onConfirm} className="flex-1">{action}</Btn>
        </div>
      </div>
    </Dialog>
  )
}
