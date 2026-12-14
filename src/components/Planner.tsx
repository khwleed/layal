import { Link } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { getPlanner } from '../fns/discover.functions'
import { evaluatePlan, type Coverage } from '../lib/coverage'
import { formatDate } from '../lib/dates'
import { downloadIcs, type CalendarEvent } from '../lib/ics'
import { formatRange } from '../lib/quran'
import { BookIcon, CalendarIcon, SparkIcon } from './icons'
import { cx } from './ui'

type Planner = NonNullable<Awaited<ReturnType<typeof getPlanner>>>
const KEY = 'tt-plan'

/**
 * Multi-night Taraweeh planner with contextual preparation links and calendar (.ics) export.
 */
export function TaraweehPlanner({ cov }: { cov: Coverage }) {
  const [data, setData] = useState<Planner | null>(null)
  const today = data?.today ?? null
  const [picks, setPicks] = useState<Record<string, string>>({})
  useEffect(() => {
    getPlanner().then(setData).catch(() => setData({ days: [], today: null }))
    try {
      setPicks(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
    } catch {}
  }, [])
  const save = (next: Record<string, string>) => {
    setPicks(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }
  const optionOf = (date: string, slug: string | undefined) => data?.days.find((d) => d.date === date)?.options.find((x) => x.slug === slug) ?? null
  const rangeOf = (date: string, slug: string | undefined) => {
    const o = optionOf(date, slug)
    return o ? { start: o.start, end: o.end } : null
  }
  const result = useMemo(
    () => (data ? evaluatePlan(cov, data.days.map((d) => ({ key: d.date, range: rangeOf(d.date, picks[d.date]) }))) : null),
    [data, picks, cov],
  )

  const suggest = () => {
    if (!data) return
    const next: Record<string, string> = {}
    for (const d of data.days) {
      let best: { slug: string; fresh: number } | null = null
      for (const o of d.options) {
        const trial = evaluatePlan(cov, [
          ...data.days.filter((x) => next[x.date]).map((x) => ({ key: x.date, range: rangeOf(x.date, next[x.date]) })),
          { key: d.date, range: { start: o.start, end: o.end } },
        ])
        const fresh = trial.picks[trial.picks.length - 1].fresh
        if (!best || fresh > best.fresh) best = { slug: o.slug, fresh }
      }
      if (best && best.fresh > 0) next[d.date] = best.slug
    }
    save(next)
  }

  const plannedEvents: CalendarEvent[] = useMemo(() => {
    if (!data) return []
    const out: CalendarEvent[] = []
    for (const d of data.days) {
      const o = optionOf(d.date, picks[d.date])
      if (!o) continue
      out.push({
        uid: `layal-${d.date}-${o.slug}`,
        title: `Taraweeh at ${o.name}`,
        description: `Planned recitation: ${formatRange(o.start, o.end)} (Layal)`,
        location: o.name,
        date: d.date,
      })
    }
    return out
  }, [data, picks])

  if (!data) return <div className="h-40 animate-pulse rounded-2xl bg-stone-100" />
  if (!data.days.length)
    return (
      <p className="rounded-2xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">
        Follow a masjid or set your area to plan the coming nights.
      </p>
    )

  return (
    <div className="rounded-3xl border border-stone-200 bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-stone-900">Plan the coming nights</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            Choose where to pray each evening. New verses count once; saved privately on this device.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={suggest}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gold/60 bg-gold-soft/40 px-3.5 text-sm font-semibold text-gold-ink transition hover:bg-gold-soft/70"
          >
            <SparkIcon size={15} className="text-gold" /> Suggest most new Quran
          </button>
          {plannedEvents.length > 0 && (
            <button
              type="button"
              onClick={() => downloadIcs('layal-taraweeh-plan.ics', plannedEvents)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-page px-3.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              <CalendarIcon size={15} /> Export .ics ({plannedEvents.length})
            </button>
          )}
        </div>
      </div>

      <ol className="mt-4 divide-y divide-stone-200">
        {data.days.map((d, i) => {
          const r = result?.picks[i]
          const picked = optionOf(d.date, picks[d.date])
          return (
            <li key={d.date} className="grid gap-2.5 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center">
              <div className="text-sm font-semibold">
                {d.date === today ? 'Tonight' : formatDate(d.date)}
                {d.date === today && <span className="block text-xs font-normal text-stone-500">{formatDate(d.date)}</span>}
              </div>
              <select
                value={picks[d.date] ?? ''}
                onChange={(e) => save({ ...picks, [d.date]: e.target.value })}
                className="h-11 w-full min-w-0 rounded-xl border border-stone-200 bg-page px-3 text-sm"
                aria-label={`Masjid for ${formatDate(d.date)}`}
              >
                <option value="">Not planned</option>
                {d.options.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {o.name} · {formatRange(o.start, o.end)}
                    {o.confirmed ? ' (recited)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between gap-3 text-sm sm:justify-end">
                {r && r.total > 0 ? (
                  <div className="text-left sm:text-right">
                    <span className={cx('font-semibold', r.fresh ? 'text-brand' : 'text-stone-500')}>+{r.fresh} new</span>
                    {r.repeat + r.overlapWithPlan > 0 && (
                      <span className="block text-[11px] text-stone-500">
                        {r.repeat ? `${r.repeat} heard` : ''}
                        {r.repeat && r.overlapWithPlan ? ' · ' : ''}
                        {r.overlapWithPlan ? `${r.overlapWithPlan} overlap` : ''}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-stone-400">—</span>
                )}
                {picked && (
                  <Link
                    to="/read"
                    search={{ from: picked.start, to: picked.end }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 bg-page px-2.5 text-xs font-semibold text-stone-700 transition hover:border-emerald-500 hover:text-brand"
                  >
                    <BookIcon size={13} /> Prepare
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {result && result.fresh + result.repeat > 0 && (
        <p className="mt-3 rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">
          This plan adds <strong className="text-stone-900">{result.fresh} verses</strong> you haven’t heard in Taraweeh
          {result.repeat ? `, with ${result.repeat} repeated` : ''}.
        </p>
      )}
    </div>
  )
}
