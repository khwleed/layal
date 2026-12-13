// The Ramadan recitation plan as a chart: one column per night, height = pages recited.
// Confirmed nights are solid, the plan is outlined, estimated (past but unrecorded) nights are hatched.
// When `before` is given, the previous plan is drawn as a ghost and columns animate to their new height,
// so an imam can see exactly how one night's change ripples through the rest of the month.
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { formatDate, nightDate } from '../lib/dates'
import { TOTAL_AYAHS, formatRange } from '../lib/quran'
import { MAX_NIGHTS, resolve, type Night } from '../lib/schedule'
import { cx } from './ui'

export function PlanChart({
  nights,
  before,
  startAyah = 1,
  todayNight,
  firstNightDate,
  slug,
  height = 180,
  highlight,
}: {
  nights: Night[]
  before?: Night[]
  startAyah?: number
  todayNight: number
  firstNightDate: string
  slug?: string
  height?: number
  highlight?: number
}) {
  const r = resolve(nights, startAyah)
  const old = before ? resolve(before, startAyah) : null
  const max = Math.max(24, ...r.map((x) => x.pages), ...(old ?? []).map((x) => x.pages))
  const khatm = r.find((x) => x.end === TOTAL_AYAHS)?.n ?? null
  const oldKhatm = old?.find((x) => x.end === TOTAL_AYAHS)?.n ?? null
  // Animate from zero on first render, then between plans.
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(t)
  }, [])
  const [hover, setHover] = useState<number | null>(null)
  const info = hover ? r[hover - 1] : null

  return (
    <figure>
      <div className="relative mt-5" style={{ height }}>
        {/* gridlines at 10 and 20 pages (a juz is about 20) */}
        {[10, 20, 30].filter((p) => p < max).map((p) => (
          <div key={p} className="absolute inset-x-0 border-t border-dashed border-stone-200" style={{ bottom: `${(p / max) * 100}%` }}>
            <span className="absolute -top-2 right-0 bg-surface pl-1 text-[10px] text-stone-400">{p}p</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[3px] pr-6" role="img" aria-label={`Recitation plan: ${khatm ? `khatm on night ${khatm}` : 'no khatm planned'}`}>
          {r.map((x, i) => {
            const o = old?.[i]
            const h = shown ? (x.pages / max) * 100 : 0
            const oh = o ? (o.pages / max) * 100 : 0
            const confirmed = x.actualEnd !== null
            const cancelled = x.cancelled
            const past = x.n < todayNight
            const estimated = !confirmed && !cancelled && past
            const changed = o && (o.start !== x.start || o.end !== x.end)
            const col = (
              <div
                className="relative flex h-full flex-1 items-end"
                onMouseEnter={() => setHover(x.n)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(x.n)}
              >
                {o && changed && <div className="absolute inset-x-0 bottom-0 rounded-t-sm border border-dashed border-stone-400/70" style={{ height: `${oh}%` }} />}
                <div
                  className={cx(
                    'w-full rounded-t-sm transition-[height,background-color] duration-700 ease-out',
                    cancelled && 'bg-red-200',
                    confirmed && 'bg-emerald-600',
                    estimated && 'bg-emerald-300 bg-stripes',
                    !confirmed && !cancelled && !past && (x.n === todayNight ? 'bg-gold' : 'border border-emerald-500/70 bg-emerald-200/60'),
                    changed && !confirmed && 'ring-2 ring-gold/70',
                    (highlight === x.n || hover === x.n) && 'brightness-110',
                  )}
                  style={{ height: `${cancelled ? 3 : h}%`, transitionDelay: `${Math.max(0, x.n - (highlight ?? 0)) * 18}ms` }}
                />
                {khatm === x.n && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-gold-ink">۞</span>}
              </div>
            )
            return slug ? (
              <Link key={x.n} to="/m/$slug/night/$n" params={{ slug, n: String(x.n) }} aria-label={`Night ${x.n}`} className="flex h-full flex-1">
                {col}
              </Link>
            ) : (
              <div key={x.n} className="flex h-full flex-1">
                {col}
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-[3px] pr-6 text-center text-[9px] text-stone-400 tabular-nums">
        {Array.from({ length: MAX_NIGHTS }, (_, i) => (
          <span key={i} className={cx('flex-1', i + 1 === todayNight && 'font-bold text-gold-ink')}>
            {(i + 1) % 5 === 0 || i === 0 || i + 1 === todayNight ? i + 1 : ''}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex min-h-10 flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
        {info ? (
          <span>
            <strong>Night {info.n}</strong> · {formatDate(nightDate(firstNightDate, info.n))} ·{' '}
            {info.cancelled ? 'Cancelled' : info.end === null ? 'Nothing planned' : `${formatRange(info.start, info.end)} · ${info.pages.toFixed(1)} pages`}
            {info.actualEnd !== null ? ' · confirmed' : info.n < todayNight ? ' · estimated' : ' · planned'}
          </span>
        ) : (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            <Key cls="bg-emerald-600" label="Confirmed" />
            <Key cls="bg-emerald-300 bg-stripes" label="Estimated" />
            <Key cls="bg-gold" label="Tonight" />
            <Key cls="border border-emerald-500/70 bg-emerald-200/60" label="Planned" />
            {old && <Key cls="border border-dashed border-stone-400" label="Previous plan" />}
          </span>
        )}
        <span className="font-semibold text-stone-800">
          {old && oldKhatm !== khatm ? (
            <>
              Khatm: night {oldKhatm ?? '—'} → <span className="text-gold-ink">night {khatm ?? '—'}</span>
            </>
          ) : (
            <>Khatm: {khatm ? `night ${khatm}, ${formatDate(nightDate(firstNightDate, khatm))}` : 'not planned'}</>
          )}
        </span>
      </figcaption>
    </figure>
  )
}

function Key({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cx('h-2.5 w-2.5 rounded-sm', cls)} />
      {label}
    </span>
  )
}
