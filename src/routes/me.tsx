import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { getMyDashboard } from '../fns/masjid.functions'
import { buildNights, personalProgress, recitedSoFar, streak } from '../lib/view'
import { rangeLabel } from '../components/NightBits'
import { ArrowRightIcon, ChevronRightIcon, FlameIcon } from '../components/icons'
import { Card, Ring, cx } from '../components/ui'

export const Route = createFileRoute('/me')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/login', search: { redirect: '/me' } })
  },
  loader: () => getMyDashboard(),
  head: () => ({ meta: [{ title: 'My Ramadan · Taraweeh Tracker' }] }),
  component: Me,
})

function Me() {
  const { user, masjids } = Route.useLoaderData()
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 md:px-8 md:py-8">
      <div>
        <div className="text-xs font-semibold tracking-widest text-amber-700 uppercase">My Ramadan</div>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Assalamu alaikum, {user.name}</h1>
      </div>
      {masjids.length === 0 && (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-stone-600">You aren’t following a masjid yet.</p>
          <Link to="/masajid" className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
            Find your masjid <ArrowRightIcon size={18} />
          </Link>
        </Card>
      )}
      {masjids.map((view) => {
        const nights = buildNights(view.masjid, view.nights, view.todayNight)
        const att = view.viewer.attended
        const mine = personalProgress(nights, att)
        const theirs = recitedSoFar(nights, view.todayNight)
        const s = streak(att, view.todayNight)
        const missed = nights.filter((x) => x.end !== null && x.n < view.todayNight && !att.includes(x.n))
        const missedPages = missed.reduce((t, x) => t + x.pages, 0)
        return (
          <section key={view.masjid.slug} className="space-y-4">
            <Link to="/m/$slug" params={{ slug: view.masjid.slug }} className="inline-flex items-center gap-2 text-lg font-bold hover:text-brand">
              {view.masjid.name} <ChevronRightIcon size={18} className="text-stone-400" />
            </Link>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="flex items-center gap-6">
                <div className="relative">
                  <Ring value={theirs} size={128} stroke={11} label={`Masjid has recited ${Math.round(theirs * 100)}%`} showValue={false} />
                  <Ring
                    value={mine}
                    size={92}
                    stroke={11}
                    label={`You have heard ${Math.round(mine * 100)}%`}
                    showValue={false}
                    trackClass="stroke-amber-100"
                    barClass="stroke-gold"
                    className="absolute top-[18px] left-[18px]"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="text-3xl font-extrabold text-amber-700">{Math.round(mine * 100)}%</div>
                    <div className="text-sm text-stone-500">you heard</div>
                  </div>
                  <div>
                    <div className="text-3xl font-extrabold text-brand">{Math.round(theirs * 100)}%</div>
                    <div className="text-sm text-stone-500">masjid recited</div>
                  </div>
                </div>
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FlameIcon size={26} className="text-amber-700" />
                    <span className="text-3xl font-extrabold">{s.current}</span>
                    <span className="text-stone-500">night streak</span>
                  </div>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">Best {s.best}</span>
                </div>
                <AttendanceStrip attended={att} todayNight={view.todayNight} />
                <div className="grid grid-cols-3 gap-2">
                  <Milestone n={10} done={att.length >= 10} />
                  <Milestone n={20} done={att.length >= 20} />
                  <Milestone n={30} done={att.length >= 30} />
                </div>
              </Card>
            </div>

            {missed.length > 0 && (
              <Card>
                <div className="mb-3 flex items-baseline justify-between">
                  <h3 className="font-bold">Catch up</h3>
                  <span className="text-sm text-stone-500">
                    {missed.length} night{missed.length === 1 ? '' : 's'} · {Math.round(missedPages)} pages
                  </span>
                </div>
                <ul className="grid gap-2 md:grid-cols-2">
                  {missed.map((x) => (
                    <li key={x.n}>
                      <Link
                        to="/m/$slug/night/$n"
                        params={{ slug: view.masjid.slug, n: String(x.n) }}
                        className="flex min-h-14 items-center gap-3 rounded-xl border border-stone-200 px-4 transition hover:border-emerald-500"
                      >
                        <span className="w-9 text-sm font-bold text-stone-500">N{x.n}</span>
                        <span className="flex-1 text-sm font-medium">{rangeLabel(x)}</span>
                        <ChevronRightIcon size={18} className="text-brand" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        )
      })}
    </div>
  )
}

function Milestone({ n, done }: { n: number; done: boolean }) {
  return (
    <div
      className={cx(
        'rounded-xl px-2 py-2 text-center',
        done ? 'bg-emerald-700 text-white' : 'border border-dashed border-stone-300 text-stone-500',
      )}
    >
      <div className="text-lg font-extrabold">{n}</div>
      <div className="text-[11px] font-medium">nights</div>
    </div>
  )
}

function AttendanceStrip({ attended, todayNight }: { attended: number[]; todayNight: number }) {
  const set = new Set(attended)
  return (
    <div className="grid grid-cols-10 gap-1.5" aria-label={`Attended ${attended.length} of 30 nights`}>
      {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          title={`Night ${n}${set.has(n) ? ' — attended' : ''}`}
          className={cx(
            'flex aspect-square items-center justify-center rounded-lg text-[11px] font-semibold',
            set.has(n)
              ? 'bg-emerald-700 text-white'
              : n < todayNight
                ? 'bg-stone-200 text-stone-500'
                : n === todayNight
                  ? 'border-2 border-gold text-amber-700'
                  : 'bg-stone-100 text-stone-400',
          )}
        >
          {n}
        </span>
      ))}
    </div>
  )
}
