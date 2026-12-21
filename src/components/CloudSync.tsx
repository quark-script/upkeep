import { useState, type FormEvent } from 'react'
import { Cloud, CloudOff, Download, LogOut } from 'lucide-react'
import { ActionRow, Btn, Card, SectionLabel, fieldClass } from './ui'
import { ago } from '../lib/date'
import { count } from '../lib/text'
import { useToast } from '../lib/toast'
import { requestSignInCode, verifySignInCode } from '../lib/supabase'
import { useSyncStatus, fetchCloudBackup, signOutCloud, type SyncStatus } from '../lib/sync'

const messageOf = (err: unknown) => err instanceof Error ? err.message : "That didn't work."

/**
 * Sign-in and status for the cloud replica.
 *
 * Restoring is handed back to Settings rather than done here, so the cloud copy
 * goes through the same confirm-then-restore path as a backup file.
 */
export default function CloudSync({ onRestore }: { onRestore: (name: string, text: string) => void }) {
  const status = useSyncStatus()
  return (
    <div>
      <SectionLabel>Cloud backup</SectionLabel>
      {!status.configured ? (
        <Card noPad>
          <ActionRow icon={CloudOff} label="Not set up" sub="This copy of Upkeep has no cloud. Backup files still work." />
        </Card>
      ) : status.signedIn ? (
        <SignedIn status={status} onRestore={onRestore} />
      ) : (
        <SignIn />
      )}
    </div>
  )
}

function SignedIn({ status, onRestore }: { status: SyncStatus; onRestore: (name: string, text: string) => void }) {
  const toast = useToast()
  const [working, setWorking] = useState(false)

  async function run(task: () => Promise<void>) {
    setWorking(true)
    try {
      await task()
    } catch (err) {
      toast({ message: messageOf(err) })
    } finally {
      setWorking(false)
    }
  }

  const state =
    status.error ? 'Sync failed, will retry'
    : status.busy ? 'Backing up…'
    : status.pending > 0 ? `${count(status.pending, 'change')} waiting`
    : status.lastPushAt ? `Backed up ${ago(status.lastPushAt)}`
    : 'Nothing backed up yet'

  return (
    <>
      <Card noPad className="divide-y divide-[var(--color-divider)]">
        <ActionRow icon={status.error ? CloudOff : Cloud} label={status.email ?? 'Signed in'} sub={state} />
        <ActionRow
          icon={Download}
          label="Restore from cloud"
          sub="Merge into what's here, or replace it"
          onClick={() => void run(async () => onRestore('cloud backup', await fetchCloudBackup()))}
          disabled={working}
        />
        <ActionRow
          icon={LogOut}
          label="Sign out"
          sub="Stops backing up this device"
          onClick={() => void run(async () => {
            await signOutCloud()
            toast({ message: 'Signed out. This device keeps its data.' })
          })}
          danger
          disabled={working}
        />
      </Card>
      {status.error && (
        <p className="font-sans text-[12px] text-warn leading-[17px] px-1 mt-2">{status.error}</p>
      )}
    </>
  )
}

/** Email first, then the code sent to it. A toast would sit behind a phone's keyboard, so messages stay in the card. */
function SignIn() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setWorking(true)
    setError('')
    try {
      if (sent) {
        await verifySignInCode(email, code)
      } else {
        await requestSignInCode(email)
        setSent(true)
      }
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setWorking(false)
    }
  }

  return (
    <Card>
      <form onSubmit={e => void handleSubmit(e)} className="flex flex-col gap-3">
        <p className="font-sans text-[13px] text-text-dim leading-[19px]">
          {sent ? (
            <>We sent a code to <span className="text-text break-words">{email}</span>.</>
          ) : (
            "Back up this device and keep your other devices in step. Then losing the phone or clearing the browser doesn't lose your log."
          )}
        </p>
        {sent ? (
          <input
            key="code"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Code"
            placeholder="6-digit code"
            value={code}
            onChange={e => setCode(e.target.value)}
            className={fieldClass}
          />
        ) : (
          <input
            key="email"
            type="email"
            autoComplete="email"
            aria-label="Email"
            placeholder="you@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className={fieldClass}
          />
        )}
        {error && <p role="alert" className="font-sans text-[12px] text-warn leading-[17px]">{error}</p>}
        <Btn type="submit" disabled={working || !(sent ? code : email).trim()} fullWidth>
          {sent ? (working ? 'Checking…' : 'Sign in') : (working ? 'Sending…' : 'Email me a code')}
        </Btn>
        {sent && (
          <button
            type="button"
            onClick={() => { setSent(false); setCode(''); setError('') }}
            className="py-1 font-sans text-[12px] text-text-dim cursor-pointer"
          >
            Change email or get a new code
          </button>
        )}
      </form>
    </Card>
  )
}
