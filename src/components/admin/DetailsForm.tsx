import { Field, Input, Select } from '../ui'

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

export function DetailsForm({ value, onChange }: { value: Details; onChange: (v: Details) => void }) {
  const set = <K extends keyof Details>(k: K, v: Details[K]) => onChange({ ...value, [k]: v })
  const presetRakaat = [8, 20].includes(value.rakaat)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Masjid name">
          <Input required minLength={2} value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Masjid an-Noor" />
        </Field>
      </div>
      <Field label="Address"><Input value={value.address} onChange={(e) => set('address', e.target.value)} /></Field>
      <Field label="City"><Input value={value.city} onChange={(e) => set('city', e.target.value)} /></Field>
      <Field label="Taraweeh time" hint="Shown to followers, e.g. “After Isha, 8:45pm”">
        <Input value={value.taraweehTime} onChange={(e) => set('taraweehTime', e.target.value)} />
      </Field>
      <Field label="Time zone">
        <Select value={value.timezone} onChange={(e) => set('timezone', e.target.value)}>
          {timezones().map((tz) => <option key={tz} value={tz}>{tz}</option>)}
        </Select>
      </Field>
      <Field label="Rakaat of Taraweeh" hint="You can change this for individual nights later.">
        <div className="flex gap-2">
          {[8, 20].map((r) => (
            <button
              type="button"
              key={r}
              onClick={() => set('rakaat', r)}
              className={'flex-1 rounded-md border px-3 py-2 text-sm ' + (value.rakaat === r ? 'border-emerald-600 bg-emerald-50 font-medium' : 'border-stone-300 bg-surface')}
            >
              {r}
            </button>
          ))}
          <Input
            type="number"
            min={2}
            max={40}
            step={2}
            aria-label="Other number of rakaat"
            placeholder="Other"
            value={presetRakaat ? '' : value.rakaat}
            onChange={(e) => set('rakaat', Math.max(2, Math.min(40, Number(e.target.value) || 2)))}
            className="w-24"
          />
        </div>
      </Field>
      <Field label="Witr rakaat">
        <Select value={value.witr} onChange={(e) => set('witr', Number(e.target.value))}>
          {[0, 1, 3, 5, 7, 9, 11].map((w) => <option key={w} value={w}>{w === 0 ? 'Not prayed in congregation' : w}</option>)}
        </Select>
      </Field>
      <Field label="Ramadan year">
        <Input type="number" min={2024} max={2100} value={value.ramadanYear} onChange={(e) => set('ramadanYear', Number(e.target.value))} />
      </Field>
      <Field label="Date of the first Taraweeh" hint="The evening before the first fast. Update this once the moon is sighted.">
        <Input type="date" required value={value.firstNightDate} onChange={(e) => set('firstNightDate', e.target.value)} />
      </Field>
    </div>
  )
}
