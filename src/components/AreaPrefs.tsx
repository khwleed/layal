import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { savePrefs } from '../fns/me.functions'
import { lookupArea } from '../lib/lookup'
import { roundCoord, type Prefs } from '../lib/prefs'
import { MapPinIcon } from './icons'
import { ErrorText, cx, useAction } from './ui'

const RADII = [
  { km: 3.2, label: '2 miles' },
  { km: 8, label: '5 miles' },
  { km: 16, label: '10 miles' },
  { km: 40, label: '25 miles' },
]

/** Where someone prays and what they need. Private to their account; location is rounded to about 1 km. */
export function AreaPrefs({ prefs, onDone, compact }: { prefs: Prefs; onDone?: () => void; compact?: boolean }) {
  const router = useRouter()
  const { pending, error, run } = useAction()
  const [p, setP] = useState<Prefs>(prefs)
  const [q, setQ] = useState(prefs.area)
  const [note, setNote] = useState<string | null>(null)

  const save = (next: Prefs) =>
    run(async () => {
      await savePrefs({ data: next })
      await router.invalidate()
      onDone?.()
    })

  const find = async () => {
    setNote(null)
    const r = await lookupArea(q)
    if (!r) return setNote(`We couldn’t find “${q}”. Try a postcode like B11 or a town name.`)
    setP({ ...p, area: r.name, lat: roundCoord(r.lat), lng: roundCoord(r.lng) })
  }
  const locate = () => {
    setNote(null)
    if (!('geolocation' in navigator)) return setNote('Location isn’t available in this browser.')
    navigator.geolocation.getCurrentPosition(
      (pos) => setP({ ...p, area: 'Near you', lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) }),
      () => setNote('We couldn’t get your location. Type a postcode or town instead.'),
      { maximumAge: 600_000, timeout: 10_000 },
    )
  }
  const sel = 'h-11 rounded-xl border border-stone-200 bg-surface px-3 text-sm'

  return (
    <div className={cx('space-y-4', !compact && 'rounded-2xl border border-stone-200 bg-surface p-5')}>
      <div>
        <label htmlFor="area" className="text-sm font-semibold">
          Your area
        </label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <input
            id="area"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && find()}
            placeholder="Postcode district or town, e.g. B11"
            className="h-11 min-w-0 flex-1 rounded-xl border border-stone-200 bg-surface px-3 text-sm"
          />
          <button onClick={find} className="h-11 rounded-xl border border-stone-200 px-4 text-sm font-semibold hover:bg-stone-50">
            Set
          </button>
          <button onClick={locate} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-semibold hover:bg-stone-50">
            <MapPinIcon size={16} /> Use my location
          </button>
        </div>
        <p className="mt-1 text-xs text-stone-500">
          {p.lat !== null ? `Saved as “${p.area}”, rounded to about 1 km.` : 'Not set.'} Only you can see this. Distances are straight-line, not travel distance.
        </p>
        {note && <p className="mt-1 text-sm text-amber-800">{note}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          <span className="font-semibold">How far you’ll travel</span>
          <select className={cx(sel, 'mt-1.5 w-full')} value={p.radiusKm ?? ''} onChange={(e) => setP({ ...p, radiusKm: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Any distance</option>
            {RADII.map((r) => (
              <option key={r.km} value={r.km}>
                Within {r.label} (straight line)
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-semibold">Rakaat</span>
          <select className={cx(sel, 'mt-1.5 w-full')} value={p.rakaat} onChange={(e) => setP({ ...p, rakaat: e.target.value as Prefs['rakaat'] })}>
            <option value="any">Any</option>
            <option value="8">8 rakaat</option>
            <option value="10">10 rakaat</option>
            <option value="20">20 rakaat</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="font-semibold">Longest Taraweeh you can stay for</span>
          <select className={cx(sel, 'mt-1.5 w-full')} value={p.maxMinutes ?? ''} onChange={(e) => setP({ ...p, maxMinutes: e.target.value ? Number(e.target.value) : null })}>
            <option value="">No limit</option>
            {[45, 60, 75, 90, 120].map((m) => (
              <option key={m} value={m}>
                About {m} minutes
              </option>
            ))}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="font-semibold">I need</legend>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={p.sisters} onChange={(e) => setP({ ...p, sisters: e.target.checked })} className="h-4 w-4 accent-emerald-700" /> Sisters’ space
          </label>
          <label className="mt-1 flex items-center gap-2">
            <input type="checkbox" checked={p.wheelchair} onChange={(e) => setP({ ...p, wheelchair: e.target.checked })} className="h-4 w-4 accent-emerald-700" /> Step-free access
          </label>
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={pending} onClick={() => save(p)} className="h-11 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
          Save preferences
        </button>
        {prefs.lat !== null && (
          <button disabled={pending} onClick={() => save({ ...p, area: '', lat: null, lng: null })} className="h-11 rounded-xl px-3 text-sm text-stone-600 hover:bg-stone-50">
            Forget my area
          </button>
        )}
      </div>
      <ErrorText error={error} />
    </div>
  )
}
