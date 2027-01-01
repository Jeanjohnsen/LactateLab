import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { t } from '@/i18n'
import type { Grade, Level } from 'lactatelab'
import { levelColor } from '@/lib/chart'
import { number } from '@/lib/format'

/** Says what just happened at the bottom of the screen. With a second argument it offers to undo it. */
export type Notify = (text: string, undo?: () => void) => void

interface NumberFieldProps {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  /** How the value is written in the field, and read back. Defaults to a plain number. */
  show?: (value: number) => string
  read?: (text: string) => number | null
  className?: string
  placeholder?: string
  /** Accessible name only; the caller draws its own. */
  hideLabel?: boolean
  hint?: string
  onEnter?: (e: KeyboardEvent<HTMLInputElement>) => void
  column?: string
}

const plainShow = (v: number) => number(Math.round(v * 100) / 100)
const plainRead = (text: string) => {
  const s = text.trim().replace(',', '.')
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : null
}

/** Keeps what was typed while it is being typed, and passes on a number as soon as it is one. */
export function NumberField({
  label, value, onChange, show = plainShow, read = plainRead, className = '', placeholder, hideLabel, hint, onEnter, column,
}: NumberFieldProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? (value === null ? '' : show(value))
  const bad = draft !== null && draft.trim() !== '' && read(draft) === null
  const input = (
    <input
      id={id}
      className={`field ${bad ? 'border-alert' : ''} ${className}`}
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="next"
      data-column={column}
      value={text}
      placeholder={placeholder}
      aria-invalid={bad || undefined}
      aria-describedby={hint ? `${id}-hint` : undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setDraft(e.target.value)
        onChange(e.target.value.trim() === '' ? null : read(e.target.value))
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => e.key === 'Enter' && onEnter?.(e)}
    />
  )
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block text-sm text-ink-2'}>{label}</label>
      {input}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-ink-2">{hint}</p>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: string }) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-ink-2">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-sm text-ink-2">{hint}</p>}
    </div>
  )
}

export function Choice<T extends string>({
  label, value, options, onChange, hideLabel,
}: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; hideLabel?: boolean }) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : 'mb-1 text-sm text-ink-2'}>{label}</legend>
      <div className="flex">
        {options.map(([v, text], i) => (
          <label
            key={v}
            className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center border border-line px-3 text-center has-checked:border-action has-checked:bg-action has-checked:font-medium has-checked:text-on-action has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-lt1 ${
              i === 0 ? 'rounded-l-sm' : '-ml-px'} ${i === options.length - 1 ? 'rounded-r-sm' : ''}`}
          >
            <input type="radio" name={name} className="sr-only" checked={v === value} onChange={() => onChange(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const BARS: Record<Grade, number> = { firm: 3, fair: 2, shaky: 1, none: 0 }

/** How far a threshold can be trusted: three bars and a word, never colour alone. */
export function GradeMark({ grade }: { grade: Grade }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium">
      <span aria-hidden className="inline-flex items-end gap-[3px]">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`w-[5px] ${n <= BARS[grade] ? 'bg-ink' : 'bg-line'}`} style={{ height: 5 + n * 4 }} />
        ))}
      </span>
      {t.grade[grade]}
    </span>
  )
}

/** A short line in the threshold's colour, the same key as in the chart. */
export const LevelKey = ({ level }: { level: Level }) => (
  <span aria-hidden className="inline-block h-[3px] w-5 shrink-0 self-center" style={{ background: levelColor(level) }} />
)

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal?.()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-md bg-paper p-0 text-ink backdrop:bg-black/50"
    >
      <div className="p-5">
        <h2 className="mb-2 text-xl">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

/** One line at the bottom that says what just happened, with a way back. */
export function Notice({ text, action, onAction, onDone }: { text: string; action?: string; onAction?: () => void; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 8000)
    return () => clearTimeout(timer)
  }, [text, onDone])
  return (
    <div role="status" className="no-print fixed inset-x-4 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-4 rounded-md bg-ink py-2 pr-2 pl-4 text-paper shadow-lg lg:bottom-6">
      <span>{text}</span>
      {action && (
        <button type="button" className="min-h-11 rounded-sm px-3 font-medium underline underline-offset-4" onClick={onAction}>{action}</button>
      )}
    </div>
  )
}
