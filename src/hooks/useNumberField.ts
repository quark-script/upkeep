import { useEffect, useState, type ChangeEvent, type FocusEvent } from 'react'
import { toNumber } from '../lib/text'

/**
 * What an `<input>` needs to edit a number. It's typed as text, so it can be
 * blank on the way to another number and take a comma for decimals.
 */
export function useNumberField(value: number, onChange: (n: number) => void) {
  const [text, setText] = useState(String(value))

  useEffect(() => setText(String(value)), [value])

  return {
    inputMode: 'decimal' as const,
    value: text,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setText(e.target.value)
      const n = toNumber(e.target.value)
      if (n !== null) onChange(n)
    },
    onFocus: (e: FocusEvent<HTMLInputElement>) => e.target.select(),
    // Never leave a blank or half-typed number on show while another one is saved.
    onBlur: () => setText(String(value)),
  }
}
