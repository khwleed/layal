import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { LogoMark, XIcon } from './icons'
import { ThemeToggle } from './ThemeToggle'
import { Field, Input, cx } from './ui'
import { login, signup } from '../fns/auth.functions'

/** Sign up or sign in with the account step's values. */
export async function submitAccount(a: AccountForm) {
  if (a.mode === 'signup') await signup({ data: { name: a.name, email: a.email, password: a.password } })
  else await login({ data: { email: a.email, password: a.password } })
}

/** The logo on pages outside the app shell (landing, onboarding, sign-in). */
export function BrandMark({ to = '/' }: { to?: '/' | '/me' }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 font-bold text-stone-900">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hero text-gold ring-1 ring-gold/30">
        <LogoMark size={22} />
      </span>
      <span className="font-display text-[17px] tracking-tight">Taraweeh Tracker</span>
    </Link>
  )
}

/**
 * Full-screen layout for a guided flow: logo and exit at the top, the step's title,
 * then its content and a sticky footer for Back / Continue.
 */
export function OnboardingLayout({
  steps,
  step,
  eyebrow,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  steps?: string[]
  step?: number
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-4 py-4 md:px-8">
        <BrandMark />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link to="/" aria-label="Leave and go to the home page" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
            <XIcon size={20} />
          </Link>
        </div>
      </header>

      {steps && step !== undefined && <StepBar steps={steps} step={step} />}

      <main className={cx('mx-auto w-full flex-1 px-4 pb-32 pt-6 md:pt-10', wide ? 'max-w-4xl' : 'max-w-xl')}>
        {eyebrow && <div className="text-xs font-semibold tracking-widest text-amber-700 uppercase">{eyebrow}</div>}
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-stone-600">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </main>

      {footer && (
        <footer
          className="sticky bottom-0 border-t border-stone-200 bg-page/95 px-4 py-3 backdrop-blur"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <div className={cx('mx-auto flex items-center justify-between gap-3', wide ? 'max-w-4xl' : 'max-w-xl')}>{footer}</div>
        </footer>
      )}
    </div>
  )
}

export type AccountForm = { mode: 'signup' | 'login'; name: string; email: string; password: string }
export const emptyAccount: AccountForm = { mode: 'signup', name: '', email: '', password: '' }

/** Create-account or sign-in fields, used as the last step of both onboarding flows. */
export function AccountFields({ value, onChange }: { value: AccountForm; onChange: (v: AccountForm) => void }) {
  const set = (k: 'name' | 'email' | 'password') => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value })
  const signup = value.mode === 'signup'
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1 text-sm font-semibold" role="tablist">
        {(['signup', 'login'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={value.mode === m}
            onClick={() => onChange({ ...value, mode: m })}
            className={cx('h-10 rounded-lg transition', value.mode === m ? 'bg-surface text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700')}
          >
            {m === 'signup' ? 'I’m new here' : 'I have an account'}
          </button>
        ))}
      </div>
      {signup && (
        <Field label="Your name">
          <Input required autoComplete="name" value={value.name} onChange={set('name')} />
        </Field>
      )}
      <Field label="Email">
        <Input type="email" required autoComplete="email" value={value.email} onChange={set('email')} />
      </Field>
      <Field label="Password" hint={signup ? 'At least 8 characters' : undefined}>
        <Input
          type="password"
          required
          minLength={signup ? 8 : undefined}
          autoComplete={signup ? 'new-password' : 'current-password'}
          value={value.password}
          onChange={set('password')}
        />
      </Field>
    </div>
  )
}

function StepBar({ steps, step }: { steps: string[]; step: number }) {
  return (
    <nav aria-label="Progress" className="mx-auto w-full max-w-4xl px-4">
      <ol className="flex gap-1.5">
        {steps.map((label, i) => (
          <li key={label} className="flex-1" aria-current={i === step ? 'step' : undefined}>
            <div className={cx('h-1.5 rounded-full transition-colors', i <= step ? 'bg-emerald-600' : 'bg-stone-200')} />
            <div className={cx('mt-2 hidden text-xs font-medium sm:block', i === step ? 'text-stone-900' : 'text-stone-500')}>{label}</div>
          </li>
        ))}
      </ol>
      <div className="mt-2 text-xs font-medium text-stone-500 sm:hidden">
        Step {step + 1} of {steps.length} · {steps[step]}
      </div>
    </nav>
  )
}
