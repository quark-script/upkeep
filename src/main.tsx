import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { inject } from '@vercel/analytics'
import App from './App'
import ErrorScreen from './components/ErrorScreen'
import { migrateLegacyKeys, watchOtherTabs } from './lib/storage'
import { runMigrations } from './lib/migrations'
import { startSync } from './lib/sync'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/inter-tight'
import '@fontsource-variable/jetbrains-mono'
import './index.css'

// Both must run before any component reads storage, and in this order:
// the rename decides whether a key already exists under the current prefix, and
// the data migrations then read those renamed keys.
migrateLegacyKeys()
runMigrations()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorScreen>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorScreen>
  </React.StrictMode>
)

watchOtherTabs()

// Starts after the local data is in its final shape, and does nothing until
// signed in. The app never waits for it.
void startSync()

// Counts page views on a copy that Vercel builds, if its project has Web Analytics
// on. It sees which screen is open, never what you log.
if (import.meta.env.VITE_VERCEL_ENV) inject()
