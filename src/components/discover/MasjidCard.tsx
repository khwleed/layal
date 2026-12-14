import { Link } from '@tanstack/react-router'
import type { DiscoverCard } from '../../fns/discover.functions'
import { formatDate } from '../../lib/dates'
import { DEMO_TODAY, DEMO_TIME } from '../../lib/demo'
import { formatMinutes } from '../../lib/durations'
import { time12 } from '../../lib/format'
import { formatDistance } from '../../lib/geo'
import { formatRange } from '../../lib/quran'
import { ATTENDANCE_BASIS_LABEL } from '../../lib/types'
import { ColumnsIcon, ExternalIcon, ShieldIcon, SparkIcon, UsersIcon } from '../icons'
import { cx } from '../ui'

export const nowFor = (c: { isDemo: boolean }) => (c.isDemo ? new Date(`${DEMO_TODAY}T${DEMO_TIME}:00Z`) : new Date())

export function directionsUrl(lat: number | null, lng: number | null, name: string) {
  if (lat !== null && lng !== null) return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`
}

export function VerificationBadge({ c }: { c: Pick<DiscoverCard, 'verification' | 'listing'> & { isDemo?: boolean } }) {
  if (c.isDemo)
    return (
      <span
        className="rounded-full border border-dashed border-gold/60 bg-gold-soft/55 px-2 py-0.5 text-[11px] font-medium text-gold-ink"
        title="Simulated Ramadan 2027 schedule on a real London masjid, not published by the masjid"
      >
        Sample schedule
      </span>
    )
  if (c.listing === 'directory')
    return <span className="text-[11px] font-medium text-stone-400">Schedule not published</span>
  if (c.verification === 'verified')
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand" title="Profile reviewed by the Layal team">
        <ShieldIcon size={12} /> Verified
      </span>
    )
  return <span className="text-[11px] font-medium text-stone-500">{c.verification === 'pending' ? 'Pending' : 'Published'}</span>
}

export function MasjidCard({
  c,
  active,
  onSelect,
  comparing,
  onCompare,
  portionLabel,
}: {
  c: DiscoverCard
  active: boolean
  onSelect: () => void
  comparing: boolean
  onCompare: () => void
  portionLabel?: string
}) {
  const directory = c.listing === 'directory'
  const rakaatDisplay = directory
    ? c.rakaatLastYear
      ? `${c.rakaatLastYear} rakaat (2026)`
      : c.rakaatEstimate
        ? `~${c.rakaatEstimate} rakaat (est.)`
        : null
    : `${c.rakaat} rakaat`

  const facilities: string[] = []
  if (c.sisters === 'yes') facilities.push('Sisters’ space')
  if (c.wheelchair === 'yes') facilities.push('Step-free')
  if (c.parking === 'yes') facilities.push('Parking')

  return (
    <article
      id={`card-${c.slug}`}
      onMouseEnter={onSelect}
      className={cx(
        'group relative rounded-2xl border bg-surface p-4 transition-all duration-150',
        active
          ? 'border-gold bg-surface-raised shadow-lg shadow-black/15 ring-1 ring-gold/45'
          : 'border-stone-200 hover:border-stone-300 hover:bg-surface-raised/60',
      )}
    >
      {/* Top row: Name, distance, status, start time */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] leading-snug font-semibold text-stone-900">
              <Link
                to="/m/$slug"
                params={{ slug: c.slug }}
                className="after:absolute after:inset-0 hover:text-brand focus:outline-none"
                onFocus={onSelect}
              >
                {c.name}
              </Link>
            </h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
            {c.distanceKm !== null && <span className="font-semibold text-stone-700">{formatDistance(c.distanceKm)}</span>}
            {c.area && <span className="truncate">{c.area}</span>}
            <VerificationBadge c={c} />
          </div>
        </div>

        {!directory ? (
          <div className="shrink-0 text-right">
            <div className="text-base leading-none font-bold tabular-nums text-stone-900">{c.startTime ? time12(c.startTime) : '—'}</div>
            <div className="mt-1 text-[11px] text-stone-500">
              {c.durationMin ? `~${formatMinutes(c.durationMin)}` : c.finishTime ? `ends ~${time12(c.finishTime)}` : rakaatDisplay}
            </div>
          </div>
        ) : rakaatDisplay ? (
          <span className="shrink-0 rounded-lg bg-stone-100 px-2 py-1 text-[11px] font-medium text-stone-600">{rakaatDisplay}</span>
        ) : null}
      </div>

      {/* Main body: Tonight's portion for scheduled masajid; clean single-line status for unclaimed */}
      {!directory && (
        <div className="mt-3 rounded-xl border border-stone-200/70 bg-stone-50/80 px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
            <span>Tonight · Night {c.todayNight}</span>
            {c.tonight && (
              <span className={cx('normal-case tracking-normal', c.tonight.confirmed ? 'text-brand' : 'text-stone-500')}>
                {c.tonight.confirmed ? 'Confirmed' : 'Planned'}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="text-sm font-semibold text-stone-900">
              {c.tonightCancelled
                ? 'No recitation tonight'
                : c.tonight
                  ? formatRange(c.tonight.start, c.tonight.end)
                  : c.todayNight < 1
                    ? 'Ramadan not started'
                    : 'No portion scheduled'}
            </span>
            <span className="text-xs text-stone-500">
              {[c.tonight ? `${c.tonight.pages.toFixed(1)} pp` : null, `${c.rakaat} rakaat`, c.khatmNight ? `Khatm N${c.khatmNight}` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        </div>
      )}

      {/* Contextual match / unheard highlights */}
      {c.portionMatch && portionLabel && (
        <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-gold-ink">
          <SparkIcon size={14} className="mt-0.5 shrink-0 text-gold" />
          {c.portionMatch.tonight
            ? `Recites ${formatRange(c.portionMatch.start, c.portionMatch.end)} tonight`
            : `${portionLabel}: Night ${c.portionMatch.n}, ${formatDate(c.portionMatch.date)}`}
        </p>
      )}
      {c.unheardTonight !== null && c.unheardTonight > 0 && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-brand">
          <SparkIcon size={14} className="mt-0.5 shrink-0" />
          {c.tonight && c.unheardTonight === c.tonight.end - c.tonight.start + 1
            ? `All ${c.unheardTonight} verses tonight are new to you`
            : `${c.unheardTonight} verses tonight new to you`}
        </p>
      )}

      {/* Compact secondary strip & unobtrusive actions */}
      <div className="relative z-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-stone-500">
        {c.typicalAttendance && (
          <span className="inline-flex items-center gap-1" title={ATTENDANCE_BASIS_LABEL[c.attendanceBasis]}>
            <UsersIcon size={13} /> ~{c.typicalAttendance}
          </span>
        )}
        {facilities.length > 0 && <span>{facilities.join(' · ')}</span>}
        {directory && facilities.length === 0 && !c.typicalAttendance && (
          <span className="text-[11px] text-stone-400">Open listing for address &amp; last Ramadan notes</span>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {c.lat !== null && c.lng !== null && (
            <a
              href={directionsUrl(c.lat, c.lng, c.name)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-stone-200 px-2 text-[11px] font-medium text-stone-600 transition hover:border-stone-300 hover:bg-stone-100 hover:text-stone-900"
              title={`Directions to ${c.name}`}
            >
              Directions <ExternalIcon size={11} />
            </a>
          )}
          {!directory && (
            <button
              type="button"
              onClick={onCompare}
              aria-pressed={comparing}
              className={cx(
                'inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition',
                comparing
                  ? 'border-emerald-500 bg-emerald-100 text-brand-strong'
                  : 'border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-100 hover:text-stone-900',
              )}
            >
              <ColumnsIcon size={12} /> {comparing ? 'Comparing' : 'Compare'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
