import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { discover, type DiscoverCard } from '../fns/discover.functions'
import { DEMO_AREA } from '../lib/demo'
import { formatDate } from '../lib/dates'
import { formatMinutes } from '../lib/durations'
import { time12 } from '../lib/format'
import { formatDistance } from '../lib/geo'
import { formatRange } from '../lib/quran'
import { ATTENDANCE_BASIS_LABEL } from '../lib/types'
import { useCompareList } from '../lib/compare'
import { ChevronRightIcon } from '../components/icons'

export const Route = createFileRoute('/compare')({
  validateSearch: z.object({ s: z.string().max(400).optional(), lat: z.number().optional(), lng: z.number().optional() }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const slugs = (deps.s ?? '').split(',').filter(Boolean).slice(0, 3)
    const res = await discover({ data: { lat: deps.lat ?? DEMO_AREA.lat, lng: deps.lng ?? DEMO_AREA.lng } })
    return { cards: slugs.map((s) => res.cards.find((c) => c.slug === s)).filter(Boolean) as DiscoverCard[], signedIn: res.signedIn }
  },
  head: () => ({ meta: [{ title: 'Compare masajid — Layal' }] }),
  component: Compare,
})

const tri = (v: 'yes' | 'no' | 'unknown', yes = 'Yes', no = 'No') => (v === 'yes' ? yes : v === 'no' ? no : null)

const dur = (c: DiscoverCard) => {
  if (!c.startTime || !c.finishTime) return null
  const [a, b] = [c.startTime, c.finishTime].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)))
  return formatMinutes((b - a + 1440) % 1440)
}

function formatRakaat(c: DiscoverCard): string | null {
  if (c.listing === 'directory') {
    if (c.rakaatLastYear) return `${c.rakaatLastYear} rakaat (2026)`
    if (c.rakaatEstimate) return `~${c.rakaatEstimate} rakaat (estimate)`
    return null
  }
  if (!c.rakaat) return null
  return c.witr ? `${c.rakaat} + ${c.witr} witr` : `${c.rakaat} rakaat`
}

type RowDef = {
  label: string
  hint?: string
  hasValue: (c: DiscoverCard) => boolean
  get: (c: DiscoverCard) => React.ReactNode
}

const ROWS: RowDef[] = [
  {
    label: 'Distance',
    hasValue: (c) => c.distanceKm != null,
    get: (c) => formatDistance(c.distanceKm) || 'Unknown',
  },
  {
    label: 'Taraweeh starts',
    hasValue: (c) => !!c.startTime,
    get: (c) => (c.startTime ? time12(c.startTime) : 'Unknown'),
  },
  {
    label: 'Rakaat',
    hasValue: (c) => formatRakaat(c) !== null,
    get: (c) => formatRakaat(c) ?? 'Unknown',
  },
  {
    label: 'Tonight’s recitation',
    hasValue: (c) => !!c.tonight || !!c.tonightCancelled,
    get: (c) =>
      c.tonight ? (
        <>
          <span className="font-medium text-brand">{formatRange(c.tonight.start, c.tonight.end)}</span>
          <div className="mt-0.5 text-xs text-stone-500">
            {c.tonight.confirmed ? 'Confirmed' : 'Planned'} · {c.tonight.pages.toFixed(1)} pages
          </div>
        </>
      ) : c.tonightCancelled ? (
        'No recitation'
      ) : (
        <span className="text-stone-400">Schedule not published</span>
      ),
  },
  {
    label: 'Usual length',
    hasValue: (c) => dur(c) !== null,
    get: (c) => dur(c) ?? 'Unknown',
  },
  {
    label: 'Khatm',
    hasValue: (c) => !!c.khatmNight,
    get: (c) => (c.khatmNight ? `Night ${c.khatmNight} · ${formatDate(c.khatmDate!)}` : 'Unknown'),
  },
  {
    label: 'Pace',
    hasValue: (c) => !!c.pace,
    get: (c) => (c.pace ? `${c.pace.toFixed(1)} pages / night` : 'Unknown'),
  },
  {
    label: 'Typical jamaah',
    hasValue: (c) => !!c.typicalAttendance,
    get: (c) =>
      c.typicalAttendance ? (
        <>
          ~{c.typicalAttendance}
          <div className="text-xs text-stone-500">{ATTENDANCE_BASIS_LABEL[c.attendanceBasis]}</div>
        </>
      ) : (
        'Unknown'
      ),
  },
  {
    label: 'Sisters’ facilities',
    hasValue: (c) => c.sisters !== 'unknown',
    get: (c) => tri(c.sisters, 'Yes', 'No space') ?? 'Unknown',
  },
  {
    label: 'Step-free access',
    hasValue: (c) => c.wheelchair !== 'unknown',
    get: (c) => tri(c.wheelchair) ?? 'Unknown',
  },
  {
    label: 'Parking',
    hasValue: (c) => c.parking !== 'unknown',
    get: (c) => tri(c.parking) ?? 'Unknown',
  },
  {
    label: 'New to me tonight',
    hint: 'Verses you haven’t heard yet',
    hasValue: (c) => c.unheardTonight !== null,
    get: (c) => (c.unheardTonight === null ? '—' : `${c.unheardTonight} verses`),
  },
]

function Compare() {
  const { cards, signedIn } = Route.useLoaderData()
  const list = useCompareList()
  const [showEmpty, setShowEmpty] = useState(false)

  const eligible = ROWS.filter((r) => signedIn || r.label !== 'New to me tonight')
  const meaningful = eligible.filter((r) => cards.some((c) => r.hasValue(c)))
  const hiddenCount = eligible.length - meaningful.length
  const rows = showEmpty ? eligible : meaningful

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-12">
      <Link to="/discover" className="inline-flex h-9 items-center gap-1 text-xs font-medium text-stone-500 transition hover:text-stone-900">
        <ChevronRightIcon size={15} className="rotate-180" /> Back to Discover
      </Link>
      <h1 className="font-display mt-2 text-3xl tracking-tight text-stone-900">Compare masajid</h1>
      <p className="mt-1 text-sm text-stone-500">Practical details side by side.</p>

      {cards.length < 2 ? (
        <div className="mt-8 rounded-2xl bg-surface p-8 text-center text-sm text-stone-500">
          Select two or three masajid on{' '}
          <Link to="/discover" className="font-medium text-brand underline underline-offset-2">
            Discover
          </Link>{' '}
          to compare them here.
        </div>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto rounded-2xl bg-surface">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-stone-200/70">
                  <th className="w-44 p-4 text-left text-xs font-medium text-stone-400">Detail</th>
                  {cards.map((c) => (
                    <th key={c.slug} className="p-4 text-left align-top">
                      <Link to="/m/$slug" params={{ slug: c.slug }} className="font-medium text-stone-900 transition hover:text-brand">
                        {c.name}
                      </Link>
                      <div className="mt-0.5 text-xs font-normal text-stone-500">{c.area}</div>
                      <button
                        type="button"
                        onClick={() => list.toggle(c.slug)}
                        className="mt-2 text-xs font-normal text-stone-400 transition hover:text-stone-900"
                      >
                        Remove
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-b border-stone-200/40 last:border-0">
                    <th scope="row" className="p-4 text-left align-top text-xs font-medium text-stone-500">
                      {r.label}
                      {r.hint && <div className="mt-0.5 font-normal text-stone-400">{r.hint}</div>}
                    </th>
                    {cards.map((c) => (
                      <td key={c.slug} className="p-4 align-top text-sm text-stone-900">
                        {r.get(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowEmpty(!showEmpty)}
              className="mt-4 text-xs font-medium text-stone-500 transition hover:text-stone-900"
            >
              {showEmpty ? 'Hide unknown rows' : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'row' : 'rows'} with no data yet`}
            </button>
          )}
        </>
      )}
    </div>
  )
}
