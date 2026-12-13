import { useRouter } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { saveSchedule, setNightDetails } from '../../fns/masjid.functions'
import { formatDate } from '../../lib/dates'
import { formatRange, formatRef, pagesIn } from '../../lib/quran'
import { PRESETS, finishNight, replanFrom, warnings, type Night } from '../../lib/schedule'
import type { MasjidView } from '../../lib/types'
import { buildNights, toNights } from '../../lib/view'
import { AyahPicker } from '../AyahPicker'
import { StateBadge, juzLabel } from '../NightBits'
import { Button, Card, ErrorText, Field, Input, cx, useAction } from '../ui'
import { PacePicker, type PaceValue } from './PacePicker'
import { SchedulePreview } from './SchedulePreview'

export function ScheduleEditor({ view }: { view: MasjidView }) {
  const { masjid } = view
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const base = toNights(view.nights)
  const [editing, setEditing] = useState<number | null>(null)
  const [changingPace, setChangingPace] = useState(false)
  const warn = warnings(base, masjid.startAyah)
  const khatm = finishNight(base, masjid.startAyah)
  const presetName = PRESETS.find((p) => p.id === masjid.preset)?.name ?? masjid.preset

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Pace: {presetName}</h3>
            <p className="text-sm text-stone-600">
              Khatm {khatm ? `planned for night ${khatm}` : 'not reached by night 30'} · {masjid.rakaat} rakaat by default
            </p>
          </div>
          <Button variant="secondary" onClick={() => setChangingPace((v) => !v)}>
            {changingPace ? 'Close' : 'Change pace for remaining nights'}
          </Button>
        </div>
        {changingPace && <ChangePace view={view} base={base} onDone={() => setChangingPace(false)} />}
      </Card>

      {warn.map((w) => <p key={w} className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{w}</p>)}

      <Card className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                <th className="px-4 py-2">Night</th>
                <th className="px-2 py-2">Recitation</th>
                <th className="px-2 py-2 text-right">Pages</th>
                <th className="px-2 py-2">Rakaat</th>
                <th className="px-2 py-2">Imam</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {nights.map((x) =>
                editing === x.n ? (
                  <tr key={x.n} className="border-b border-stone-100 bg-stone-50">
                    <td colSpan={6} className="px-4 py-3">
                      <EditNight view={view} base={base} n={x.n} onDone={() => setEditing(null)} />
                    </td>
                  </tr>
                ) : (
                  <tr key={x.n} className={cx('border-b border-stone-100', x.n === view.todayNight && 'bg-sky-50')}>
                    <td className="px-4 py-2">
                      <div className="font-medium">{x.n}</div>
                      <div className="text-xs text-stone-500">{formatDate(x.date)}</div>
                    </td>
                    <td className="px-2 py-2">
                      <div>{x.cancelled ? 'Cancelled' : x.end === null ? '—' : formatRange(x.start, x.end)}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                        <StateBadge state={x.state} />
                        {x.end !== null && juzLabel(x.start, x.end)}
                        {x.actualEnd !== null && Math.abs(x.pages - x.plannedPages) >= 0.5 && x.plannedPages > 0 && (
                          <span className={x.pages > x.plannedPages ? 'text-brand' : 'text-amber-700'}>
                            {x.pages > x.plannedPages ? '+' : '−'}
                            {Math.abs(x.pages - x.plannedPages).toFixed(1)} pages vs plan
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{x.end !== null ? x.pages.toFixed(1) : ''}</td>
                    <td className="px-2 py-2">{x.rakaat}</td>
                    <td className="px-2 py-2 text-stone-600">{x.imamName ?? ''}</td>
                    <td className="px-4 py-2 text-right">
                      <Button variant="ghost" onClick={() => setEditing(x.n)}>Edit</Button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function EditNight({ view, base, n, onDone }: { view: MasjidView; base: Night[]; n: number; onDone: () => void }) {
  const { masjid } = view
  const router = useRouter()
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const x = nights[n - 1]
  const recorded = x.actualEnd !== null || x.cancelled
  const [end, setEnd] = useState(x.plannedEnd !== null && x.plannedEnd >= x.start ? x.plannedEnd : x.start)
  const [hasRecitation, setHasRecitation] = useState(x.plannedEnd !== null)
  const [rakaat, setRakaat] = useState(String(x.rakaat))
  const [imam, setImam] = useState(x.imamName ?? '')
  const { pending, error, run } = useAction()

  const updated = base.map((y) => (y.n === n ? { ...y, plannedEnd: hasRecitation ? end : null } : y))
  const oldFinish = finishNight(base, masjid.startAyah)
  const newFinish = finishNight(updated, masjid.startAyah)

  const save = () =>
    run(async () => {
      const r = Number(rakaat)
      const rakaatOverride = r && r !== masjid.rakaat ? r : null
      if (rakaatOverride !== (view.nights.find((y) => y.n === n)?.rakaat ?? null) || (imam || null) !== (x.imamName ?? null))
        await setNightDetails({ data: { slug: masjid.slug, n, rakaat: rakaatOverride, imamName: imam || null } })
      if (!recorded && (hasRecitation ? end : null) !== x.plannedEnd)
        await saveSchedule({
          data: {
            slug: masjid.slug,
            plan: [{ n, plannedEnd: hasRecitation ? end : null }],
            summary: `Changed night ${n}’s planned end to ${hasRecitation ? formatRange(x.start, end) : 'no recitation'}`,
            publicNotice: newFinish !== oldFinish ? `The khatm is now planned for night ${newFinish ?? '—'} (was night ${oldFinish ?? '—'}).` : undefined,
          },
        })
      await router.invalidate()
      onDone()
    })

  return (
    <div className="space-y-3">
      <div className="font-medium">Edit night {n} · {formatDate(x.date)}</div>
      {recorded ? (
        <p className="text-sm text-stone-600">
          This night has already been recorded. To change what was recited, use the “Record a night” tab.
        </p>
      ) : (
        <div className="max-w-lg space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={hasRecitation} onChange={(e) => setHasRecitation(e.target.checked)} />
            Recitation planned this night
          </label>
          {hasRecitation && (
            <Field label={`Ends at (the night starts at ${formatRef(x.start)})`} hint="Later nights keep their planned ends, so they pick up from here automatically.">
              <AyahPicker value={end} min={x.start} onChange={setEnd} />
            </Field>
          )}
          {hasRecitation && <p className="text-sm text-stone-600">{formatRange(x.start, end)} · {pagesIn(x.start, end).toFixed(1)} pages</p>}
          {newFinish !== oldFinish && <p className="text-sm text-amber-800">This moves the khatm from night {oldFinish ?? '—'} to night {newFinish ?? '—'}.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        <Field label="Rakaat this night">
          <Input type="number" min={2} max={40} step={2} value={rakaat} onChange={(e) => setRakaat(e.target.value)} className="w-28" />
        </Field>
        <Field label="Imam leading">
          <Input value={imam} onChange={(e) => setImam(e.target.value)} placeholder="Optional" className="w-56" />
        </Field>
      </div>
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button onClick={save} disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  )
}

function ChangePace({ view, base, onDone }: { view: MasjidView; base: Night[]; onDone: () => void }) {
  const { masjid } = view
  const router = useRouter()
  const firstOpen = base.find((x) => x.actualEnd === null && !x.cancelled)?.n ?? 31
  const [from, setFrom] = useState(Math.max(firstOpen, 1))
  const [pace, setPace] = useState<PaceValue>({ preset: masjid.preset, snap: masjid.snap, finishNight: finishNight(base, masjid.startAyah) ?? 30 })
  const result = useMemo(
    () => replanFrom(base, from, { ...pace, rakaat: masjid.rakaat, startAyah: masjid.startAyah }),
    [view.nights, from, pace, masjid.rakaat],
  )
  const { pending, error, run } = useAction()
  const oldFinish = finishNight(base, masjid.startAyah)
  const newFinish = finishNight(result, masjid.startAyah)
  if (firstOpen > 30) return <p className="mt-3 text-sm text-stone-600">Every night has been recorded.</p>
  return (
    <div className="mt-4 space-y-4 border-t border-stone-200 pt-4">
      <Field label="Apply from night">
        <Input type="number" min={firstOpen} max={30} value={from} onChange={(e) => setFrom(Math.max(firstOpen, Math.min(30, Number(e.target.value) || firstOpen)))} className="w-28" />
      </Field>
      <PacePicker value={pace} onChange={setPace} rakaat={masjid.rakaat} />
      <div>
        <div className="mb-2 text-sm text-stone-600">Khatm: night {oldFinish ?? '—'} → <strong>night {newFinish ?? '—'}</strong></div>
        <SchedulePreview nights={result} before={base} firstNightDate={masjid.firstNightDate} startAyah={masjid.startAyah} fromNight={from} />
      </div>
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            run(async () => {
              await saveSchedule({
                data: {
                  slug: masjid.slug,
                  plan: result.filter((x) => x.n >= from).map((x) => ({ n: x.n, plannedEnd: x.plannedEnd })),
                  preset: pace.preset,
                  snap: pace.snap,
                  summary: `Changed the pace from night ${from} to “${PRESETS.find((p) => p.id === pace.preset)?.name}”`,
                  publicNotice: newFinish !== oldFinish ? `The khatm is now planned for night ${newFinish ?? '—'} (was night ${oldFinish ?? '—'}).` : undefined,
                },
              })
              await router.invalidate()
              onDone()
            })
          }
        >
          {pending ? 'Saving…' : 'Apply new pace'}
        </Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  )
}
