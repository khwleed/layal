import { useEffect, useState } from 'react'
import { MoonIcon, SunIcon } from './icons'
import { cx } from './ui'

export type ThemeMode = 'light' | 'dark' | 'system'

/**
 * Runs before first paint (inlined in <head>) so a saved preference never flashes the wrong theme.
 * Dark is the default; 'system' follows the device's light/dark setting.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');if(t==='light'||(t==='system'&&!matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.remove('dark')}catch(e){}`

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

function readMode(): ThemeMode {
  try {
    const t = localStorage.getItem('theme')
    if (t === 'light' || t === 'dark' || t === 'system') return t
  } catch {}
  return 'dark'
}

function apply(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && systemDark())
  document.documentElement.classList.toggle('dark', dark)
  try {
    localStorage.setItem('theme', mode)
  } catch {}
  window.dispatchEvent(new Event('themechange'))
}

export function useTheme() {
  const [dark, setDark] = useState(true)
  const [mode, setModeState] = useState<ThemeMode>('dark')
  useEffect(() => {
    const sync = () => {
      setDark(document.documentElement.classList.contains('dark'))
      setModeState(readMode())
    }
    sync()
    // While on "Match my device", follow the device when it switches between light and dark.
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onDevice = () => readMode() === 'system' && apply('system')
    window.addEventListener('themechange', sync)
    mq.addEventListener('change', onDevice)
    return () => {
      window.removeEventListener('themechange', sync)
      mq.removeEventListener('change', onDevice)
    }
  }, [])
  return { dark, mode, setMode: apply, toggle: () => apply(document.documentElement.classList.contains('dark') ? 'light' : 'dark') }
}

/** A small light/dark switch, kept for the onboarding screens, where leaving for Settings would interrupt the flow. */
export function ThemeToggle({ className }: { className?: string }) {
  const { dark, toggle } = useTheme()
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cx('inline-flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 transition hover:bg-stone-100 hover:text-stone-900', className)}
    >
      {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
    </button>
  )
}

/** The Appearance choice on the Settings page. */
export function ThemePicker() {
  const { mode, setMode } = useTheme()
  const options: { value: ThemeMode; label: string; hint: string; icon: React.ReactNode }[] = [
    { value: 'dark', label: 'Dark', hint: 'Easy on the eyes at night', icon: <MoonIcon size={20} /> },
    { value: 'light', label: 'Light', hint: 'Bright, for daytime', icon: <SunIcon size={20} /> },
    { value: 'system', label: 'Match my device', hint: 'Follows your phone or computer', icon: <span className="flex"><SunIcon size={14} /><MoonIcon size={14} /></span> },
  ]
  return (
    <div role="radiogroup" aria-label="Theme" className="grid gap-2 sm:grid-cols-3">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={mode === o.value}
          onClick={() => setMode(o.value)}
          className={cx(
            'flex items-start gap-3 rounded-xl border p-3 text-left transition',
            mode === o.value ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600' : 'border-stone-200 hover:bg-stone-50',
          )}
        >
          <span className={cx('mt-0.5', mode === o.value ? 'text-brand-strong' : 'text-stone-500')}>{o.icon}</span>
          <span>
            <span className="block text-sm font-semibold text-stone-900">{o.label}</span>
            <span className="block text-xs text-stone-500">{o.hint}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
