import { useState } from 'react'
import { Input, cx } from '../ui'

export const PRESET_RAKAAT = [8, 20]
const MIN_RAKAAT = 2
const MAX_RAKAAT = 40

/** Parses a typed rakaat count. Returns null unless it is a whole number from 2 to 40. */
export const parseRakaat = (s: string): number | null => {
  const n = Number(s)
  return s.trim() !== '' && Number.isInteger(n) && n >= MIN_RAKAAT && n <= MAX_RAKAAT ? n : null
}

/**
 * The "Other" rakaat box next to the 8 and 20 buttons.
 * It keeps what the person types as a draft and saves it only once it is a valid count, so typing
 * "10" is not clamped to 2 after the "1". When the box loses focus, the draft is dropped and the box shows
 * the saved count again (empty when that count is a preset).
 * When the saved count is not a preset, the box is the chosen option, so it gets `selectedClassName`,
 * which should match how the 8 and 20 buttons look when chosen. Those classes need `!` so they beat
 * the Input's default border and background.
 */
export function RakaatOtherInput({
  value,
  onChange,
  className,
  selectedClassName = 'border-emerald-600! bg-emerald-50! font-medium',
}: {
  value: number
  onChange: (n: number) => void
  className?: string
  selectedClassName?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const custom = !PRESET_RAKAAT.includes(value)
  const shown = draft ?? (custom ? String(value) : '')
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={MIN_RAKAAT}
      max={MAX_RAKAAT}
      step={2}
      aria-label="Other number of rakaat"
      placeholder="Other"
      value={shown}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = parseRakaat(e.target.value)
        if (n !== null && n !== value) onChange(n)
      }}
      onBlur={() => setDraft(null)}
      className={cx(className, custom && selectedClassName)}
    />
  )
}

export type Details = {
  name: string
  city: string
  address: string
  timezone: string
  taraweehTime: string
  rakaat: number
  witr: number
  ramadanYear: number
  firstNightDate: string
}

export const browserTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

// Ramadan 1448 AH is expected to begin around 8 February 2027, so the first Taraweeh is the evening before.
export const defaultDetails = (): Details => ({
  name: '',
  city: '',
  address: '',
  timezone: 'UTC', // replaced with the browser's time zone after the page loads
  taraweehTime: '',
  rakaat: 20,
  witr: 3,
  ramadanYear: 2027,
  firstNightDate: '2027-02-07',
})

export const timezones = (): string[] => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone')
  } catch {
    return ['UTC']
  }
}
