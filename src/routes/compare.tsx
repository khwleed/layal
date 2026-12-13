import { Link, createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { discover, type DiscoverCard } from '../fns/discover.functions'
import { VerificationBadge } from '../components/discover/MasjidCard'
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
  head: () => ({ meta: [{ title: 'Compare masajid · Taraweeh Tracker' }] }),
  component: Compare,
})

const tri = (v: 'yes' | 'no' | 'unknown', yes = 'Yes', no = 'No') => (v === 'yes' ? yes : v === 'no' ? no : 'Unknown')
const dur = (c: DiscoverCard) => (c.startTime && c.finishTime ? (() => {
  const [a, b] = [c.startTime, c.finishTime].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)))
  return formatMinutes((b - a + 1440) % 1440)
})() : 'Unknown')

const ROWS: { label: string; get: (c: DiscoverCard) => React.ReactNode; hint?: string }[] = [
  { label: 'Distance', get: (c) => formatDistance(c.distanceKm) || 'Unknown' },
  { label: 'Taraweeh starts', get: (c) => (c.startTime ? time12(c.startTime) : 'Unknown') },
  { label: 'Usual length', get: dur, hint: 'Provided by the masjid' },
  { label: 'Rakaat', get: (c) => `${c.rakaat} + ${c.witr} witr` },
  { label: 'Tonight’s recitation', get: (c) => (c.tonight ? <>{formatRange(c.tonight.start, c.tonight.end)}<div className="text-xs text-stone-500">{c.tonight.confirmed ? 'Confirmed' : 'Planned'} · {c.tonight.pages.toFixed(1)} pages</div></> : c.tonightCancelled ? 'No recitation' : 'Nothing planned') },
  { label: 'Pace', get: (c) => (c.pace ? `${c.pace.toFixed(1)} pages a night` : 'Unknown') },
  { label: 'Khatm', get: (c) => (c.khatmNight ? `Night ${c.khatmNight} · ${formatDate(c.khatmDate!)}` : 'Not planned') },
  { label: 'Typical jamaah', get: (c) => (c.typicalAttendance ? <>~{c.typicalAttendance}<div className="text-xs text-stone-500">{ATTENDANCE_BASIS_LABEL[c.attendanceBasis]}</div></> : 'Unknown') },
  { label: 'Capacity', get: (c) => (c.capacity ? `${c.capacity}` : 'Unknown'), hint: 'Building capacity, not a live count' },
  { label: 'Sisters’ facilities', get: (c) => tri(c.sisters, 'Yes', 'No space') },
  { label: 'Step-free access', get: (c) => tri(c.wheelchair) },
  { label: 'Parking', get: (c) => tri(c.parking) },
  { label: 'New to me tonight', get: (c) => (c.unheardTonight === null ? '—' : `${c.unheardTonight} verses`), hint: 'Verses in tonight’s recitation you haven’t heard yet' },
  { label: 'Profile', get: (c) => <VerificationBadge c={c} /> },
]

function Compare() {
  const { cards, signedIn } = Route.useLoaderData()
  const list = useCompareList()
  const rows = ROWS.filter((r) => signedIn || r.label !== 'New to me tonight')
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <Link to="/discover" className="inline-flex h-10 items-center gap-1 text-sm font-medium text-brand">
        <ChevronRightIcon size={18} className="rotate-180" /> Discover
      </Link>
      <h1 className="font-display mt-2 text-3xl">Compare masajid</h1>
      <p className="mt-1 text-sm text-stone-500">Practical details side by side. Masajid are never ranked: choose what suits you tonight.</p>
      {cards.length < 2 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-600">
          Pick two or three masajid with the Compare button on <Link to="/discover" className="font-semibold text-brand underline">Discover</Link>.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-stone-200 bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-stone-200">
                <th className="w-44 p-4 text-left text-xs font-semibold tracking-wider text-stone-500 uppercase">Masjid</th>
                {cards.map((c) => (
                  <th key={c.slug} className="p-4 text-left align-top">
                    <Link to="/m/$slug" params={{ slug: c.slug }} className="font-semibold hover:text-brand">{c.name}</Link>
                    <div className="text-xs font-normal text-stone-500">{c.area}</div>
                    <button onClick={() => list.toggle(c.slug)} className="mt-1 text-xs font-medium text-stone-500 underline">Remove</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-stone-100 last:border-0">
                  <th scope="row" className="p-4 text-left align-top font-medium text-stone-600">
                    {r.label}
                    {r.hint && <div className="text-xs font-normal text-stone-400">{r.hint}</div>}
                  </th>
                  {cards.map((c) => (
                    <td key={c.slug} className="p-4 align-top text-stone-900">{r.get(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
