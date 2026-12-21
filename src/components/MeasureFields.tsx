import type { MeasureKey } from '../lib/measurements'
import { Field, fieldClass } from './ui'

/** A row of number fields, for first-run setup and the Progress screen. */
export function MeasureFields({ title, fields, text, onType, hint }: {
  title: string
  fields: { key: MeasureKey; label: string }[]
  text: (key: MeasureKey) => string
  onType: (key: MeasureKey, text: string) => void
  /** Shown faintly while a field is blank. */
  hint?: (key: MeasureKey) => string | undefined
}) {
  return (
    <div>
      <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em] mb-3">{title}</p>
      <div className="grid grid-cols-3 gap-2.5">
        {fields.map(({ key, label }) => (
          <Field key={key} label={label}>
            <input
              inputMode="decimal"
              value={text(key)}
              onChange={e => onType(key, e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder={hint?.(key) ?? '–'}
              className={fieldClass}
            />
          </Field>
        ))}
      </div>
    </div>
  )
}
