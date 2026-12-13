import { Link, createFileRoute } from '@tanstack/react-router'
import { getJourney } from '../fns/discover.functions'
import { formatRange } from '../lib/quran'
import { time12 } from '../lib/format'
import { ArrowRightIcon } from '../components/icons'
import { VerificationBadge } from '../components/discover/MasjidCard'

export const Route = createFileRoute('/my-masjid')({
  loader: () => getJourney(),
  head: () => ({ meta: [{ title: 'My Masjid · Taraweeh Tracker' }] }),
  component: MyMasjid,
})

function MyMasjid() {
  const j = Route.useLoaderData()
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <h1 className="font-display text-3xl">My masajid</h1>
      <p className="mt-1 text-sm text-stone-500">The masajid you follow, with tonight’s recitation at each.</p>
      {!j || j.followed.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-stone-300 p-6 text-center">
          <p className="text-stone-600">{j ? 'You aren’t following a masjid yet.' : 'Sign in or explore the demo to follow masajid.'}</p>
          <Link to="/" className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
            Find a masjid <ArrowRightIcon size={18} />
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {j.followed.map((c) => (
            <li key={c.slug}>
              <Link to="/m/$slug" params={{ slug: c.slug }} className="block rounded-2xl border border-stone-200 bg-surface p-5 transition hover:border-stone-300">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{c.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                      <span>{c.area}</span> <VerificationBadge c={c} />
                    </div>
                  </div>
                  <div className="text-right text-sm font-semibold">{c.startTime ? time12(c.startTime) : ''}</div>
                </div>
                <div className="mt-3 text-sm">
                  <span className="text-stone-500">Night {c.todayNight}: </span>
                  <span className="font-semibold">{c.tonight ? formatRange(c.tonight.start, c.tonight.end) : c.tonightCancelled ? 'No recitation' : 'Nothing planned'}</span>
                  {c.tonight && <span className="text-stone-500"> · {c.tonight.confirmed ? 'confirmed' : 'planned'}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
