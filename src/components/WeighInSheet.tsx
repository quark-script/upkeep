import { useState } from 'react'
import { format } from 'date-fns'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { parseKey } from '../lib/date'
import { useLogDate } from '../lib/dateContext'
import { byDate, putEntry, reading, withReadings } from '../lib/measurements'
import { KEYS } from '../lib/storage'
import { signed, toNumber } from '../lib/text'
import type { MeasurementEntry } from '../lib/types'
import { Sheet, SheetBody, SheetFooter } from './Sheet'
import { Btn, Field, fieldClass } from './ui'

/** Today's weight in one field, as it's worth logging most mornings. The rest is on the Progress screen. */
export function WeighInSheet({ onClose }: { onClose: () => void }) {
  const { today } = useLogDate()
  const [ms, setMs] = useLocalStorage<MeasurementEntry[]>(KEYS.MEASUREMENTS, [])
  const saved = ms.find(m => m.date === today)
  const last = byDate(ms).filter(m => m.date < today && reading(m, 'weight')).at(-1)

  const [typed, setTyped] = useState(String((saved && reading(saved, 'weight')) ?? ''))
  const weight = toNumber(typed)
  const before = last && reading(last, 'weight')!
  const moved = weight && before ? weight - before : null
  const odd = moved !== null && Math.abs(moved) > before! / 10

  return (
    <Sheet title="Weigh in" onClose={onClose}>
      <form
        className="contents"
        onSubmit={e => {
          e.preventDefault()
          if (weight && setMs(prev => putEntry(prev, withReadings(today, { weight }, saved)))) onClose()
        }}
      >
        <SheetBody>
          <Field label="Weight today · kg">
            <input
              data-autofocus
              inputMode="decimal"
              value={typed}
              onChange={e => setTyped(e.target.value.replace(/[^\d.,]/g, ''))}
              onFocus={e => e.target.select()}
              placeholder={before?.toString() ?? '–'}
              className={fieldClass}
            />
          </Field>
          <p className={`font-sans text-[12px] leading-[17px] ${odd ? 'text-warn' : 'text-text-dim'}`}>
            {moved === null
              ? 'Best done most mornings, before you eat or drink.'
              : `${signed(moved)} kg since ${format(parseKey(last!.date), 'EEE d MMM')}.${odd ? ' Is that right?' : ''}`}
          </p>
        </SheetBody>
        <SheetFooter>
          <Btn type="submit" className="flex-1" disabled={!weight}>Save</Btn>
        </SheetFooter>
      </form>
    </Sheet>
  )
}
