import { Link } from '@tanstack/react-router'
import type { DiscoverCard } from '../../fns/discover.functions'
import { DEMO_TIME, DEMO_TODAY } from '../../lib/demo'
import { time12 } from '../../lib/format'
import { formatDistance } from '../../lib/geo'
import { formatRange } from '../../lib/quran'
import { CheckIcon, ColumnsIcon, ShieldIcon } from '../icons'
import { cx } from '../ui'

export const nowFor = (c: { isDemo: boolean }) => (c.isDemo ? new Date(`${DEMO_TODAY}T${DEMO_TIME}:00Z`) : new Date())

export function directionsUrl(lat: number | null, lng: number | null, name: string) {
  if (lat !== null && lng !== null) return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`
}

export function VerificationBadge({ c }: { c: Pick<DiscoverCard, 'verification' | 'listing'> & { isDemo?: boolean } }) {
  // Team rule: demo schedules stay labelled as simulated, and unclaimed listings say so.
  if (c.isDemo)
    return (
      <span className="text-[11px] font-medium text-gold-ink" title="The Taraweeh schedule shown is simulated for the demo">
        Demo schedule
      </span>
    )
  if (c.listing === 'directory') return <span className="text-[11px] text-stone-500">Unclaimed listing</span>
  if (c.verification === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand" title="Profile reviewed by the Layal team">
        <ShieldIcon size={12} /> Verified
      </span>
    )
  }
  return null
}

/**
 * Minimal, scannable masjid result item for Discover.
 * Communicates: full mosque name (no truncation), distance, rakaat,
 * start time, and tonight's Quran portion — nothing else unless genuinely helpful.
 */
export function MasjidCard({
  c,
  active,
  onSelect,
  comparing = false,
  onCompare,
  portionLabel,
  followed,
  pick,
}: {
  c: DiscoverCard
  active: boolean
  onSelect: () => void
  comparing?: boolean
  onCompare?: () => void
  portionLabel?: string
  followed?: boolean
  /** Pick mode, for choosing masajid to follow: the card toggles selection instead of opening the masjid page. */
  pick?: { selected: boolean; onToggle: () => void }
}) {
  const isDirectory = c.listing === 'directory'
  const rakaatText = isDirectory
    ? c.rakaatLastYear
      ? `${c.rakaatLastYear} rakaat`
      : c.rakaatEstimate
        ? `~${c.rakaatEstimate} rakaat`
        : null
    : `${c.rakaat} rakaat`

  const distText = c.distanceKm != null ? formatDistance(c.distanceKm) : c.area
  const metaParts = [distText, rakaatText].filter(Boolean)

  const body = (
    <>
      {/* Full mosque name — natural wrapping, never truncated */}
      <h3 className="text-[15px] leading-snug font-medium text-stone-900 transition-colors group-hover:text-brand">
        {c.name}
      </h3>

      {/* Distance · Rakaat · demo/unclaimed label · subtle followed indicator */}
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
        {metaParts.map((part, idx) => (
          <span key={part} className="inline-flex items-center gap-2">
            {idx > 0 && <span aria-hidden="true">·</span>}
            <span>{part}</span>
          </span>
        ))}
        {(c.isDemo || isDirectory) && (
          <>
            <span aria-hidden="true">·</span>
            <VerificationBadge c={c} />
          </>
        )}
        {followed && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-gold">Following</span>
          </>
        )}
      </div>

      {/* Tonight's Quran portion, portion-search match, or concise unpublished state */}
      {c.portionMatch && portionLabel ? (
        <p className="mt-2 text-xs text-brand">
          {c.portionMatch.tonight
            ? `${portionLabel} · tonight`
            : `${portionLabel} · Night ${c.portionMatch.n}`}
        </p>
      ) : isDirectory || !c.tonight ? (
        <p className="mt-2 text-xs text-stone-400">Schedule not published</p>
      ) : (
        <p className="mt-2 text-[13px] font-medium text-brand">
          {formatRange(c.tonight.start, c.tonight.end)}
        </p>
      )}
    </>
  )

  return (
    <article
      id={`card-${c.slug}`}
      onMouseEnter={onSelect}
      className={cx(
        'group relative rounded-2xl px-4 py-3.5 transition-colors',
        pick?.selected
          ? 'bg-surface-raised ring-2 ring-emerald-600'
          : active
            ? 'bg-surface-raised ring-1 ring-gold/60'
            : 'bg-surface/75 hover:bg-surface-raised/80',
      )}
    >
      <div className="flex items-start justify-between gap-4">
        {pick ? (
          // The whole card is the toggle: the button is stretched over it.
          <button
            type="button"
            aria-pressed={pick.selected}
            onClick={pick.onToggle}
            onFocus={onSelect}
            className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-emerald-600"
          >
            {body}
          </button>
        ) : (
          <Link to="/m/$slug" params={{ slug: c.slug }} className="min-w-0 flex-1 focus:outline-none">
            {body}
          </Link>
        )}

        {/* Right column: crisp start time + discreet compare toggle (or the Select state in pick mode) */}
        <div className="flex shrink-0 flex-col items-end gap-2">
          {!isDirectory && c.startTime ? (
            <span className="text-sm font-medium text-stone-800 tabular-nums">
              {time12(c.startTime)}
            </span>
          ) : null}

          {pick ? (
            <span
              aria-hidden
              className={cx(
                'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium',
                pick.selected ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-600',
              )}
            >
              {pick.selected ? <><CheckIcon size={12} /> Selected</> : 'Select'}
            </span>
          ) : onCompare ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onCompare()
              }}
              aria-pressed={comparing}
              aria-label={comparing ? `Remove ${c.name} from comparison` : `Compare ${c.name}`}
              title={comparing ? 'Remove from comparison' : 'Compare masjid'}
              className={cx(
                'inline-flex h-7 w-7 items-center justify-center rounded-lg transition',
                comparing
                  ? 'bg-emerald-100 text-brand-strong opacity-100'
                  : 'text-stone-400 opacity-0 hover:bg-stone-100 hover:text-stone-700 focus-visible:opacity-100 group-hover:opacity-100',
              )}
            >
              {comparing ? <CheckIcon size={13} /> : <ColumnsIcon size={13} />}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  )
}
