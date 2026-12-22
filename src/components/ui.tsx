import React from 'react'
import { ChevronRight, Plus, Search, X, type LucideIcon } from 'lucide-react'

// ─── Card ──────────────────────────────────────────────────────────────────

interface CardProps {
  children: React.ReactNode
  className?: string
  warnBorder?: boolean
  noPad?: boolean
  onClick?: () => void
}

export function Card({ children, className = '', warnBorder, noPad, onClick }: CardProps) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      className={[
        'bg-panel rounded-card-lg shadow-card',
        'border border-[var(--color-panel-border)]',
        noPad ? '' : 'p-4',
        warnBorder ? 'border-l-[3px] border-l-warn' : '',
        onClick ? 'cursor-pointer w-full text-left' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </Tag>
  )
}

// ─── CardHeader ────────────────────────────────────────────────────────────

/** An icon, a small label and a headline, with room for something on the right. */
export function CardHeader({ icon: Icon, label, title, children }: {
  icon: LucideIcon
  label: string
  title: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="px-[18px] pt-[18px] pb-3.5 flex items-center gap-3.5">
      <div className="w-10 h-10 rounded-card bg-panel-inset border border-[var(--color-panel-border)] flex items-center justify-center shrink-0">
        <Icon size={18} strokeWidth={1.6} className="text-text" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.12em]">{label}</p>
        <p className="font-serif text-[22px] text-text font-medium tracking-[-0.03em] mt-0.5">{title}</p>
      </div>
      {children}
    </div>
  )
}

// ─── Pill ──────────────────────────────────────────────────────────────────

type PillColor = 'accent' | 'success' | 'warn' | 'danger' | 'dim'

const PILL_COLORS: Record<PillColor, string> = {
  dim:     'bg-transparent border-[var(--color-panel-border)] text-text-dim',
  accent:  'bg-[var(--color-accent-soft)] border-accent text-accent',
  success: 'bg-transparent border-success text-success',
  warn:    'bg-transparent border-warn text-warn',
  danger:  'bg-transparent border-danger text-danger',
}

interface PillProps {
  children: React.ReactNode
  color?: PillColor
  className?: string
}

export function Pill({ children, color = 'dim', className = '' }: PillProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-[3px] rounded-pill border font-mono text-[10px] uppercase tracking-[0.04em] font-medium ${PILL_COLORS[color]} ${className}`}
    >
      {children}
    </span>
  )
}

// ─── Btn ───────────────────────────────────────────────────────────────────

interface BtnProps {
  children: React.ReactNode
  variant?: 'primary' | 'secondary'
  onClick?: () => void
  disabled?: boolean
  className?: string
  type?: 'button' | 'submit'
  fullWidth?: boolean
}

export function Btn({ children, variant = 'primary', onClick, disabled, className = '', type = 'button', fullWidth }: BtnProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={[
        'flex items-center justify-center gap-2 px-[18px] py-3.5 rounded-card',
        'font-sans font-semibold text-[13px] uppercase tracking-[0.04em]',
        'transition-all active:scale-[0.98]',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        variant === 'primary'
          ? 'bg-accent text-accent-text border-none'
          : 'bg-transparent text-text border border-[var(--color-panel-border)]',
        fullWidth ? 'w-full' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  )
}

// ─── Chip ──────────────────────────────────────────────────────────────────

/** A small choice among others, or with `on` left out something to add. */
export function Chip({ on, onClick, className = 'px-3', children }: {
  on?: boolean
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`${className} py-2.5 rounded-pill border font-mono text-[12px] tracking-[0.02em] font-medium cursor-pointer transition-colors ${
        on ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
           : 'bg-transparent border-[var(--color-panel-border)] text-text-dim'
      }`}
    >
      {children}
    </button>
  )
}

// ─── ActionRow ─────────────────────────────────────────────────────────────

/** A line in a list of settings. Without `onClick` it only says something. */
export function ActionRow({ icon: Icon, label, sub, onClick, danger, disabled }: {
  icon: LucideIcon
  label: string
  sub: string
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
}) {
  const row = 'w-full flex items-center gap-3.5 px-4 py-3.5 text-left'
  const content = (
    <>
      <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${danger ? 'bg-danger/10' : 'bg-panel-inset'}`}>
        <Icon size={16} strokeWidth={1.6} className={danger ? 'text-danger' : 'text-text-dim'} />
      </span>
      <span className="flex-1 min-w-0">
        <span className={`block truncate font-sans text-[14px] font-medium ${danger ? 'text-danger' : 'text-text'}`}>{label}</span>
        <span className="block font-mono text-[11px] text-text-dim mt-0.5 tracking-[0.02em]">{sub}</span>
      </span>
    </>
  )
  if (!onClick) return <div className={row}>{content}</div>
  return (
    <button onClick={onClick} disabled={disabled} className={`${row} first:rounded-t-card-lg last:rounded-b-card-lg cursor-pointer transition-colors hover:bg-panel-inset/50 disabled:opacity-50`}>
      {content}
      <ChevronRight size={14} strokeWidth={1.6} className="text-text-faint shrink-0" />
    </button>
  )
}

// ─── AddRow ────────────────────────────────────────────────────────────────

/** The line at the end of a list that adds to it. */
export function AddRow({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="w-full py-3 px-[18px] bg-transparent flex items-center justify-center gap-2 text-text-dim font-sans text-[12px] uppercase tracking-[0.08em] font-medium cursor-pointer hover:text-text transition-colors"
    >
      <Plus size={12} strokeWidth={1.8} /> {children}
    </button>
  )
}

// ─── Tabs ──────────────────────────────────────────────────────────────────

/** A row of choices with one of them on. */
export function Tabs<T extends string>({ options, value, onChange }: {
  options: { key: T; label: string }[]
  value: T | undefined
  onChange: (key: T) => void
}) {
  return (
    <div className="flex gap-1.5">
      {options.map(({ key, label }) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          aria-pressed={key === value}
          className={[
            'flex-auto px-1.5 py-2 rounded-card border font-sans text-[11px] font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors',
            key === value
              ? 'bg-[var(--color-accent-soft)] border-accent text-accent'
              : 'bg-panel-inset border-[var(--color-panel-border)] text-text-dim',
          ].join(' ')}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ─── Field ─────────────────────────────────────────────────────────────────

// 16px text, because an iPhone zooms the page into any smaller field.
export const fieldClass =
  'min-w-0 bg-panel-inset border border-[var(--color-panel-border)] rounded-card px-3.5 py-2.5 font-sans text-[16px] text-text outline-none focus:border-accent placeholder:text-text-faint transition-colors'

/** The label wraps its field, so tapping one focuses the other. */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col justify-end gap-1.5 min-w-0">
      <span className="font-mono text-[11px] text-text-dim uppercase tracking-[0.08em]">{label}</span>
      {children}
    </label>
  )
}

// ─── SearchField ───────────────────────────────────────────────────────────

export function SearchField({ value, onChange, placeholder, className = 'bg-panel-inset', ...rest }: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  className?: string
  'data-autofocus'?: boolean
}) {
  return (
    <div className={`flex items-center gap-2 border border-[var(--color-panel-border)] rounded-card px-3 py-2.5 ${className}`}>
      <Search size={15} strokeWidth={1.8} className="text-text-faint shrink-0" />
      <input
        {...rest}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder.replace('…', '')}
        className="flex-1 min-w-0 bg-transparent border-none outline-none font-sans text-[16px] leading-[20px] text-text placeholder:text-text-faint"
      />
      {value && (
        <button
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="relative after:absolute after:-inset-3 w-5 h-5 flex items-center justify-center rounded-full bg-transparent border-none cursor-pointer text-text-faint shrink-0"
        >
          <X size={12} strokeWidth={2} />
        </button>
      )}
    </div>
  )
}

// ─── Stat ──────────────────────────────────────────────────────────────────

interface StatProps {
  label: React.ReactNode
  value: string | number
  unit?: string
  accent?: boolean
}

export function Stat({ label, value, unit, accent }: StatProps) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span className="font-sans text-[11px] uppercase tracking-[0.08em] text-text-dim">
        {label}
      </span>
      <span className={`font-mono text-[30px] leading-[32px] font-medium tracking-[-0.04em] flex items-baseline gap-1 ${accent ? 'text-accent' : 'text-text'}`}>
        {value}
        {unit && (
          <span className="font-sans text-[11px] font-normal uppercase tracking-[0.04em] text-text-dim">
            {unit}
          </span>
        )}
      </span>
    </div>
  )
}

// ─── Meter ─────────────────────────────────────────────────────────────────

/** A number, how far it is towards a target, and a thin bar for that. */
export function Meter({ label, value, target, unit = '' }: {
  label: string
  value: number
  target: number | null
  unit?: string
}) {
  return (
    <div>
      <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.06em]">{label}</p>
      <p className="font-mono text-[17px] text-text font-medium tracking-[-0.02em] mt-0.5 whitespace-nowrap">
        {value}{target !== null && <span className="text-[11px] text-text-dim">/{target}{unit}</span>}
      </p>
      <div className="h-[3px] rounded-pill bg-panel-inset overflow-hidden mt-1.5">
        <div
          className={`h-full ${target !== null && value >= target ? 'bg-success' : 'bg-accent'}`}
          style={{ width: `${target ? Math.min(100, (value / target) * 100) : 0}%` }}
        />
      </div>
    </div>
  )
}

// ─── Lines in charts ───────────────────────────────────────────────────────

/**
 * A line over the svg around it, from its lowest value at the bottom to its highest at the top,
 * with the last point marked. `x` is in percent, so it fits any width.
 */
export function TrendLine({ points, filled, least = 0 }: {
  points: { x: number; value: number }[]
  filled?: boolean
  /** The least it spans from bottom to top, so that next to nothing doesn't look like a lot. */
  least?: number
}) {
  if (points.length === 0) return null
  const min = Math.min(...points.map(p => p.value)), max = Math.max(...points.map(p => p.value))
  const span = Math.max(max - min, least)
  const low = (min + max - span) / 2
  const at = points.map(p => [p.x, span ? (1 - (p.value - low) / span) * 100 : 50])
  const line = `M${at.join(' L')}`
  return (
    <>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="overflow-visible">
        {filled && <path d={`${line} V100 H0 Z`} fill="currentColor" opacity={0.1} />}
        <path
          d={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <circle cx={`${at.at(-1)![0]}%`} cy={`${at.at(-1)![1]}%`} r={3} fill="currentColor" />
    </>
  )
}

/** A small line, oldest to newest. */
export function Sparkline({ data, color = '#B0413E' }: { data: number[]; color?: string }) {
  if (data.length < 2) return null
  return (
    <svg className="block w-full h-12 my-1 overflow-visible" style={{ color }} aria-hidden>
      <TrendLine points={data.map((value, i) => ({ x: (i / (data.length - 1)) * 100, value }))} filled />
    </svg>
  )
}

// ─── PageTitle ─────────────────────────────────────────────────────────────

interface PageTitleProps {
  kicker: string
  title: string
  className?: string
}

export function PageTitle({ kicker, title, className = '' }: PageTitleProps) {
  return (
    <div className={`pb-4 ${className}`}>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-dim mb-1.5">
        {kicker}
      </p>
      <h1 className="font-serif text-[32px] leading-[36px] font-medium text-text tracking-[-0.04em]">
        {title}
      </h1>
    </div>
  )
}

// ─── SectionLabel ──────────────────────────────────────────────────────────

interface SectionLabelProps {
  children: React.ReactNode
  right?: string
  className?: string
}

export function SectionLabel({ children, right, className = '' }: SectionLabelProps) {
  return (
    <div className={`flex items-baseline justify-between px-1 mb-2.5 ${className}`}>
      <span className="font-sans text-[11px] uppercase tracking-[0.12em] text-text-dim font-medium">
        {children}
      </span>
      {right && (
        <span className="font-mono text-[11px] text-text-dim tracking-[0.04em]">
          {right}
        </span>
      )}
    </div>
  )
}

// ─── Divider ───────────────────────────────────────────────────────────────

export function Divider({ className = '' }: { className?: string }) {
  return <div className={`h-px bg-[var(--color-divider)] ${className}`} />
}

// ─── EmptyState ────────────────────────────────────────────────────────────

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  sub: string
  action?: React.ReactNode
}

export function EmptyState({ icon: Icon, title, sub, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
      <div className="w-12 h-12 rounded-[14px] bg-panel-inset border border-[var(--color-panel-border)] flex items-center justify-center mb-4">
        <Icon size={20} strokeWidth={1.5} className="text-text-faint" />
      </div>
      <p className="font-serif text-[18px] font-medium text-text tracking-[-0.02em] mb-1">{title}</p>
      <p className="font-sans text-[13px] text-text-dim leading-[19px] max-w-[240px]">{sub}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
