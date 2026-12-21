import { useState, useSyncExternalStore } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Sidebar, BottomBar } from './components/Navigation'
import ErrorScreen from './components/ErrorScreen'
import Today from './routes/Today'
import Workout from './routes/Workout'
import Progress from './routes/Progress'
import Daily from './routes/Daily'
import History from './routes/History'
import Settings from './routes/Settings'
import ExerciseSettings from './routes/ExerciseSettings'
import NutritionSettings from './routes/NutritionSettings'
import Onboarding from './routes/Onboarding'
import { useLocalStorage } from './hooks/useLocalStorage'
import { KEYS, outsideChanges, subscribe } from './lib/storage'
import { LogDateProvider } from './lib/dateContext'
import { ToastProvider } from './lib/toast'
import type { Profile } from './lib/types'

export default function App() {
  const [profile] = useLocalStorage<Profile | null>(KEYS.PROFILE, null)
  const [boarded, setBoarded] = useState(false)
  // Rebuilds the open screen when a sync or another tab changes the data under it.
  // One that failed also goes away when another is opened.
  const outside = useSyncExternalStore(subscribe, outsideChanges)
  const { pathname } = useLocation()

  // Onboarding replaces the app rather than covering it, so the screens mount
  // after it and read the name it saved.
  if (!profile && !boarded) return <Onboarding onComplete={() => setBoarded(true)} />

  return (
    <LogDateProvider>
      <ToastProvider>
        <div className="flex h-full overflow-hidden bg-vault text-text pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          <Sidebar />

          <main className="flex-1 overflow-y-auto pb-36 md:pb-0">
            <div className="max-w-[720px] mx-auto px-4 md:px-8">
              <ErrorScreen key={`${pathname} ${outside}`}>
                <Routes>
                  <Route path="/today"    element={<Today />} />
                  <Route path="/workout"  element={<Workout />} />
                  <Route path="/progress" element={<Progress />} />
                  <Route path="/daily"    element={<Daily />} />
                  <Route path="/history"  element={<History />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/settings/exercises" element={<ExerciseSettings />} />
                  <Route path="/settings/nutrition" element={<NutritionSettings />} />
                  <Route path="*" element={<Navigate to="/today" replace />} />
                </Routes>
              </ErrorScreen>
            </div>
          </main>

          <BottomBar />
        </div>
      </ToastProvider>
    </LogDateProvider>
  )
}
