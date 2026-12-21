import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from 'react'
import { currentDay } from './draft'
import { subscribe } from './storage'

// ─── Clock ───────────────────────────────────────────────────────────────────
// On a phone the app stays open for days, so nothing may read the clock once
// and keep it: "today" would go on meaning yesterday.

function onTick(listener: () => void): () => void {
  const timer = setInterval(listener, 30_000)
  document.addEventListener('visibilitychange', listener)
  const unsubscribe = subscribe(listener)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', listener)
    unsubscribe()
  }
}

/** A value read from the clock, kept up to date. */
export function useClock<T extends string | number | boolean>(read: () => T): T {
  return useSyncExternalStore(onTick, read)
}

// ─── Log date ────────────────────────────────────────────────────────────────

interface LogDateValue {
  today: string                      // yyyy-MM-dd, the day being lived
  activeDate: string                 // the day being logged/viewed
  setActiveDate: (d: string) => void
  isToday: boolean
}

const LogDateContext = createContext<LogDateValue | null>(null)

export function LogDateProvider({ children }: { children: ReactNode }) {
  const today = useClock(currentDay)
  // A picked day lasts until the day changes or the app restarts, then it's
  // today again. Otherwise the next morning's log lands on the day before.
  const [picked, setPicked] = useState({ date: today, on: today })
  const activeDate = picked.on === today ? picked.date : today
  const setActiveDate = useCallback((date: string) => setPicked({ date, on: currentDay() }), [])

  return (
    <LogDateContext.Provider value={{ today, activeDate, setActiveDate, isToday: activeDate === today }}>
      {children}
    </LogDateContext.Provider>
  )
}

export function useLogDate(): LogDateValue {
  const v = useContext(LogDateContext)
  if (!v) throw new Error('useLogDate must be used within LogDateProvider')
  return v
}
