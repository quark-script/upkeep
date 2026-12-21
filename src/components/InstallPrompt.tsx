import { useSyncExternalStore } from 'react'
import { Download, X } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'

interface InstallEvent extends Event {
  prompt: () => Promise<void>
}

// Chrome offers to install once, soon after the app loads, and not at all when it's
// already installed. The offer is kept here from the start, because this is only
// drawn on Today: opening the app anywhere else used to lose it.
let offer: InstallEvent | null = null
let redraw = () => {}

function setOffer(next: InstallEvent | null) {
  offer = next
  redraw()
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  setOffer(e as InstallEvent)
})
window.addEventListener('appinstalled', () => setOffer(null))

function subscribe(listener: () => void) {
  redraw = listener
  return () => { redraw = () => {} }
}

export function InstallPrompt() {
  const install = useSyncExternalStore(subscribe, () => offer)
  const [dismissed, setDismissed] = useLocalStorage(KEYS.INSTALL_DISMISSED, 0)

  if (!install || dismissed) return null

  return (
    <div className="bg-panel border border-[var(--color-panel-border)] rounded-card-lg shadow-card flex items-center gap-3 px-4 py-3.5">
      <div className="w-9 h-9 rounded-[10px] bg-[var(--color-accent-soft)] flex items-center justify-center shrink-0">
        <Download size={16} strokeWidth={1.7} className="text-accent" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-sans text-[13px] text-text font-medium">Install Upkeep</p>
        <p className="font-sans text-[12px] text-text-dim leading-[17px] mt-0.5">
          Add it to your home screen: full screen, works offline.
        </p>
      </div>
      <button
        onClick={() => { void install.prompt(); setOffer(null) }}
        className="shrink-0 px-3.5 py-2 rounded-card bg-accent text-accent-text font-sans text-[11px] font-semibold uppercase tracking-[0.06em] border-none cursor-pointer"
      >
        Install
      </button>
      <button
        onClick={() => setDismissed(1)}
        aria-label="Dismiss"
        className="relative after:absolute after:-inset-2.5 shrink-0 w-6 h-6 flex items-center justify-center bg-transparent border-none cursor-pointer text-text-faint"
      >
        <X size={13} strokeWidth={2} />
      </button>
    </div>
  )
}
