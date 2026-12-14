import { Link } from '@tanstack/react-router'
import type { getHome } from '../../fns/discover.functions'
import { formatDate } from '../../lib/dates'
import { time12 } from '../../lib/format'
import { formatRange } from '../../lib/quran'
import { estimates, formatMinutes } from '../../lib/durations'
import { ArrowRightIcon, BookIcon, SparkIcon } from '../icons'

type Home = NonNullable<Awaited<ReturnType<typeof getHome>>>

/** For someone who follows a masjid: tonight at a glance, and the one action that matters (prepare). */
export function TonightPanel({ home }: { home: Home }) {
  const p = home.primary
  if (!p) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-surface p-4 text-sm text-stone-600">
        Follow a masjid, or record a night you prayed, and tonight’s portion will appear here every evening.
      </div>
    )
  }
  const t = p.tonight
  const prep = t ? estimates(t.start, t.end) : null
  const j = home.journey
  return (
    <section aria-labelledby="tonight-h" className="hero-pattern overflow-hidden rounded-2xl bg-hero text-hero-ink">
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-hero-soft uppercase">
          <span>
            Tonight{p.todayNight >= 1 ? ` · Night ${p.todayNight}` : ''}
            {p.date ? ` · ${formatDate(p.date)}` : ''}
          </span>
          {p.isDemo && (
            <span className="rounded-full border border-gold/45 bg-gold/15 px-2 py-0.5 text-[10px] tracking-normal text-gold normal-case">
              Sample schedule
            </span>
          )}
        </div>
        <h2 id="tonight-h" className="font-display mt-1 text-2xl leading-tight">
          {p.name}
        </h2>
        <p className="mt-1 text-sm text-hero-soft">
          {p.startTime ? `Taraweeh ${time12(p.startTime)}` : p.taraweehTime || 'Start time not published'}
          {p.durationMin ? ` · usually about ${formatMinutes(p.durationMin)}` : ''} · {p.rakaat} rakaat
        </p>

        {p.tonightCancelled ? (
          <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm">The masjid has cancelled Taraweeh tonight.</p>
        ) : t ? (
          <div className="mt-4 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-display text-xl text-gold">{formatRange(t.start, t.end)}</span>
              <span className="text-xs font-semibold tracking-wider text-hero-soft uppercase">{t.confirmed ? 'Recited · confirmed by the masjid' : 'Planned'}</span>
            </div>
            <p className="mt-1 text-sm text-hero-soft">
              {t.pages.toFixed(1)} pages
              {prep ? ` · about ${formatMinutes(prep.readMin)} to read beforehand` : ''}
              {p.unheardTonight ? ` · ${p.unheardTonight} verses you haven’t heard yet` : p.unheardTonight === 0 ? ' · all of it already heard' : ''}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-hero-soft">No recitation planned tonight.</p>
        )}

        {p.notice && (
          <p className="mt-4 flex gap-2 rounded-xl bg-gold/15 px-3 py-2 text-sm text-hero-ink">
            <SparkIcon size={16} className="mt-0.5 shrink-0 text-gold" />
            <span>
              <span className="font-semibold">From the masjid: </span>
              {p.notice.summary}
            </span>
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {t && p.todayNight >= 1 && (
            <Link
              to="/m/$slug/night/$n"
              params={{ slug: p.slug, n: String(p.todayNight) }}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-bold text-on-gold hover:brightness-105"
            >
              <BookIcon size={18} /> Prepare for tonight
            </Link>
          )}
          <Link to="/m/$slug" params={{ slug: p.slug }} className="inline-flex h-12 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-hero-ink hover:bg-white/10">
            Full schedule <ArrowRightIcon size={16} />
          </Link>
        </div>
      </div>

      {j && (
        <Link to="/me" className="flex items-center gap-4 border-t border-white/10 bg-black/15 px-5 py-3 text-sm hover:bg-black/25">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div className="h-full bg-emerald-400" style={{ width: `${j.confirmedPct}%`, float: 'left' }} />
            <div className="bg-stripes h-full bg-emerald-300/60" style={{ width: `${Math.max(0, j.heardPct - j.confirmedPct)}%`, float: 'left' }} />
            <div className="h-full bg-gold" style={{ width: `${j.readPct}%`, float: 'left' }} />
          </div>
          <span className="shrink-0 text-hero-soft">
            <strong className="text-hero-ink">{j.heardPct}%</strong> heard · {j.nights} {j.nights === 1 ? 'night' : 'nights'}
          </span>
          <ArrowRightIcon size={16} className="shrink-0 text-hero-soft" />
        </Link>
      )}

      {home.others.length > 0 && (
        <div className="border-t border-white/10 px-5 py-3 text-xs text-hero-soft">
          Also tonight:{' '}
          {home.others.map((o, i) => (
            <span key={o.slug}>
              {i > 0 && ' · '}
              <Link to="/m/$slug/night/$n" params={{ slug: o.slug, n: String(o.todayNight) }} className="font-semibold text-hero-ink underline-offset-2 hover:underline">
                {o.name}
              </Link>
              {o.tonight ? ` (${formatRange(o.tonight.start, o.tonight.end)})` : ''}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
