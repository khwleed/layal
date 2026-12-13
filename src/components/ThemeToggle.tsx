import { useEffect, useState } from 'react'
import { MoonIcon, SunIcon } from './icons'
import { cx } from './ui'

/** Runs before first paint (inlined in <head>) so a saved light preference never flashes dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('theme')==='light')document.documentElement.classList.remove('dark')}catch(e){}`

export function useTheme() {
  const [dark, setDark] = useState(true)
  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains('dark'))
    sync()
    window.addEventListener('themechange', sync)
    return () => window.removeEventListener('themechange', sync)
  }, [])
  const toggle = () => {
    const next = !document.documentElement.classList.contains('dark')
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light')
    } catch {}
    window.dispatchEvent(new Event('themechange'))
  }
  return { dark, toggle }
}

export function ThemeToggle({ withLabel, className }: { withLabel?: boolean; className?: string }) {
  const { dark, toggle } = useTheme()
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={withLabel ? undefined : label}
      title={label}
      className={cx(
        'inline-flex h-11 items-center gap-3 rounded-xl text-stone-600 transition hover:bg-stone-100 hover:text-stone-900',
        withLabel ? 'w-full px-3 text-sm font-medium' : 'w-11 justify-center',
        className,
      )}
    >
      {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
      {withLabel && <span className="rail-label">{dark ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  )
}
