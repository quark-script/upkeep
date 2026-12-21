import { useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'
import { todayKey } from '../lib/date'
import { BODY_FIELDS, TAPE_FIELDS, withReadings, type MeasureKey } from '../lib/measurements'
import { toNumber } from '../lib/text'
import { Btn } from '../components/ui'
import { MeasureFields } from '../components/MeasureFields'
import { initializeNewUserTracking } from '../lib/onboarding'
import type { Profile, MeasurementEntry } from '../lib/types'

// ─── Steps ────────────────────────────────────────────────────────────────────

type Step = 'name' | 'baseline'

// ─── Step 1: Name ────────────────────────────────────────────────────────────

function NameStep({ onNext }: { onNext: (name: string) => void }) {
  const [name, setName] = useState('')
  const valid = name.trim().length > 0

  return (
    <div className="flex flex-col flex-1 justify-between">
      <div>
        <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em] mb-3">Step 1 of 2</p>
        <h1 className="font-serif text-[36px] leading-[40px] font-medium text-text tracking-[-0.05em] mb-2">
          What's your name?
        </h1>
        <p className="font-sans text-[14px] text-text-dim leading-[21px] mb-8">
          Everything you log stays on this device. Upkeep just needs a name to greet you by.
        </p>

        <input
          type="text"
          value={name}
          autoFocus
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && valid && onNext(name.trim())}
          placeholder="Your first name"
          className="w-full bg-panel-inset border border-[var(--color-panel-border)] rounded-card px-4 py-3.5 font-serif text-[22px] text-text outline-none placeholder:text-text-faint focus:border-accent transition-colors"
        />
      </div>

      <Btn fullWidth disabled={!valid} onClick={() => onNext(name.trim())}>
        Continue
      </Btn>
    </div>
  )
}

// ─── Step 2: Baseline ────────────────────────────────────────────────────────

const BASELINE_TAPE = TAPE_FIELDS.filter(f => ['chest', 'waist', 'thigh'].includes(f.key))

function BaselineStep({ name, onDone }: { name: string; onDone: (m: MeasurementEntry | null) => void }) {
  const [typed, setTyped] = useState<Partial<Record<MeasureKey, string>>>({})
  const values = Object.fromEntries(Object.entries(typed).map(([key, text]) => [key, toNumber(text) ?? 0]))
  const measured = Object.values(values).some(v => v > 0)
  const fields = {
    text: (key: MeasureKey) => typed[key] ?? '',
    onType: (key: MeasureKey, text: string) => setTyped(t => ({ ...t, [key]: text })),
  }

  return (
    <div className="flex flex-col flex-1 justify-between gap-6">
      <div>
        <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em] mb-3">Step 2 of 2</p>
        <h1 className="font-serif text-[36px] leading-[40px] font-medium text-text tracking-[-0.05em] mb-2">
          Starting point,<br />{name}.
        </h1>
        <p className="font-sans text-[14px] text-text-dim leading-[21px] mb-6">
          Log what you know. Leave the rest blank and add it later.
        </p>

        <div className="flex flex-col gap-5">
          <MeasureFields title="Body" fields={BODY_FIELDS} {...fields} />
          <MeasureFields title="Tape · inches" fields={BASELINE_TAPE} {...fields} />
        </div>
      </div>

      <Btn fullWidth onClick={() => onDone(measured ? withReadings(todayKey(), values) : null)}>
        {measured ? 'Save and start' : 'Skip for now'}
      </Btn>
    </div>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────

interface OnboardingProps {
  onComplete: () => void
}

export default function Onboarding({ onComplete }: OnboardingProps) {
  const [, setProfile]      = useLocalStorage<Profile | null>(KEYS.PROFILE, null)
  const [, setMeasurements] = useLocalStorage<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])

  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')

  function handleName(n: string) {
    setName(n)
    setStep('baseline')
  }

  function handleDone(measurement: MeasurementEntry | null) {
    initializeNewUserTracking()
    setProfile({ name })
    if (measurement) {
      setMeasurements([measurement])
    }
    onComplete()
  }

  return (
    <div className="fixed inset-0 z-[100] bg-vault flex flex-col">
      <div className="flex-1 max-w-[480px] mx-auto w-full px-6 pt-16 pb-10 flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-12">
          <div className="w-9 h-9 rounded-[10px] bg-accent flex items-center justify-center shrink-0">
            <span className="font-mono font-bold text-sm text-accent-text leading-none">UK</span>
          </div>
          <span className="font-serif text-xl text-text tracking-tight">Upkeep</span>
        </div>

        {step === 'name'     && <NameStep     onNext={handleName} />}
        {step === 'baseline' && <BaselineStep name={name} onDone={handleDone} />}
      </div>
    </div>
  )
}
