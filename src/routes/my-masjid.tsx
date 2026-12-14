import { Link, createFileRoute } from '@tanstack/react-router'
import { getMyMasjids } from '../fns/discover.functions'
import { formatRange } from '../lib/quran'
import { formatMinutes } from '../lib/durations'
import { time12 } from '../lib/format'
import { ArrowRightIcon, BookIcon, ExternalIcon, MapPinIcon } from '../components/icons'
import { VerificationBadge, directionsUrl } from '../components/discover/MasjidCard'

export const Route = createFileRoute('/my-masjid')({
  loader: () => getMyMasjids(),
  head: () => ({ meta: [{ title: 'My Masjid · Layal' }] }),
  component: MyMasjid,
})

function MyMasjid() {
  const j = Route.useLoaderData()
  const [primary, ...rest] = j.followed

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-8 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-stone-900">My Masjid</h1>
          <p className="mt-1 text-sm text-stone-500">Tonight’s Taraweeh at the masajid you follow.</p>
        </div>
        <Link
          to="/discover"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-surface px-3.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
        >
          <MapPinIcon size={16} className="text-brand" /> Follow another masjid
        </Link>
      </div>

      {!primary ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-surface/60 p-10 text-center">
          <p className="font-display text-xl text-stone-900">No masjid followed yet</p>
          <p className="mt-1 text-sm text-stone-500">Follow your local masjid to see tonight’s time, Quran portion and imam updates here every evening.</p>
          <Link
            to="/discover"
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-bold text-on-gold transition hover:brightness-105"
          >
            Find your masjid <ArrowRightIcon size={17} />
          </Link>
        </div>
      ) : (
        <>
          {/* Primary masjid nightly hero */}
          <section className="hero-pattern overflow-hidden rounded-3xl border border-gold/25 bg-hero p-6 text-hero-ink shadow-xl md:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-widest text-hero-soft uppercase">
                  <span>Tonight · Night {primary.todayNight}</span>
                  {primary.isDemo && (
                    <span className="rounded-full border border-gold/50 bg-gold/15 px-2 py-0.5 text-[10px] tracking-normal text-gold normal-case">
                      Sample schedule
                    </span>
                  )}
                </div>
                <h2 className="font-display mt-2 text-2xl leading-tight md:text-3xl">{primary.name}</h2>
                <p className="mt-1 text-sm text-hero-soft">
                  {[
                    primary.startTime ? `Taraweeh ${time12(primary.startTime)}` : null,
                    primary.durationMin ? `~${formatMinutes(primary.durationMin)}` : null,
                    `${primary.rakaat} rakaat`,
                    primary.khatmNight ? `Khatm Night ${primary.khatmNight}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {primary.startTime && (
                <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-right backdrop-blur">
                  <div className="text-[11px] font-semibold tracking-wider text-hero-soft uppercase">Starts</div>
                  <div className="font-display text-2xl tabular-nums text-gold">{time12(primary.startTime)}</div>
                </div>
              )}
            </div>

            <div className="mt-5 rounded-2xl border border-white/12 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-hero-soft">
                <span>Tonight’s recitation</span>
                {primary.tonight && (
                  <span className="font-semibold text-gold">{primary.tonight.confirmed ? 'Confirmed' : 'Planned'}</span>
                )}
              </div>
              <div className="font-display mt-1 text-xl text-hero-ink md:text-2xl">
                {primary.tonight
                  ? formatRange(primary.tonight.start, primary.tonight.end)
                  : primary.tonightCancelled
                    ? 'No recitation tonight'
                    : 'Schedule not published'}
              </div>
              {primary.tonight && (
                <div className="mt-1 text-xs text-hero-soft">{primary.tonight.pages.toFixed(1)} mushaf pages</div>
              )}
            </div>

            {/* Yesterday / Tonight / Tomorrow intuitive navigation */}
            {primary.todayNight >= 1 && primary.todayNight <= 30 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                {primary.todayNight > 1 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: primary.slug, n: String(primary.todayNight - 1) }}
                    className="rounded-xl border border-white/15 px-3 py-1.5 text-hero-soft transition hover:bg-white/10 hover:text-hero-ink"
                  >
                    ← Yesterday (Night {primary.todayNight - 1})
                  </Link>
                )}
                <Link
                  to="/m/$slug/night/$n"
                  params={{ slug: primary.slug, n: String(primary.todayNight) }}
                  className="rounded-xl border border-gold/50 bg-gold/15 px-3 py-1.5 font-semibold text-gold"
                >
                  Tonight (Night {primary.todayNight})
                </Link>
                {primary.todayNight < 30 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: primary.slug, n: String(primary.todayNight + 1) }}
                    className="rounded-xl border border-white/15 px-3 py-1.5 text-hero-soft transition hover:bg-white/10 hover:text-hero-ink"
                  >
                    Tomorrow (Night {primary.todayNight + 1}) →
                  </Link>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {primary.tonight && primary.todayNight >= 1 && (
                <Link
                  to="/m/$slug/night/$n"
                  params={{ slug: primary.slug, n: String(primary.todayNight) }}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-bold text-on-gold transition hover:brightness-105"
                >
                  <BookIcon size={18} /> Prepare for tonight
                </Link>
              )}
              <Link
                to="/m/$slug"
                params={{ slug: primary.slug }}
                className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/20 px-4 text-sm font-semibold text-hero-ink transition hover:bg-white/10"
              >
                Full calendar <ArrowRightIcon size={15} />
              </Link>
              {primary.lat !== null && primary.lng !== null && (
                <a
                  href={directionsUrl(primary.lat, primary.lng, primary.name)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-12 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium text-hero-soft transition hover:bg-white/10 hover:text-hero-ink"
                >
                  Directions <ExternalIcon size={14} />
                </a>
              )}
            </div>
          </section>

          {/* Other followed masajid */}
          {rest.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold tracking-wider text-stone-500 uppercase">Also following</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {rest.map((c) => (
                  <li key={c.slug} className="rounded-2xl border border-stone-200 bg-surface p-4 transition hover:border-stone-300">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to="/m/$slug" params={{ slug: c.slug }} className="block truncate font-semibold text-stone-900 hover:text-brand">
                          {c.name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                          <span>{c.area}</span>
                          <VerificationBadge c={c} />
                        </div>
                      </div>
                      <div className="shrink-0 text-right text-sm font-bold tabular-nums">{c.startTime ? time12(c.startTime) : ''}</div>
                    </div>
                    <div className="mt-3 text-sm text-stone-700">
                      <span className="text-stone-500">Night {c.todayNight}: </span>
                      <span className="font-medium">
                        {c.tonight ? formatRange(c.tonight.start, c.tonight.end) : c.tonightCancelled ? 'No recitation' : 'Not published'}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs">
                      {c.tonight && c.todayNight >= 1 && (
                        <Link
                          to="/m/$slug/night/$n"
                          params={{ slug: c.slug, n: String(c.todayNight) }}
                          className="font-semibold text-brand hover:underline"
                        >
                          Prepare →
                        </Link>
                      )}
                      {c.lat !== null && c.lng !== null && (
                        <a
                          href={directionsUrl(c.lat, c.lng, c.name)}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto inline-flex items-center gap-1 text-stone-500 hover:text-stone-900"
                        >
                          Directions <ExternalIcon size={11} />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
