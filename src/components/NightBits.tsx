import { Link } from '@tanstack/react-router'
import { formatDate } from '../lib/dates'
import { formatRange, juzOf, pageOf, surahsInRange } from '../lib/quran'
import { passagesInRange, SURAH_OVERVIEWS } from '../lib/quran/summaries'
import type { NightView } from '../lib/view'
import { Badge, cx } from './ui'

export function rangeLabel(x: NightView): string {
  return x.end === null ? 'No recitation' : formatRange(x.start, x.end)
}

export function juzLabel(start: number, end: number) {
  const a = juzOf(start)
  const b = juzOf(end)
  return a === b ? `Juz ${a}` : `Juz ${a}–${b}`
}

export function pageLabel(start: number, end: number) {
  const a = pageOf(start)
  const b = pageOf(end)
  return a === b ? `Page ${a}` : `Pages ${a}–${b}`
}

const STATE_BADGE: Record<NightView['state'], { label: string; tone: 'stone' | 'emerald' | 'amber' | 'red' | 'sky' }> = {
  done: { label: 'Done', tone: 'emerald' },
  tonight: { label: 'Tonight', tone: 'sky' },
  upcoming: { label: 'Planned', tone: 'stone' },
  cancelled: { label: 'Cancelled', tone: 'red' },
  'missed-update': { label: 'Done (as planned)', tone: 'emerald' },
  none: { label: '—', tone: 'stone' },
}

export function StateBadge({ state }: { state: NightView['state'] }) {
  const b = STATE_BADGE[state]
  return <Badge tone={b.tone}>{b.label}</Badge>
}

function diffPages(x: NightView) {
  return x.actualEnd !== null && x.plannedPages > 0 ? x.pages - x.plannedPages : 0
}

const isDone = (x: NightView) => x.state === 'done' || x.state === 'missed-update'

/**
 * The 30-night calendar. On a phone each night is a compact numbered tile with a dot for
 * "read more / less than planned"; from tablet width up the tiles also show the date and range.
 */
export function NightCalendar({ slug, nights, attended, khatm }: { slug: string; nights: NightView[]; attended?: number[]; khatm?: number | null }) {
  const att = new Set(attended ?? [])
  return (
    <div>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6">
        {nights.map((x) => {
          const diff = diffPages(x)
          return (
            <Link
              key={x.n}
              to="/m/$slug/night/$n"
              params={{ slug, n: String(x.n) }}
              aria-label={`Night ${x.n}: ${x.cancelled ? 'cancelled' : rangeLabel(x)}`}
              className={cx(
                'group relative flex min-h-14 flex-col justify-between rounded-xl border p-2 text-left text-xs transition hover:-translate-y-0.5 sm:min-h-24 sm:p-2.5',
                x.state === 'tonight' && 'border-gold bg-gold-soft text-gold-ink ring-2 ring-gold/40',
                isDone(x) && 'border-transparent bg-emerald-700 text-white',
                x.state === 'cancelled' && 'border-red-200 bg-red-50 text-red-700',
                (x.state === 'upcoming' || x.state === 'none') && 'border-stone-200 bg-surface text-stone-700',
                khatm === x.n && x.state !== 'tonight' && 'outline-2 outline-offset-2 outline-emerald-500',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-bold leading-none sm:text-sm">{x.n}</span>
                {att.has(x.n) && <span title="You attended" className="text-[11px]">✓</span>}
              </div>
              <div className="hidden opacity-80 sm:block">{formatDate(x.date)}</div>
              <div className="hidden sm:block">
                <div className="line-clamp-2 font-medium">{x.cancelled ? 'Cancelled' : rangeLabel(x)}</div>
              </div>
              {Math.abs(diff) >= 0.5 && (
                <span
                  title={`${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} pages vs plan`}
                  className={cx('absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full sm:right-2 sm:bottom-2', diff > 0 ? 'bg-gold' : 'bg-sky-400')}
                />
              )}
            </Link>
          )
        })}
      </div>
      <CalendarLegend />
    </div>
  )
}

export function CalendarLegend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-stone-500">
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-700" />Done</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-gold bg-gold-soft" />Tonight</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-stone-300 bg-surface" />Planned</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold" />Read more</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-400" />Read less</span>
    </div>
  )
}

/** A thin 30-cell strip: the month at a glance. */
export function MonthStrip({ nights, khatm }: { nights: NightView[]; khatm?: number | null }) {
  return (
    <div className="grid grid-cols-10 gap-1.5" aria-hidden="true">
      {nights.map((x) => (
        <div
          key={x.n}
          title={`Night ${x.n}`}
          className={cx(
            'h-5 rounded-md',
            isDone(x) && 'bg-emerald-600',
            x.state === 'tonight' && 'bg-gold',
            x.state === 'cancelled' && 'bg-red-200',
            x.state === 'upcoming' && 'bg-emerald-200',
            x.state === 'none' && 'bg-stone-100',
            khatm === x.n && 'ring-2 ring-inset ring-emerald-500',
          )}
        />
      ))}
    </div>
  )
}

/** The prepared summary for a range plus the imam's note. */
export function NightSummary({ night }: { night: NightView }) {
  if (night.end === null) return <p className="text-stone-500">Nothing is recited on this night.</p>
  const coverage = surahsInRange(night.start, night.end)
  const passages = passagesInRange(night.start, night.end)
  const statusText = { complete: 'Complete surah', started: 'Begins', continued: 'Continues', finished: 'Concludes' } as const
  return (
    <div className="space-y-6">
      {night.note && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
            Note from {night.noteAuthor ?? 'the imam'} (written by the masjid)
          </div>
          <p className="whitespace-pre-wrap text-stone-800">{night.note}</p>
        </div>
      )}
      <div>
        <h3 className="mb-1 font-semibold">Surahs recited</h3>
        <p className="mb-2 text-xs text-stone-500">Short theme overviews written by the Taraweeh Tracker team as a reading aid, not as tafsir.</p>
        <ul className="space-y-3">
          {coverage.map((c) => (
            <li key={c.surah.n} className="rounded-lg border border-stone-200 p-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">
                  {c.surah.n}. {c.surah.translit}
                </span>
                <span className="text-sm text-stone-500">({c.surah.meaning})</span>
                <span className="arabic text-lg text-stone-700">{c.surah.name}</span>
              </div>
              <div className="mt-0.5 text-sm text-stone-600">
                <Badge tone={c.status === 'complete' || c.status === 'finished' ? 'emerald' : 'sky'}>{statusText[c.status]}</Badge>{' '}
                {c.status === 'complete' ? `All ${c.surah.ayahs} ayat` : `Ayat ${c.from}–${c.to} of ${c.surah.ayahs}`} ·{' '}
                {c.surah.meccan ? 'Makki' : 'Madani'}
              </div>
              {(c.status === 'complete' || c.status === 'started') && (
                <p className="mt-1.5 text-sm text-stone-700">{SURAH_OVERVIEWS[c.surah.n]}</p>
              )}
            </li>
          ))}
        </ul>
      </div>
      {passages.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Key passages and stories</h3>
          <p className="mb-2 text-xs text-stone-500">Signposts to help you follow along, prepared by the Taraweeh Tracker team. Not reviewed by scholars; use the tafsir for explanation.</p>
          <ul className="space-y-1.5">
            {passages.map((p) => (
              <li key={p.ref} className="flex gap-3 text-sm">
                <span className="w-20 shrink-0 font-mono text-xs leading-5 text-stone-500">{p.ref}</span>
                <span>{p.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
