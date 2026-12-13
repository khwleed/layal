import { useEffect, useRef, useState } from 'react'
import { searchMasjids } from '../fns/masjid.functions'
import type { MasjidSummary } from '../lib/types'
import { CheckIcon, MapPinIcon, SearchIcon } from './icons'
import { cx } from './ui'

export function MasjidInitial({ name }: { name: string }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg font-bold text-brand-strong">
      {name.replace(/^(masjid|the)\s+/i, '').replace(/^a[a-z]-/i, '').charAt(0).toUpperCase()}
    </span>
  )
}

/**
 * Search box plus a selectable list of masajid, grouped by city.
 * Results come from the server as the user types (debounced).
 */
export function MasjidPicker({
  initial,
  selected,
  onToggle,
}: {
  initial: MasjidSummary[]
  selected: string[]
  onToggle: (m: MasjidSummary) => void
}) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState(initial)
  const [loading, setLoading] = useState(false)
  const latest = useRef(0)

  useEffect(() => {
    if (!q.trim()) {
      setResults(initial)
      return
    }
    const id = ++latest.current
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const r = await searchMasjids({ data: { q } })
        if (id === latest.current) setResults(r)
      } finally {
        if (id === latest.current) setLoading(false)
      }
    }, 200)
    return () => clearTimeout(t)
  }, [q, initial])

  const groups = new Map<string, MasjidSummary[]>()
  for (const m of results) {
    const city = m.city || 'Other'
    groups.set(city, [...(groups.get(city) ?? []), m])
  }

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search by town, city or masjid name</span>
        <SearchIcon size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-400" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Town, city or masjid name"
          className="h-14 w-full rounded-2xl border border-stone-300 bg-surface pr-4 pl-12 text-base focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
        />
      </label>

      <div className="mt-6 space-y-6" aria-live="polite" aria-busy={loading}>
        {results.length === 0 && !loading && (
          <p className="rounded-2xl border border-dashed border-stone-300 px-5 py-8 text-center text-stone-500">
            No masajid match “{q}” yet. Ask your masjid to register; it takes a few minutes.
          </p>
        )}
        {[...groups].map(([city, list]) => (
          <section key={city}>
            <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-stone-500">
              <MapPinIcon size={16} /> {city}
            </h2>
            <ul className="space-y-2">
              {list.map((m) => {
                const on = selected.includes(m.slug)
                return (
                  <li key={m.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onToggle(m)}
                      className={cx(
                        'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition',
                        on ? 'border-2 border-emerald-600 bg-emerald-50' : 'border-stone-200 bg-surface hover:border-stone-400',
                      )}
                    >
                      <MasjidInitial name={m.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{m.name}</span>
                        <span className="block text-sm text-stone-500">Ramadan {m.ramadanYear}</span>
                      </span>
                      <span
                        className={cx(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
                          on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-stone-300',
                        )}
                      >
                        {on && <CheckIcon size={16} />}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
