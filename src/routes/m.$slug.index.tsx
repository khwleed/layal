import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { getMasjidView, setAttendance, setFollow } from '../fns/masjid.functions'
import { formatDate } from '../lib/dates'
import { buildNights, khatmNight, personalProgress, recitedSoFar } from '../lib/view'
import { RecitationStatus } from '../components/RecitationStatus'
import { NightCalendar, juzLabel } from '../components/NightBits'
import { PlanChart } from '../components/PlanChart'
import { MasjidFacts } from '../components/MasjidFacts'
import { nowFor, directionsUrl } from '../components/discover/MasjidCard'
import { downloadIcs } from '../lib/ics'
import { freshness } from '../lib/format'
import { toNights } from '../lib/view'
import { ArrowRightIcon, BookIcon, CalendarIcon, CheckCircleIcon, ExternalIcon, ShareIcon } from '../components/icons'
import { Button, Card, Ring, cx, useAction } from '../components/ui'
import { formatRange, formatRef } from '../lib/quran'

export const Route = createFileRoute('/m/$slug/')({
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `${loaderData.masjid.name} · Layal` : 'Layal' }] }),
  component: MasjidPage,
})

function MasjidPage() {
  const view = Route.useLoaderData()
  const { masjid, viewer, todayNight } = view
  const router = useRouter()
  const nights = buildNights(masjid, view.nights, todayNight)
  const khatm = khatmNight(nights)
  const featuredN = Math.max(1, Math.min(30, todayNight))
  const featured = nights[featuredN - 1]
  const before = todayNight < 1
  const after = todayNight > 30 || (khatm !== null && todayNight > khatm)
  const progress = recitedSoFar(nights, todayNight)
  const mine = personalProgress(nights, viewer.attended)
  const { pending, run } = useAction()
  const attendedTonight = viewer.attended.includes(featuredN)
  const nightsToKhatm = khatm && !before && todayNight <= khatm ? khatm - todayNight : null

  const toggleAttend = () =>
    run(async () => {
      await setAttendance({ data: { slug: masjid.slug, n: featuredN, attended: !attendedTonight } })
      await router.invalidate()
    })

  if (masjid.listing === 'directory')
    return (
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:px-8 md:py-10">
        <div>
          <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">Unclaimed listing</div>
          <h1 className="font-display mt-1 text-3xl">{masjid.name}</h1>
          <p className="text-sm text-stone-500">{masjid.address}</p>
        </div>
        <Card className="hero-pattern overflow-hidden border-transparent bg-hero text-hero-ink">
          <p className="text-lg font-semibold">This masjid hasn’t shared its Taraweeh timetable here yet.</p>
          <p className="mt-1 text-sm text-hero-soft">
            We only show what we know. Start times, rakaat, recitation and facilities stay “Unknown” until the masjid provides them.
          </p>
          <Link to="/m/$slug/correct" params={{ slug: masjid.slug }} className="mt-4 inline-flex h-11 items-center rounded-xl bg-gold px-4 text-sm font-bold text-on-gold">
            I represent this masjid
          </Link>
        </Card>
        <MasjidFacts masjid={masjid} />
      </div>
    )

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-lg font-bold text-white">
            {masjid.name.replace(/^(masjid|the)\s+/i, '').replace(/^a[a-z]-/i, '').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="font-display truncate text-xl md:text-3xl">{masjid.name}</h1>
            <p className="truncate text-sm text-stone-500">
              {[masjid.city, masjid.taraweehTime && `Taraweeh ${masjid.taraweehTime}`, `${masjid.rakaat} rakaat`].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {viewer.role && (
            <Link to="/admin/$slug" params={{ slug: masjid.slug }} className="hidden sm:block">
              <Button variant="secondary">Manage</Button>
            </Link>
          )}
          <Button
            variant={viewer.following ? 'secondary' : 'primary'}
            disabled={pending}
            onClick={() =>
              run(async () => {
                await setFollow({ data: { slug: masjid.slug, follow: !viewer.following } })
                await router.invalidate()
              })
            }
          >
            {viewer.following ? 'Following' : 'Follow'}
          </Button>
        </div>
      </header>

      {view.updates[0] && (
        <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
          <strong>Schedule update:</strong> {view.updates[0].summary}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {after ? (
            <Card className="bg-hero text-hero-ink border-transparent p-6">
              <h2 className="text-2xl font-bold">Ramadan complete</h2>
              <p className="mt-1 text-hero-soft">
                {khatm ? `The khatm was completed on night ${khatm}.` : 'This Ramadan’s Taraweeh has finished.'} May Allah accept it from all of us.
              </p>
            </Card>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold tracking-widest text-amber-700 uppercase">
                    {before ? `Ramadan in ${1 - todayNight} day${1 - todayNight === 1 ? '' : 's'}` : formatDate(featured.date)}
                    {masjid.taraweehTime && ` · ${masjid.taraweehTime}`}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold tracking-tight md:text-5xl">{before ? 'First night' : `Night ${featuredN}`}</span>
                    {!before && <span className="text-lg font-medium text-stone-500">/ 30</span>}
                  </div>
                </div>
                <Ring value={progress} label={`${Math.round(progress * 100)}% of the Quran recited`} size={84} />
              </div>

              <TonightCard night={featured} recited={featured.actualEnd !== null} slug={masjid.slug} />

              {/* Quick Yesterday / Tonight / Tomorrow + Directions + Calendar */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {featuredN > 1 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: masjid.slug, n: String(featuredN - 1) }}
                    className="rounded-xl border border-stone-200 bg-surface px-3 py-1.5 font-medium text-stone-600 hover:border-stone-300 hover:text-stone-900"
                  >
                    ← Night {featuredN - 1}
                  </Link>
                )}
                {featuredN < 30 && (
                  <Link
                    to="/m/$slug/night/$n"
                    params={{ slug: masjid.slug, n: String(featuredN + 1) }}
                    className="rounded-xl border border-stone-200 bg-surface px-3 py-1.5 font-medium text-stone-600 hover:border-stone-300 hover:text-stone-900"
                  >
                    Tomorrow (Night {featuredN + 1}) →
                  </Link>
                )}
                {masjid.lat !== null && masjid.lng !== null && (
                  <a
                    href={directionsUrl(masjid.lat, masjid.lng, masjid.name)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-surface px-3 py-1.5 font-medium text-stone-600 hover:border-stone-300 hover:text-stone-900"
                  >
                    Directions <ExternalIcon size={12} />
                  </a>
                )}
                {featured.end !== null && !featured.cancelled && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadIcs(`layal-${masjid.slug}-night-${featuredN}.ics`, [
                        {
                          uid: `layal-${masjid.slug}-n${featuredN}`,
                          title: `Taraweeh · ${masjid.name} (Night ${featuredN})`,
                          description: `Recitation: ${formatRange(featured.start, featured.end!)} (Layal)`,
                          location: masjid.address || masjid.name,
                          date: featured.date,
                          startTime: masjid.startTime,
                          durationMin: masjid.durationMin,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-surface px-3 py-1.5 font-medium text-stone-600 hover:border-stone-300 hover:text-stone-900"
                  >
                    <CalendarIcon size={12} /> Add to calendar
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Tile to={{ slug: masjid.slug, n: String(featuredN) }} icon={<BookIcon />} label="Read along" />
                {before ? (
                  <ShareTile name={masjid.name} />
                ) : viewer.signedIn ? (
                  <button
                    onClick={toggleAttend}
                    disabled={pending}
                    aria-pressed={attendedTonight}
                    className={cx(
                      'flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 text-sm font-bold transition disabled:opacity-60',
                      attendedTonight ? 'border-emerald-600 bg-emerald-700 text-white' : 'border-gold bg-gold-soft text-gold-ink hover:brightness-105',
                    )}
                  >
                    <CheckCircleIcon size={24} />
                    {attendedTonight ? 'Attended' : 'I was there'}
                  </button>
                ) : (
                  <Link
                    to="/signup"
                    search={{ redirect: `/m/${masjid.slug}` }}
                    className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-gold bg-gold-soft text-sm font-bold text-gold-ink"
                  >
                    <CheckCircleIcon size={24} />
                    I was there
                  </Link>
                )}
                {!before && <ShareTile name={masjid.name} />}
                {before && <CalendarTile />}
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex items-center gap-4">
              <Ring value={progress} size={56} stroke={7} label="Masjid progress" showValue={false} />
              <div className="flex-1">
                <div className="text-2xl font-extrabold">{Math.round(progress * 100)}%</div>
                <div className="text-sm text-stone-500">recited by the masjid</div>
              </div>
              {nightsToKhatm !== null && (
                <div className="rounded-xl bg-emerald-100 px-3 py-2 text-center">
                  <div className="text-xl font-extrabold text-brand-strong">{nightsToKhatm}</div>
                  <div className="text-[11px] font-medium text-brand-strong">to khatm</div>
                </div>
              )}
            </div>
            {viewer.signedIn ? (
              <Link to="/me" className="flex items-center gap-4 rounded-xl transition hover:bg-stone-50">
                <Ring value={mine} size={56} stroke={7} label="Your progress" showValue={false} trackClass="stroke-amber-100" barClass="stroke-gold" />
                <div className="flex-1">
                  <div className="text-2xl font-extrabold">{Math.round(mine * 100)}%</div>
                  <div className="text-sm text-stone-500">heard by you · {viewer.attended.length} nights</div>
                </div>
                <ArrowRightIcon size={18} className="text-stone-400" />
              </Link>
            ) : (
              <Link
                to="/signup"
                search={{ redirect: `/m/${masjid.slug}` }}
                className="flex items-center justify-between rounded-xl bg-stone-100 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-200"
              >
                Track your nights and streak
                <ArrowRightIcon size={18} />
              </Link>
            )}
          </Card>

          <Card>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-semibold">Ramadan plan</h2>
              <span className="text-xs text-stone-500">{freshness(masjid.scheduleUpdatedAt, nowFor(masjid))}</span>
            </div>
            <PlanChart nights={toNights(view.nights)} startAyah={masjid.startAyah} todayNight={todayNight} firstNightDate={masjid.firstNightDate} slug={masjid.slug} height={130} />
          </Card>

          <MasjidFacts masjid={masjid} />

          {view.announcements.length > 0 && (
            <Card>
              <h2 className="mb-3 font-semibold">Announcements</h2>
              <ul className="space-y-3">
                {view.announcements.map((a) => (
                  <li key={a.id} className="rounded-xl bg-stone-50 px-3 py-2.5">
                    <p className="whitespace-pre-wrap text-sm">{a.body}</p>
                    <p className="mt-1 text-xs text-stone-500">{a.author} · {formatDate(a.createdAt.slice(0, 10))}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <section id="calendar" className="mt-8 scroll-mt-20">
        <h2 className="mb-3 text-lg font-bold">Ramadan calendar</h2>
        <NightCalendar slug={masjid.slug} nights={nights} attended={viewer.attended} khatm={khatm} />
      </section>
    </div>
  )
}

type Night = ReturnType<typeof buildNights>[number]

function TonightCard({ night, recited, slug }: { night: Night; recited: boolean; slug: string }) {
  return (
    <Link
      to="/m/$slug/night/$n"
      params={{ slug, n: String(night.n) }}
      className="hero-pattern block overflow-hidden rounded-3xl bg-hero p-5 text-hero-ink shadow-lg shadow-black/20 transition hover:brightness-110 md:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-widest text-hero-soft uppercase">{recited ? 'Recited tonight' : 'Tonight'}</span>
        <RecitationStatus night={night} onHero />
      </div>
      {night.cancelled || night.end === null ? (
        <div className="mt-2 text-2xl font-bold">No recitation tonight</div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-bold leading-tight md:text-3xl">
            <span>{formatRef(night.start)}</span>
            <ArrowRightIcon size={22} className="text-hero-soft" />
            <span>{formatRef(night.end)}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-sm font-medium">
            <Chip>{juzLabel(night.start, night.end)}</Chip>
            <Chip>{Math.round(night.pages)} pages</Chip>
            <Chip>{night.rakaat} rakaat</Chip>
          </div>
          {(night.imamName || night.note) && (
            <div className="mt-4 flex items-center gap-3 border-t border-white/15 pt-4 text-sm">
              {night.imamName && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-bold text-on-gold">
                  {night.imamName.replace(/^imam\s+/i, '').charAt(0)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                {night.imamName && <span className="font-semibold">{night.imamName}</span>}
                {night.note && <span className="mt-0.5 line-clamp-1 text-hero-soft">{night.note}</span>}
              </span>
            </div>
          )}
        </>
      )}
    </Link>
  )
}

const Chip = ({ children }: { children: ReactNode }) => <span className="rounded-full bg-white/15 px-3 py-1">{children}</span>

const tileClass =
  'flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-surface text-sm font-semibold text-stone-800 transition hover:border-emerald-500'

function Tile({ to, icon, label }: { to: { slug: string; n: string }; icon: ReactNode; label: string }) {
  return (
    <Link to="/m/$slug/night/$n" params={to} className={tileClass}>
      <span className="text-brand">{icon}</span>
      {label}
    </Link>
  )
}

function CalendarTile() {
  return (
    <a href="#calendar" className={tileClass}>
      <span className="text-brand">
        <BookIcon />
      </span>
      Calendar
    </a>
  )
}

function ShareTile({ name }: { name: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: `${name} · Taraweeh`, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {}
  }
  return (
    <button onClick={share} className={tileClass}>
      <span className="text-brand">
        <ShareIcon />
      </span>
      {copied ? 'Link copied' : 'Share'}
    </button>
  )
}
