import type { NightView } from '../lib/view'
import { cx } from './ui'

/** One consistent way to say whether a night's range is confirmed by the masjid, planned or estimated. */
export const RECITATION_STATUS: Record<NightView['state'], { label: string; tone: 'confirmed' | 'planned' | 'estimated' | 'cancelled' | 'none'; help: string }> = {
  done: { label: 'Confirmed by the masjid', tone: 'confirmed', help: 'The masjid recorded where the recitation actually stopped.' },
  'missed-update': { label: 'Estimated', tone: 'estimated', help: 'The masjid has not confirmed this night yet, so this follows the plan.' },
  tonight: { label: 'Planned for tonight', tone: 'planned', help: 'The plan for tonight. It is confirmed once the masjid records it.' },
  upcoming: { label: 'Planned', tone: 'planned', help: 'The current plan. It may change if earlier nights go differently.' },
  cancelled: { label: 'Cancelled', tone: 'cancelled', help: 'The masjid recorded that there was no recitation this night.' },
  none: { label: 'Nothing planned', tone: 'none', help: '' },
}

export function RecitationStatus({ night, onHero }: { night: Pick<NightView, 'state'>; onHero?: boolean }) {
  const s = RECITATION_STATUS[night.state]
  return (
    <span
      title={s.help}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        s.tone === 'confirmed' && (onHero ? 'bg-emerald-400/25 text-white' : 'bg-emerald-100 text-brand-strong'),
        s.tone === 'planned' && (onHero ? 'border border-white/40 text-white' : 'border border-stone-300 text-stone-700'),
        s.tone === 'estimated' && (onHero ? 'border border-dashed border-white/50 text-hero-soft' : 'border border-dashed border-stone-400 text-stone-600'),
        s.tone === 'cancelled' && 'bg-red-100 text-red-700',
        s.tone === 'none' && 'text-stone-500',
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'h-2 w-2 rounded-full',
          s.tone === 'confirmed' && 'bg-emerald-500',
          s.tone === 'planned' && 'border border-current',
          s.tone === 'estimated' && 'border border-dashed border-current',
          s.tone === 'cancelled' && 'bg-red-500',
        )}
      />
      {s.label}
    </span>
  )
}
