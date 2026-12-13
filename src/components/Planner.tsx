import { useEffect, useMemo, useState } from 'react'
import { getPlanner } from '../fns/discover.functions'
import { evaluatePlan, type Coverage } from '../lib/coverage'
import { formatDate } from '../lib/dates'
import { formatRange } from '../lib/quran'
import { cx } from './ui'

type Planner = NonNullable<Awaited<ReturnType<typeof getPlanner>>>
const KEY = 'tt-plan'

/**
 * Plan the next few nights across masajid. Uses the same coverage engine: each choice shows how many verses would be
 * new, and repeats (already heard, or already in the plan) are counted separately. Saved only in this browser.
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
  const rangeOf = (date: string, slug: string | undefined) => {
    const o = data?.days.find((d) => d.date === date)?.options.find((x) => x.slug === slug)
    return o ? { start: o.start, end: o.end } : null
  }
  const result = useMemo(
    () => (data ? evaluatePlan(cov, data.days.map((d) => ({ key: d.date, range: rangeOf(d.date, picks[d.date]) }))) : null),
    [data, picks, cov],
  )
  /** Greedy: each night, the option adding the most new verses given the nights before it. */
  const suggest = () => {
    if (!data) return
    const next: Record<string, string> = {}
    for (const d of data.days) {
      let best: { slug: string; fresh: number } | null = null
      for (const o of d.options) {
        const trial = evaluatePlan(cov, [...data.days.filter((x) => next[x.date]).map((x) => ({ key: x.date, range: rangeOf(x.date, next[x.date]) })), { key: d.date, range: { start: o.start, end: o.end } }])
        const fresh = trial.picks[trial.picks.length - 1].fresh
        if (!best || fresh > best.fresh) best = { slug: o.slug, fresh }
      }
      if (best && best.fresh > 0) next[d.date] = best.slug
    }
    save(next)
  }

  if (!data) return <div className="h-40 animate-pulse rounded-2xl bg-stone-100" />
  if (!data.days.length)
    return <p className="rounded-2xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">Follow a masjid or set your area to plan the coming nights.</p>

  return (
    <div className="rounded-2xl border border-stone-200 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Plan the next few nights</h2>
          <p className="text-sm text-stone-500">Pick where you might pray. We count new verses once, and show repeats separately. Saved only on this device.</p>
        </div>
        <button onClick={suggest} className="h-10 rounded-xl border border-gold/60 px-4 text-sm font-semibold text-gold-ink hover:bg-gold-soft/40">
          Suggest the most new Quran
        </button>
      </div>
      <ol className="mt-4 divide-y divide-stone-200">
        {data.days.map((d, i) => {
          const r = result?.picks[i]
          return (
            <li key={d.date} className="grid gap-2 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_11rem] sm:items-center">
              <div className="text-sm font-semibold">
                {d.date === today ? 'Tonight' : formatDate(d.date)}
                {d.date === today && <span className="block text-xs font-normal text-stone-500">{formatDate(d.date)}</span>}
              </div>
              <select
                value={picks[d.date] ?? ''}
                onChange={(e) => save({ ...picks, [d.date]: e.target.value })}
                className="h-11 w-full min-w-0 rounded-xl border border-stone-200 bg-surface px-3 text-sm"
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
              <div className="text-sm">
                {r && r.total > 0 ? (
                  <>
                    <span className={cx('font-semibold', r.fresh ? 'text-brand' : 'text-stone-500')}>+{r.fresh} new verses</span>
                    {r.repeat + r.overlapWithPlan > 0 && (
                      <span className="block text-xs text-stone-500">
                        {r.repeat ? `${r.repeat} already heard` : ''}
                        {r.repeat && r.overlapWithPlan ? ' · ' : ''}
                        {r.overlapWithPlan ? `${r.overlapWithPlan} repeat an earlier night` : ''}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-stone-400">—</span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {result && result.fresh + result.repeat > 0 && (
        <p className="mt-3 rounded-xl bg-stone-50 px-4 py-3 text-sm">
          This plan would add <strong>{result.fresh} verses</strong> you haven’t heard in Taraweeh
          {result.repeat ? `, with ${result.repeat} repeated` : ''}. Plans are estimates from each masjid’s published schedule.
        </p>
      )}
    </div>
  )
}
