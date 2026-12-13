import { createContext, useContext, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-emerald-700 text-white hover:bg-emerald-800',
        variant === 'secondary' && 'border border-stone-300 bg-surface text-stone-800 hover:bg-stone-100',
        variant === 'ghost' && 'text-stone-600 hover:bg-stone-100',
        variant === 'danger' && 'border border-red-200 bg-surface text-red-700 hover:bg-red-50',
        className,
      )}
    />
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-2xl border border-stone-200 bg-surface p-5', className)}>{children}</section>
}

// Links a Field's label to the first control inside it.
const FieldId = createContext<string | undefined>(undefined)

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <div className="block">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-700">{label}</label>
      <FieldId.Provider value={id}>{children}</FieldId.Provider>
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </div>
  )
}

/** Full width unless the caller sets a width. */
const controlClass = (extra?: string) => cx(inputClass, !/(^|\s)w-/.test(extra ?? '') && 'w-full', extra)

/** Use the enclosing Field's id unless the control is labelled some other way. */
function useFieldId(props: { id?: string; 'aria-label'?: string }) {
  const id = useContext(FieldId)
  return props.id ?? (props['aria-label'] ? undefined : id)
}

const inputClass =
  'rounded-xl border border-stone-300 bg-surface px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20'

export const Input = (props: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} id={useFieldId(props)} className={controlClass(props.className)} />
)
export const Select = (props: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} id={useFieldId(props)} className={controlClass(props.className)} />
)
export const Textarea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...props} id={useFieldId(props)} className={controlClass(props.className)} />
)

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
}

export function ProgressBar({ value, label, className }: { value: number; label?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100))
  return (
    <div className={className}>
      <div className="h-3 w-full overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Badge({ children, tone = 'stone' }: { children: ReactNode; tone?: 'stone' | 'emerald' | 'amber' | 'red' | 'sky' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        tone === 'stone' && 'bg-stone-100 text-stone-700',
        tone === 'emerald' && 'bg-emerald-100 text-brand-strong',
        tone === 'amber' && 'bg-amber-100 text-amber-800',
        tone === 'red' && 'bg-red-100 text-red-700',
        tone === 'sky' && 'bg-sky-100 text-sky-800',
      )}
    >
      {children}
    </span>
  )
}

/** Run an async action, tracking pending state and showing its error message. */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    setPending(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(errorMessage(e))
      return false
    } finally {
      setPending(false)
    }
  }
  return { pending, error, setError, run }
}

export function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  // Validation errors arrive as a JSON list of issues.
  try {
    const parsed = JSON.parse(msg)
    if (Array.isArray(parsed) && parsed[0]?.message) return parsed.map((i: { message: string }) => i.message).join('. ')
  } catch {}
  return msg
}

/** A circular progress ring with the percentage in the middle. */
export function Ring({
  value,
  size = 76,
  stroke = 8,
  label,
  className,
  trackClass = 'stroke-emerald-200',
  barClass = 'stroke-emerald-600',
  showValue = true,
}: {
  value: number
  size?: number
  stroke?: number
  label: string
  className?: string
  trackClass?: string
  barClass?: string
  showValue?: boolean
}) {
  const pct = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={cx('shrink-0', className)}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={trackClass} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className={cx(barClass, 'transition-all')}
      />
      {showValue && (
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-current font-bold" style={{ fontSize: size * 0.22 }}>
          {Math.round(pct * 100)}%
        </text>
      )}
    </svg>
  )
}
