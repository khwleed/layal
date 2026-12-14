import { Link } from '@tanstack/react-router'
import type { DiscoverCard } from '../../fns/discover.functions'
import { formatDate } from '../../lib/dates'
import { DEMO_TODAY, DEMO_TIME } from '../../lib/demo'
import { freshness, time12 } from '../../lib/format'
import { formatDistance } from '../../lib/geo'
import { formatRange } from '../../lib/quran'
import { ATTENDANCE_BASIS_LABEL } from '../../lib/types'
import { CheckIcon, ColumnsIcon, ShieldIcon, SparkIcon, UsersIcon } from '../icons'
import { cx } from '../ui'

export const nowFor = (c: { isDemo: boolean }) => (c.isDemo ? new Date(`${DEMO_TODAY}T${DEMO_TIME}:00Z`) : new Date())

export function VerificationBadge({ c }: { c: Pick<DiscoverCard, 'verification' | 'listing'> & { isDemo?: boolean } }) {
  if (c.isDemo)
    return (
      <span className="rounded-full border border-dashed border-gold/70 bg-gold-soft/60 px-2 py-0.5 text-[11px] font-medium text-gold-ink" title="Real masjid; the Taraweeh schedule shown is simulated for the demo">
        Demo schedule
      </span>
    )
  if (c.listing === 'directory')
    return <span className="rounded-full border border-dashed border-stone-300 px-2 py-0.5 text-[11px] font-medium text-stone-500">Unclaimed listing</span>
  if (c.verification === 'verified')
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand" title="Profile reviewed by the Taraweeh Tracker team">
        <ShieldIcon size={13} /> Verified
      </span>
    )
  return <span className="text-[11px] font-medium text-stone-500">{c.verification === 'pending' ? 'Verification pending' : 'Not yet verified'}</span>
}

export function MasjidCard({
  c,
  active,
  onSelect,
  comparing = false,
  onCompare,
  portionLabel,
  pick,
}: {
  c: DiscoverCard
  active: boolean
  onSelect: () => void
  comparing?: boolean
  onCompare?: () => void
  portionLabel?: string
  /** Pick mode, for choosing masajid to follow: the card toggles selection instead of opening the masjid page. */
  pick?: { selected: boolean; onToggle: () => void }
}) {
  const directory = c.listing === 'directory'
  return (
    <article
      id={`card-${c.slug}`}
      onMouseEnter={onSelect}
      className={cx(
        'group relative rounded-2xl border bg-surface p-4 transition',
        pick?.selected
          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
          : active
            ? 'border-gold shadow-lg shadow-black/10 ring-1 ring-gold/40'
            : 'border-stone-200 hover:border-stone-300',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base leading-snug font-semibold">
            {pick ? (
              <button type="button" aria-pressed={pick.selected} onClick={pick.onToggle} onFocus={onSelect} className="text-left after:absolute after:inset-0 hover:text-brand focus:outline-none">
                {c.name}
              </button>
            ) : (
              <Link to="/m/$slug" params={{ slug: c.slug }} className="after:absolute after:inset-0 hover:text-brand focus:outline-none" onFocus={onSelect}>
                {c.name}
              </Link>
            )}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
            {c.distanceKm !== null && <span className="font-semibold text-stone-700">{formatDistance(c.distanceKm)}</span>}
            <span className="truncate">{c.area}</span>
            <VerificationBadge c={c} />
            {c.sandbox && <span className="font-semibold text-gold-ink">Your demo copy</span>}
          </p>
        </div>
        {!directory && (
          <div className="shrink-0 text-right">
            <div className="text-lg leading-none font-bold tabular-nums">{c.startTime ? time12(c.startTime) : '—'}</div>
            <div className="mt-1 text-[11px] text-stone-500">{c.finishTime ? `ends ~${time12(c.finishTime)}` : c.startTime ? 'finish time unknown' : 'start time unknown'}</div>
          </div>
        )}
      </div>

      {directory ? (
        <>
          <p className="mt-3 text-sm text-stone-600">This masjid hasn’t shared a Taraweeh timetable here. Details are unknown rather than guessed.</p>
          {c.rakaatLastYear && <p className="mt-1.5 text-sm font-medium">Last Ramadan: {c.rakaatLastYear} rakaat <span className="text-xs font-normal text-stone-500">(see the masjid page for the source)</span></p>}
          {!c.rakaatLastYear && c.rakaatEstimate && (
            <p className="mt-1.5 text-sm">
              About {c.rakaatEstimate} rakaat <span className="text-xs text-stone-500">(estimate, not confirmed by the masjid)</span>
            </p>
          )}
        </>
      ) : (
        <>
          <div className="mt-3 rounded-xl bg-stone-50 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
              <span>Tonight · night {c.todayNight}</span>
              {c.tonight && <span className={cx('normal-case tracking-normal', c.tonight.confirmed ? 'text-brand' : 'text-stone-500')}>{c.tonight.confirmed ? 'Confirmed' : 'Planned'}</span>}
            </div>
            <div className="mt-0.5 text-[15px] font-semibold">
              {c.tonightCancelled ? 'No recitation tonight' : c.tonight ? formatRange(c.tonight.start, c.tonight.end) : c.todayNight < 1 ? 'Ramadan hasn’t started' : 'Nothing planned'}
            </div>
            {c.tonight && <div className="text-xs text-stone-500">{c.tonight.pages.toFixed(1)} pages</div>}
          </div>

          {c.portionMatch && portionLabel && (
            <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-gold-ink">
              <SparkIcon size={16} className="mt-0.5 shrink-0" />
              {c.portionMatch.tonight
                ? `Recites ${formatRange(c.portionMatch.start, c.portionMatch.end)} tonight`
                : `${portionLabel}: night ${c.portionMatch.n}, ${formatDate(c.portionMatch.date)}`}
            </p>
          )}
          {c.unheardTonight !== null && c.unheardTonight > 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-brand">
              <SparkIcon size={16} className="mt-0.5 shrink-0" />
              {c.tonight && c.unheardTonight === c.tonight.end - c.tonight.start + 1 ? `All ${c.unheardTonight} verses tonight are new to you` : `${c.unheardTonight} verses tonight you haven’t heard yet`}
            </p>
          )}

          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <Fact label="Rakaat" value={`${c.rakaat} + ${c.witr} witr`} />
            <Fact label="Pace" value={c.pace ? `${c.pace.toFixed(1)} pages` : '—'} />
            <Fact label="Khatm" value={c.khatmNight ? `Night ${c.khatmNight}` : '—'} />
          </dl>
        </>
      )}

      <div className="relative z-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
        <span className="inline-flex items-center gap-1" title={c.typicalAttendance ? ATTENDANCE_BASIS_LABEL[c.attendanceBasis] : undefined}>
          <UsersIcon size={14} />
          {c.typicalAttendance ? `~${c.typicalAttendance} typical` : 'Attendance unknown'}
          {c.capacity ? ` · holds ${c.capacity}` : ''}
        </span>
        <span>Sisters: {c.sisters === 'yes' ? 'yes' : c.sisters === 'no' ? 'no space' : 'unknown'}</span>
        {c.wheelchair === 'yes' && <span>Step-free</span>}
        {c.parking === 'yes' && <span>Parking</span>}
        <span className="ml-auto">{freshness(c.scheduleUpdatedAt ?? c.infoUpdatedAt, nowFor(c))}</span>
      </div>
      {pick ? (
        // Decorative: the whole card is the toggle (the name button above, stretched over the card).
        <span
          aria-hidden
          className={cx(
            'mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold',
            pick.selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-stone-200 text-stone-600',
          )}
        >
          {pick.selected ? <><CheckIcon size={14} /> Selected</> : 'Select'}
        </span>
      ) : !directory && onCompare && (
        <button
          onClick={onCompare}
          aria-pressed={comparing}
          className={cx(
            'relative z-10 mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition',
            comparing ? 'border-emerald-500 bg-emerald-50 text-brand-strong' : 'border-stone-200 text-stone-600 hover:bg-stone-50',
          )}
        >
          <ColumnsIcon size={14} /> {comparing ? 'Added to compare' : 'Compare'}
        </button>
      )}
    </article>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-stone-500">{label}</dt>
      <dd className="font-semibold text-stone-800">{value}</dd>
    </div>
  )
}
