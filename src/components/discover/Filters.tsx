// Filters, sorting and the empty state shared by Discover and the "Follow your masjid" picker.
import type { DiscoverCard } from '../../fns/discover.functions'
import { cx } from '../ui'

export type Filters = {
  rakaat: 'any' | '8' | '10' | '20'
  sisters: boolean
  wheelchair: boolean
  parking: boolean
  startsBy: string // HH:MM or ''
  maxMiles: number // 0 = any
  verified: boolean
  khatmBy27: boolean
  newToMe: boolean
  portionTonight: boolean
  size: 'any' | 'smaller' | 'larger'
  maxMinutes: number // 0 = any
}
export const DEFAULT_FILTERS: Filters = { rakaat: 'any', sisters: false, wheelchair: false, parking: false, startsBy: '', maxMiles: 0, verified: false, khatmBy27: false, newToMe: false, portionTonight: false, size: 'any', maxMinutes: 0 }
/** The masjid's own typical attendance, else its capacity. Never app check-ins. */
export const SIZE_SPLIT = 250
const congregation = (c: DiscoverCard) => c.typicalAttendance ?? c.capacity

export function applyFilters(cards: DiscoverCard[], f: Filters, portion: boolean) {
  return cards.filter((c) => {
    // Unclaimed listings match on last Ramadan's reported count or, failing that, the labelled estimate.
    if (f.rakaat !== 'any' && String(c.listing === 'directory' ? (c.rakaatLastYear ?? c.rakaatEstimate) : c.rakaat) !== f.rakaat) return false
    if (f.sisters && c.sisters !== 'yes') return false
    if (f.wheelchair && c.wheelchair !== 'yes') return false
    if (f.parking && c.parking !== 'yes') return false
    if (f.startsBy && (!c.startTime || c.startTime > f.startsBy)) return false
    if (f.maxMiles && (c.distanceKm === null || c.distanceKm * 0.621371 > f.maxMiles)) return false
    if (f.verified && c.verification !== 'verified') return false
    if (f.size !== 'any') {
      const n = congregation(c)
      if (n == null || (f.size === 'smaller' ? n >= SIZE_SPLIT : n < SIZE_SPLIT)) return false
    }
    if (f.maxMinutes && (c.durationMin == null || c.durationMin > f.maxMinutes)) return false
    if (f.khatmBy27 && (!c.khatmNight || c.khatmNight > 27)) return false
    if (f.newToMe && !(c.unheardTonight && c.unheardTonight > 0)) return false
    if (portion && !c.portionMatch) return false
    if (portion && f.portionTonight && !c.portionMatch?.tonight) return false
    return true
  })
}

export const activeFilterCount = (f: Filters) => Object.entries(f).filter(([k, v]) => v !== (DEFAULT_FILTERS as Record<string, unknown>)[k]).length

export type SortKey = 'distance' | 'time' | 'new' | 'short' | 'khatm'

/** Cards arrive nearest first; every other order is applied here. */
export function sortCards(cards: DiscoverCard[], sort: SortKey) {
  const r = [...cards]
  if (sort === 'time') r.sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'))
  if (sort === 'new') r.sort((a, b) => (b.unheardTonight ?? -1) - (a.unheardTonight ?? -1))
  if (sort === 'short') r.sort((a, b) => (a.durationMin ?? 999) - (b.durationMin ?? 999))
  if (sort === 'khatm') r.sort((a, b) => (a.khatmNight ?? 99) - (b.khatmNight ?? 99))
  return r
}

export function FilterPanel({ f, set, signedIn, portion }: { f: Filters; set: (f: Filters) => void; signedIn: boolean; portion: boolean }) {
  const Toggle = ({ k, label }: { k: keyof Filters; label: string }) => (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={!!f[k]} onChange={(e) => set({ ...f, [k]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-stone-200 bg-surface p-3">
      <fieldset className="col-span-2 flex flex-wrap items-center gap-2 text-sm">
        <legend className="sr-only">Rakaat</legend>
        <span className="text-stone-500">Rakaat</span>
        {(['any', '8', '10', '20'] as const).map((r) => (
          <button key={r} type="button" onClick={() => set({ ...f, rakaat: r })} aria-pressed={f.rakaat === r} className={cx('h-8 rounded-lg px-3', f.rakaat === r ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-700')}>
            {r === 'any' ? 'Any' : r}
          </button>
        ))}
      </fieldset>
      <Toggle k="sisters" label="Sisters’ space" />
      <Toggle k="wheelchair" label="Step-free access" />
      <Toggle k="parking" label="Parking" />
      <Toggle k="verified" label="Verified only" />
      <Toggle k="khatmBy27" label="Khatm by night 27" />
      {signedIn && <Toggle k="newToMe" label="New to me tonight" />}
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Starts by</span>
        <select value={f.startsBy} onChange={(e) => set({ ...f, startsBy: e.target.value })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value="">Any time</option>
          {['21:00', '21:15', '21:30', '21:45'].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Length</span>
        <select value={f.maxMinutes} onChange={(e) => set({ ...f, maxMinutes: Number(e.target.value) })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value={0}>Any length</option>
          {[60, 75, 90, 120].map((m) => (
            <option key={m} value={m}>Up to {m} min</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Congregation</span>
        <select value={f.size} onChange={(e) => set({ ...f, size: e.target.value as Filters['size'] })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value="any">Any size</option>
          <option value="smaller">Smaller (under {SIZE_SPLIT})</option>
          <option value="larger">Larger ({SIZE_SPLIT}+)</option>
        </select>
      </label>
      <p className="col-span-2 text-xs text-stone-500">Congregation uses the masjid’s own typical attendance, or its capacity where that’s all it gives. It is not a live count, and size says nothing about which masjid is better.</p>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Within</span>
        <select value={f.maxMiles} onChange={(e) => set({ ...f, maxMiles: Number(e.target.value) })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value={0}>Any distance</option>
          {[1, 2, 3, 5, 10].map((m) => (
            <option key={m} value={m}>{m} mi</option>
          ))}
        </select>
      </label>
      {portion && <p className="col-span-2 text-xs text-stone-500">Showing only masajid that recite the portion you searched for.</p>}
      <button type="button" onClick={() => set(DEFAULT_FILTERS)} className="col-span-2 mt-1 h-8 justify-self-start text-sm font-medium text-brand">
        Reset filters
      </button>
    </div>
  )
}

export function Empty({ portion, filters, reset }: { portion: boolean; filters: boolean; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center">
      <p className="font-semibold">No masajid match</p>
      <p className="mt-1 text-sm text-stone-500">
        {portion ? 'No nearby masjid is scheduled to recite that portion from tonight onwards.' : 'Try a wider area or fewer filters.'}
      </p>
      {filters && (
        <button onClick={reset} className="mt-3 h-10 rounded-xl border border-stone-200 px-4 text-sm font-semibold">
          Reset filters
        </button>
      )}
    </div>
  )
}
