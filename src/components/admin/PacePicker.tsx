import { SNAP_LABELS, type SnapUnit } from '../../lib/quran'
import { useMemo } from 'react'
import { PRESETS, generatePlan, presetFinishNight, resolve, type PresetId } from '../../lib/schedule'
import { Field, Input, Select, cx } from '../ui'

export type PaceValue = { preset: PresetId; snap: SnapUnit; finishNight: number }

/** Pages per night for a preset, for the tiny chart on each tile. */
function useShapes(rakaat: number, snap: SnapUnit, finishNight: number) {
  return useMemo(() => {
    const out: Partial<Record<PresetId, number[]>> = {}
    for (const p of PRESETS) {
      try {
        out[p.id] = resolve(generatePlan({ preset: p.id, rakaat, snap: p.defaultSnap, finishNight })).map((x) => (x.end === null ? 0 : x.pages))
      } catch {
        out[p.id] = []
      }
    }
    return out
  }, [rakaat, snap, finishNight])
}

function Shape({ pages, selected }: { pages: number[]; selected: boolean }) {
  const max = Math.max(1, ...pages)
  return (
    <div className="flex h-9 items-end gap-[2px]" aria-hidden="true">
      {pages.map((v, i) => (
        <div
          key={i}
          className={cx('flex-1 rounded-sm', v === 0 ? 'bg-stone-100' : selected ? 'bg-emerald-600' : 'bg-stone-300')}
          style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  )
}

export function PacePicker({ value, onChange, rakaat }: { value: PaceValue; onChange: (v: PaceValue) => void; rakaat: number }) {
  const shapes = useShapes(rakaat, value.snap, value.finishNight)
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PRESETS.map((p) => {
          const selected = value.preset === p.id
          const finish = presetFinishNight({ preset: p.id, rakaat, snap: value.snap, finishNight: value.finishNight })
          return (
            <button
              type="button"
              key={p.id}
              onClick={() => onChange({ ...value, preset: p.id, snap: p.defaultSnap })}
              className={cx(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition',
                selected ? 'border-2 border-emerald-600 bg-emerald-50' : 'border-stone-200 bg-surface hover:border-stone-400',
              )}
            >
              <Shape pages={shapes[p.id] ?? []} selected={selected} />
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{p.name}</span>
                <span className="text-xs text-stone-500">{p.id === 'custom' ? 'you choose' : `khatm night ${finish}`}</span>
              </div>
              <p className="mt-1 text-xs text-stone-600">{p.description}</p>
            </button>
          )
        })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {value.preset === 'custom' && (
          <Field label="Finish on night">
            <Input
              type="number"
              min={1}
              max={30}
              value={value.finishNight}
              onChange={(e) => onChange({ ...value, finishNight: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
            />
          </Field>
        )}
        {value.preset !== 'ruku' && (
          <Field label="End each night at" hint="Nights are rounded to the nearest natural stopping point.">
            <Select value={value.snap} onChange={(e) => onChange({ ...value, snap: e.target.value as SnapUnit })}>
              {(Object.keys(SNAP_LABELS) as SnapUnit[]).map((k) => (
                <option key={k} value={k}>{SNAP_LABELS[k]}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
    </div>
  )
}
