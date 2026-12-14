import { useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { recordNight } from '../../fns/masjid.functions'
import { formatDate } from '../../lib/dates'
import { SNAP_LABELS, TOTAL_AYAHS, formatRange, formatRef, type SnapUnit } from '../../lib/quran'
import { adjust, differenceAfter, finishNight, resolve, warnings, type Adjustment, type Night } from '../../lib/schedule'
import type { MasjidView } from '../../lib/types'
import { buildNights, toNights } from '../../lib/view'
import { AyahPicker } from '../AyahPicker'
import { juzLabel } from '../NightBits'
import { CheckCircleIcon } from '../icons'
import { Button, Card, ErrorText, Field, Select, cx, useAction } from '../ui'
import { SchedulePreview } from './SchedulePreview'
import { PlanChart } from '../PlanChart'
import { pageEnds, rukuEnds } from '../../lib/quran'

type Outcome = 'as-planned' | 'different' | 'cancelled'

const nextBoundary = (ends: number[], at: number) => ends.find((e) => e > at) ?? TOTAL_AYAHS
const prevBoundary = (ends: number[], at: number) => [...ends].reverse().find((e) => e < at) ?? 1
type AdjKind = Adjustment['kind']

/** Record what was actually recited on a night and decide how the rest of the plan reacts. */
export function RecordNight({ view }: { view: MasjidView }) {
  const { masjid } = view
  const router = useRouter()
  const all = buildNights(masjid, view.nights, view.todayNight)
  const defaultN = Math.max(1, Math.min(30, view.todayNight))
  const [n, setN] = useState(defaultN)
  const night = all[n - 1]
  const [outcome, setOutcome] = useState<Outcome>('as-planned')
  const [stoppedAt, setStoppedAt] = useState(night.end ?? night.start)
  const [adjKind, setAdjKind] = useState<AdjKind>('keep-finish')
  const [absorbNight, setAbsorbNight] = useState(Math.min(30, n + 1))
  const [newFinish, setNewFinish] = useState(30)
  const [snap, setSnap] = useState<SnapUnit>(masjid.snap === 'juz' ? 'ruku' : masjid.snap)
  const { pending, error, run } = useAction()
  const [saved, setSaved] = useState<string | null>(null)

  // Reset the form when switching to another night.
  useEffect(() => {
    setOutcome(night.cancelled ? 'cancelled' : night.actualEnd !== null && night.actualEnd !== night.plannedEnd ? 'different' : 'as-planned')
    setStoppedAt(night.end ?? Math.min(TOTAL_AYAHS, night.start))
    setAbsorbNight(Math.min(30, n + 1))
    setSaved(null)
  }, [n])

  const base = toNights(view.nights)
  const plannedEnd = night.plannedEnd !== null && night.plannedEnd >= night.start ? night.plannedEnd : null

  // The nights with this night's outcome applied (before re-planning later nights).
  const withOutcome: Night[] = useMemo(
    () =>
      base.map((x) =>
        x.n !== n
          ? x
          : outcome === 'cancelled'
            ? { ...x, cancelled: true, actualEnd: null }
            : { ...x, cancelled: false, actualEnd: outcome === 'as-planned' ? (plannedEnd ?? x.plannedEnd) : stoppedAt },
      ),
    [view.nights, n, outcome, stoppedAt, plannedEnd],
  )
  const diffPages = differenceAfter(withOutcome, n, masjid.startAyah)
  const differs = outcome !== 'as-planned' && Math.abs(diffPages) > 0.01

  const adjustment: Adjustment =
    !differs
      ? { kind: 'none' }
      : adjKind === 'absorb'
        ? { kind: 'absorb', night: absorbNight }
        : adjKind === 'new-finish'
          ? { kind: 'new-finish', night: newFinish }
          : ({ kind: adjKind } as Adjustment)
  const result = useMemo(() => adjust(withOutcome, n, adjustment, snap, masjid.startAyah), [withOutcome, n, JSON.stringify(adjustment), snap])
  const oldFinish = finishNight(base, masjid.startAyah)
  const newFinishNight = finishNight(result, masjid.startAyah)
  const resultWarnings = warnings(result, masjid.startAyah)
  /** Average pages per remaining night, before and after, so the consequence is one sentence. */
  const avgAfter = (plan: Night[]) => {
    const rest = resolve(plan, masjid.startAyah).filter((x) => x.n > n && x.end !== null && !x.cancelled)
    return rest.length ? rest.reduce((t, x) => t + x.pages, 0) / rest.length : 0
  }
  const beforeAvg = avgAfter(base)
  const afterAvg = avgAfter(result)

  const ahead = diffPages > 0
  const options: { kind: AdjKind; label: string; detail: string }[] = ahead
    ? [
        { kind: 'keep-finish', label: 'Keep the same khatm night', detail: 'Make the remaining nights a little lighter.' },
        { kind: 'shift', label: 'Finish earlier', detail: 'Keep each night the same length; the khatm moves earlier.' },
        { kind: 'none', label: 'Keep it as a buffer', detail: 'Leave the plan as it is. The next night is simply shorter.' },
        { kind: 'new-finish', label: 'Choose a new khatm night', detail: 'Re-plan the remaining nights to finish on a night you pick.' },
      ]
    : [
        { kind: 'keep-finish', label: 'Keep the same khatm night', detail: 'Spread what was missed over the remaining nights.' },
        { kind: 'absorb', label: 'Make it up on one night', detail: 'Keep nights the same length until the night you choose, which takes the extra.' },
        { kind: 'shift', label: 'Move the khatm later', detail: 'Keep each night the same length; the khatm moves later.' },
        { kind: 'new-finish', label: 'Choose a new khatm night', detail: 'Re-plan the remaining nights to finish on a night you pick.' },
        { kind: 'none', label: 'Make it up on the next night', detail: 'Leave the plan as it is. The next night is longer.' },
      ]

  const laterPlan = base.filter((x) => x.n > n).map((x) => ({ n: x.n, plannedEnd: x.plannedEnd }))
  const [undo, setUndo] = useState<{ n: number; actualEnd: number | null; cancelled: boolean } | null>(null)

  /** One tap: record the night as read to plan, leaving later nights untouched. */
  const quickSave = () =>
    run(async () => {
      if (plannedEnd === null) return
      const prev = { n, actualEnd: night.actualEnd, cancelled: night.cancelled }
      await recordNight({
        data: { slug: masjid.slug, n, actualEnd: plannedEnd, cancelled: false, plan: laterPlan, summary: `Recorded night ${n} as read as planned` },
      })
      setUndo(prev)
      setSaved(null)
      await router.invalidate()
    })

  const undoQuick = () =>
    run(async () => {
      if (!undo) return
      await recordNight({
        data: { slug: masjid.slug, n: undo.n, actualEnd: undo.actualEnd, cancelled: undo.cancelled, plan: laterPlan, summary: `Undid the record for night ${undo.n}` },
      })
      setUndo(null)
      await router.invalidate()
    })

  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 10000)
    return () => clearTimeout(t)
  }, [undo])

  const save = () =>
    run(async () => {
      const what =
        outcome === 'cancelled'
          ? `Marked night ${n} as cancelled`
          : outcome === 'as-planned'
            ? `Recorded night ${n} as read as planned`
            : `Recorded night ${n}: stopped at ${formatRef(stoppedAt)} (${Math.abs(diffPages).toFixed(1)} pages ${ahead ? 'more' : 'less'} than planned)`
      const adjText = differs ? `; ${options.find((o) => o.kind === adjKind)?.label.toLowerCase()}` : ''
      const finishChanged = newFinishNight !== oldFinish
      const notice =
        outcome === 'cancelled'
          ? `There was no Taraweeh recitation on night ${n}.${finishChanged ? ` The khatm is now planned for night ${newFinishNight ?? '—'}.` : ''}`
          : differs
            ? `Night ${n} ended at ${formatRef(stoppedAt)} (${Math.abs(diffPages).toFixed(1)} pages ${ahead ? 'more' : 'less'} than planned). ${
                adjKind === 'none'
                  ? `Night ${n + 1} starts from there.`
                  : finishChanged
                    ? `The remaining nights were re-planned; the khatm is now night ${newFinishNight ?? '—'} (was ${oldFinish ?? '—'}).`
                    : `The remaining nights were re-planned and the khatm stays on night ${newFinishNight ?? '—'}.`
              }`
            : undefined
      await recordNight({
        data: {
          slug: masjid.slug,
          n,
          actualEnd: outcome === 'cancelled' ? null : (result.find((x) => x.n === n)?.actualEnd ?? null),
          cancelled: outcome === 'cancelled',
          plan: result.filter((x) => x.n > n).map((x) => ({ n: x.n, plannedEnd: x.plannedEnd })),
          summary: what + adjText,
          publicNotice: notice,
        },
      })
      setSaved(`Saved. ${notice ?? ''}`)
      await router.invalidate()
    })

  const recorded = night.actualEnd !== null || night.cancelled

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
              Planned{n === view.todayNight ? ' tonight' : ''} · {formatDate(night.date)}
            </div>
            <div className="mt-1 text-xl font-bold md:text-2xl">{plannedEnd !== null ? formatRange(night.start, plannedEnd) : 'Nothing planned'}</div>
            {plannedEnd !== null && (
              <div className="mt-0.5 text-sm text-stone-500">
                {juzLabel(night.start, plannedEnd)} · {night.rakaat} rakaat{night.imamName && ` · ${night.imamName}`}
              </div>
            )}
          </div>
          <Select value={n} onChange={(e) => setN(Number(e.target.value))} className="w-48" aria-label="Night">
            {all.map((x) => (
              <option key={x.n} value={x.n}>
                Night {x.n}
                {x.n === view.todayNight ? ' (tonight)' : ''}
                {x.actualEnd !== null ? ' ✓' : x.cancelled ? ' ✕' : ''}
              </option>
            ))}
          </Select>
        </div>

        {outcome === 'as-planned' && (
          <div className="rounded-2xl bg-stone-50 p-3">
            <PlanChart nights={base} startAyah={masjid.startAyah} todayNight={view.todayNight} firstNightDate={masjid.firstNightDate} highlight={n} height={110} />
          </div>
        )}
        {recorded && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-brand-strong">
            {night.cancelled ? 'Recorded as cancelled.' : `Recorded: stopped at ${formatRef(night.actualEnd!)}.`} You can change it below.
          </p>
        )}

        <button
          onClick={quickSave}
          disabled={pending || plannedEnd === null}
          className="flex h-24 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-700 text-xl font-extrabold text-white shadow-lg shadow-emerald-700/25 transition hover:bg-emerald-800 disabled:opacity-50"
        >
          <CheckCircleIcon size={32} />
          Followed the plan
        </button>

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Something else happened">
          {(
            [
              ['different', 'Stopped elsewhere'],
              ['cancelled', 'No recitation'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setOutcome(outcome === value ? 'as-planned' : value)}
              aria-pressed={outcome === value}
              className={cx(
                'h-12 rounded-xl border text-sm font-semibold transition',
                outcome === value ? 'border-2 border-emerald-500 bg-emerald-100 text-brand-strong' : 'border-stone-200 text-stone-700 hover:bg-stone-50',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {outcome === 'different' && (
          <div className="rounded-2xl bg-stone-50 p-4">
            <Field label="Last ayah recited">
              <AyahPicker value={stoppedAt} min={night.start} onChange={setStoppedAt} />
            </Field>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Quick adjust">
              {(
                [
                  ['− 1 page', () => prevBoundary(pageEnds, stoppedAt)],
                  ['− 1 ruku', () => prevBoundary(rukuEnds, stoppedAt)],
                  ['+ 1 ruku', () => nextBoundary(rukuEnds, stoppedAt)],
                  ['+ 1 page', () => nextBoundary(pageEnds, stoppedAt)],
                ] as const
              ).map(([label, fn]) => (
                <button key={label} type="button" onClick={() => setStoppedAt(Math.max(night.start, fn()))} className="h-9 rounded-lg border border-stone-200 bg-surface px-3 text-sm font-medium hover:bg-stone-100">
                  {label}
                </button>
              ))}
            </div>
            {differs && (
              <div className={cx('mt-3 inline-flex items-baseline gap-2 rounded-xl px-3 py-2', ahead ? 'bg-gold-soft text-gold-ink' : 'bg-sky-50 text-sky-800')}>
                <span className="text-2xl font-extrabold">
                  {ahead ? '+' : '−'}
                  {Math.abs(diffPages).toFixed(1)}
                </span>
                <span className="text-sm font-medium">pages {ahead ? 'more' : 'less'} than planned</span>
              </div>
            )}
          </div>
        )}
      </Card>

      {differs && (
        <Card>
          <h3 className="font-bold">What happens to the rest?</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <label
                key={o.kind}
                className={cx(
                  'flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border p-3 transition',
                  adjKind === o.kind ? 'border-2 border-emerald-600 bg-emerald-50' : 'border-stone-200 hover:bg-stone-50',
                )}
              >
                <input type="radio" name="adj" className="mt-1 accent-emerald-600" checked={adjKind === o.kind} onChange={() => setAdjKind(o.kind)} />
                <span>
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-xs text-stone-500">{o.detail}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-4">
            {adjKind === 'absorb' && (
              <Field label="Night that makes up the difference">
                <Select value={absorbNight} onChange={(e) => setAbsorbNight(Number(e.target.value))}>
                  {all.filter((x) => x.n > n).map((x) => <option key={x.n} value={x.n}>Night {x.n} · {formatDate(x.date)}</option>)}
                </Select>
              </Field>
            )}
            {adjKind === 'new-finish' && (
              <Field label="New khatm night">
                <Select value={newFinish} onChange={(e) => setNewFinish(Number(e.target.value))}>
                  {all.filter((x) => x.n > n).map((x) => <option key={x.n} value={x.n}>Night {x.n}</option>)}
                </Select>
              </Field>
            )}
            {adjKind !== 'none' && adjKind !== 'absorb' && (
              <Field label="End re-planned nights at">
                <Select value={snap} onChange={(e) => setSnap(e.target.value as SnapUnit)}>
                  {(Object.keys(SNAP_LABELS) as SnapUnit[]).map((k) => <option key={k} value={k}>{SNAP_LABELS[k]}</option>)}
                </Select>
              </Field>
            )}
          </div>
        </Card>
      )}

      {outcome !== 'as-planned' && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">Impact preview</div>
              <h3 className="font-display text-xl">Before → After adjustment</h3>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-brand-strong">
              Projected khatm: Night {newFinishNight ?? '—'}
            </span>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="text-[11px] text-stone-500">Planned stop</div>
              <div className="mt-0.5 text-sm font-semibold text-stone-900">{plannedEnd ? formatRef(plannedEnd) : '—'}</div>
            </div>
            <div className="rounded-xl border border-gold/40 bg-gold-soft/40 p-3">
              <div className="text-[11px] text-gold-ink">Actual stop</div>
              <div className="mt-0.5 text-sm font-semibold text-stone-900">
                {outcome === 'cancelled' ? 'No recitation' : stoppedAt ? formatRef(stoppedAt) : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="text-[11px] text-stone-500">Remaining pace</div>
              <div className="mt-0.5 text-sm font-semibold text-stone-900">
                {afterAvg.toFixed(1)} pp/night <span className="text-xs font-normal text-stone-500">(was {beforeAvg.toFixed(1)})</span>
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="text-[11px] text-stone-500">Khatm night</div>
              <div className="mt-0.5 text-sm font-semibold text-stone-900">
                Night {oldFinish ?? '—'} → {newFinishNight ?? '—'}
              </div>
            </div>
          </div>
          {resultWarnings.map((w) => <p key={w} className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{w}</p>)}
          <div className="mb-4 rounded-2xl bg-stone-50 p-3">
            <PlanChart nights={result} before={base} startAyah={masjid.startAyah} todayNight={view.todayNight} firstNightDate={masjid.firstNightDate} highlight={n} height={150} />
          </div>
          <p className="mb-2 text-xs text-stone-500">Every later night starts exactly where the previous one stops, so no ayah is skipped or repeated.</p>
          <SchedulePreview nights={result} before={base} firstNightDate={masjid.firstNightDate} startAyah={masjid.startAyah} onlyChanged />
          <ErrorText error={error} />
          {saved && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-brand-strong">{saved}</p>}
          <div className="mt-4 flex justify-end">
            <Button onClick={save} disabled={pending} className="h-12 px-6 text-base">
              {pending ? 'Publishing…' : `Confirm & publish Night ${n}`}
            </Button>
          </div>
        </Card>
      )}

      {outcome === 'as-planned' && <ErrorText error={error} />}

      {undo && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-[#1c1826] py-2 pr-2 pl-4 text-white shadow-2xl ring-1 ring-white/10 md:bottom-8"
        >
          <span className="text-sm font-semibold">Night {undo.n} saved · on plan</span>
          <button onClick={undoQuick} disabled={pending} className="h-10 rounded-xl px-4 text-sm font-bold text-[#fbbf24] hover:bg-white/10">
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
