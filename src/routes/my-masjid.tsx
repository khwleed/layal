import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowRightIcon, BookIcon, ExternalIcon, MapPinIcon } from '../components/icons'
import { cx } from '../components/ui'
import { getMyMasjids } from '../fns/discover.functions'
import { formatMinutes } from '../lib/durations'
import { time12 } from '../lib/format'
import { formatRange } from '../lib/quran'
import { directionsUrl } from '../components/discover/MasjidCard'

export const Route = createFileRoute('/my-masjid')({
  loader: () => getMyMasjids(),
  head: () => ({ meta: [{ title: 'My Masjid — Layal' }] }),
  component: MyMasjid,
})

function MyMasjid() {
  const j = Route.useLoaderData()
  const [selectedSlug, setSelectedSlug] = useState<string | null>(j.followed[0]?.slug ?? null)
  const active = j.followed.find((m) => m.slug === selectedSlug) ?? j.followed[0] ?? null

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 md:px-8 md:py-12">
      <header className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl tracking-tight text-stone-900">My Masjid</h1>
          {active && (
            <p className="mt-1 text-sm text-stone-500">
              Night {active.todayNight} of Ramadan
            </p>
          )}
        </div>
        <Link
          to="/discover"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100"
        >
          <MapPinIcon size={14} className="text-stone-400" /> Discover masajid
        </Link>
      </header>

      {!active ? (
        <section className="rounded-2xl bg-surface px-6 py-12 text-center">
          <h2 className="font-display text-2xl text-stone-900">Follow your local masjid</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone-500">
            See tonight’s start time, Quran portion and schedule updates in one place every evening.
          </p>
          <Link
            to="/discover"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-stone-900 px-5 text-sm font-medium text-page transition hover:opacity-90"
          >
            Find your masjid <ArrowRightIcon size={15} />
          </Link>
        </section>
      ) : (
        <>
          {j.followed.length > 1 && (
            <div
              role="tablist"
              aria-label="Followed masajid"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
            >
              {j.followed.map((m) => {
                const isSelected = m.slug === active.slug
                return (
                  <button
                    key={m.slug}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedSlug(m.slug)}
                    className={cx(
                      'shrink-0 rounded-xl px-3.5 py-2 text-xs font-medium transition',
                      isSelected
                        ? 'bg-stone-900 text-page'
                        : 'bg-surface text-stone-600 hover:bg-surface-raised hover:text-stone-900',
                    )}
                  >
                    {m.name}
                  </button>
                )
              })}
            </div>
          )}

          <section className="hero-pattern rounded-3xl bg-surface p-6 md:p-9">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-stone-400">Tonight · Night {active.todayNight}</p>
                <h2 className="mt-1.5 text-2xl leading-snug font-medium text-stone-900 md:text-3xl">
                  {active.name}
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  {[
                    active.area,
                    `${active.rakaat} rakaat`,
                    active.durationMin ? `~${formatMinutes(active.durationMin)}` : null,
                    active.khatmNight ? `Khatm Night ${active.khatmNight}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {active.startTime && (
                <div className="shrink-0 text-right">
                  <div className="text-xs text-stone-400">Taraweeh</div>
                  <div className="mt-0.5 text-2xl font-medium text-gold tabular-nums">
                    {time12(active.startTime)}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 border-t border-stone-200/60 pt-6">
              <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                <span>Tonight’s recitation</span>
                {active.tonight && (
                  <span>{active.tonight.confirmed ? 'Confirmed' : 'Planned'}</span>
                )}
              </div>
              <div className="mt-1.5 text-xl font-medium text-brand md:text-2xl">
                {active.tonight
                  ? formatRange(active.tonight.start, active.tonight.end)
                  : active.tonightCancelled
                    ? 'No recitation tonight'
                    : 'Schedule not published'}
              </div>
              {active.tonight && (
                <p className="mt-1 text-xs text-stone-500">{active.tonight.pages.toFixed(1)} mushaf pages</p>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {active.tonight && active.todayNight >= 1 && (
                <Link
                  to="/m/$slug/night/$n"
                  params={{ slug: active.slug, n: String(active.todayNight) }}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-stone-900 px-5 text-sm font-medium text-page transition hover:opacity-90"
                >
                  <BookIcon size={16} /> Prepare for tonight
                </Link>
              )}
              <Link
                to="/m/$slug"
                params={{ slug: active.slug }}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-4 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              >
                Full schedule <ArrowRightIcon size={14} />
              </Link>
              {active.lat !== null && active.lng !== null && (
                <a
                  href={directionsUrl(active.lat, active.lng, active.name)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center gap-1.5 px-2 text-sm text-stone-500 transition hover:text-stone-900"
                >
                  Directions <ExternalIcon size={13} />
                </a>
              )}
            </div>

            {active.todayNight >= 1 && active.todayNight <= 30 && (
              <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-stone-200/60 pt-5 text-xs text-stone-500">
                {active.todayNight > 1 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: active.slug, n: String(active.todayNight - 1) }}
                    className="transition hover:text-stone-900"
                  >
                    ← Night {active.todayNight - 1}
                  </Link>
                )}
                <Link
                  to="/m/$slug/night/$n"
                  params={{ slug: active.slug, n: String(active.todayNight) }}
                  className="font-medium text-stone-900"
                >
                  Tonight (Night {active.todayNight})
                </Link>
                {active.todayNight < 30 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: active.slug, n: String(active.todayNight + 1) }}
                    className="transition hover:text-stone-900"
                  >
                    Night {active.todayNight + 1} →
                  </Link>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
