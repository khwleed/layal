import { useEffect, useMemo, useState } from 'react'
import { juzRange, tally, type Coverage } from '../lib/coverage'
import { surahs } from '../lib/quran'

const R0 = 76
const R1 = 178
const GAP = 1.35 // degrees between juz for crisp geometric separation
const BANDS = [
  { key: 'confirmed', cls: 'fill-emerald-500', label: 'Heard, confirmed' },
  { key: 'estimated', cls: 'fill-[url(#atlas-stripes)]', label: 'Heard, estimated' },
  { key: 'read', cls: 'fill-gold', label: 'Read yourself' },
  { key: 'upcoming', cls: 'fill-transparent stroke-stone-400 [stroke-dasharray:3_3]', label: 'Coming up' },
  { key: 'missing', cls: 'fill-stone-200/80', label: 'Not yet' },
] as const
type BandKey = (typeof BANDS)[number]['key']

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180
const pt = (r: number, deg: number) => `${(r * Math.cos(rad(deg))).toFixed(2)} ${(r * Math.sin(rad(deg))).toFixed(2)}`

/** An annular sector from radius a to b between two angles (degrees, clockwise from 12 o'clock). */
function sector(a: number, b: number, from: number, to: number) {
  const large = to - from > 180 ? 1 : 0
  return `M ${pt(b, from)} A ${b} ${b} 0 ${large} 1 ${pt(b, to)} L ${pt(a, to)} A ${a} ${a} 0 ${large} 0 ${pt(a, from)} Z`
}

type JuzStat = { n: number; shares: Record<BandKey, number>; heard: number; read: number }

/**
 * Layal's signature 30-juz radial Quran atlas.
 * Each juz is a proportional wedge filled radially from the centre outward by real coverage status.
 * Its central octagram and crescent medallion echo the Layal brand emblem.
 */
export function RadialAtlas({
  cov,
  active,
  onPick,
  totals,
}: {
  cov: Coverage
  active: number | null
  onPick: (n: number) => void
  totals: { heardPct: number; confirmedPct: number }
}) {
  const stats: JuzStat[] = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const r = juzRange(i + 1)
        const t = tally(cov, r.start, r.end)
        const sh = (x: number) => x / t.total
        return {
          n: i + 1,
          shares: {
            confirmed: sh(t.confirmed),
            estimated: sh(t.estimated),
            read: sh(t.read),
            upcoming: sh(t.upcoming),
            missing: sh(t.missing),
          },
          heard: sh(t.heard),
          read: sh(t.read),
        }
      }),
    [cov],
  )

  const [fresh, setFresh] = useState<Set<number>>(new Set())
  useEffect(() => {
    const key = 'tt-atlas-heard'
    let prev: number[] = []
    try {
      prev = JSON.parse(localStorage.getItem(key) ?? '[]')
    } catch {}
    const now = stats.map((s) => Math.round(s.heard * 1000))
    if (prev.length === 30) setFresh(new Set(stats.filter((s, i) => now[i] > prev[i]).map((s) => s.n)))
    localStorage.setItem(key, JSON.stringify(now))
  }, [stats])

  const [hover, setHover] = useState<number | null>(null)
  const focus = hover ?? active
  const f = focus ? stats[focus - 1] : null
  const step = 360 / 30

  // Surah boundaries as fine ticks on the outer rim.
  const ticks = useMemo(() => {
    const out: number[] = []
    for (const s of surahs) {
      for (let j = 1; j <= 30; j++) {
        const r = juzRange(j)
        if (s.start >= r.start && s.start <= r.end) {
          out.push((j - 1) * step + GAP / 2 + ((s.start - r.start) / (r.end - r.start + 1)) * (step - GAP))
          break
        }
      }
    }
    return out
  }, [])

  return (
    <figure className="mx-auto w-full max-w-[470px]">
      <svg viewBox="-222 -222 444 444" className="h-auto w-full select-none" role="group" aria-label="Quran atlas: 30 juz arranged in a circle">
        <defs>
          <pattern id="atlas-stripes" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" className="fill-emerald-300" />
            <rect width="2" height="5" className="fill-emerald-500" opacity="0.55" />
          </pattern>
          <radialGradient id="atlas-ambient" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#a7a4dc" stopOpacity="0.11" />
            <stop offset="68%" stopColor="#d8c39b" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#080b12" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle celestial framing rings + lunar crescent at 12 o'clock */}
        <circle r={R1 + 16} fill="url(#atlas-ambient)" />
        <circle r={R1 + 6} className="fill-none stroke-stone-300/35" strokeWidth={0.7} />
        <circle r={R0 - 6} className="fill-none stroke-gold/30" strokeWidth={0.75} />
        <g transform={`translate(0, ${-(R1 + 6)})`}>
          <circle r={3.6} className="fill-gold" />
          <circle cx={1.6} cy={-0.5} r={3.1} className="fill-surface" />
        </g>

        {/* Surah ticks */}
        {ticks.map((deg, i) => {
          const [x1, y1] = pt(R1 + 6, deg).split(' ')
          const [x2, y2] = pt(R1 + 11, deg).split(' ')
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-stone-400" strokeWidth={0.65} opacity={0.5} />
        })}

        {stats.map((s) => {
          const from = (s.n - 1) * step + GAP / 2
          const to = s.n * step - GAP / 2
          const isActive = active === s.n
          const isFocused = focus === s.n
          const rStart = R0
          const rEnd = isActive ? R1 + 4 : isFocused ? R1 + 2 : R1
          let r = rStart
          const label = `Juz ${s.n}: ${Math.round(s.heard * 100)}% heard (${Math.round(s.shares.confirmed * 100)}% confirmed), ${Math.round(s.read * 100)}% read yourself, ${Math.round(s.shares.upcoming * 100)}% coming up`
          const [tx, ty] = pt(R1 + 24, (from + to) / 2).split(' ')
          return (
            <g
              key={s.n}
              role="button"
              tabIndex={0}
              aria-pressed={isActive}
              aria-label={label}
              onClick={() => onPick(s.n)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(s.n))}
              onMouseEnter={() => setHover(s.n)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(s.n)}
              onBlur={() => setHover(null)}
              className="atlas-wedge cursor-pointer outline-none"
              style={{ animationDelay: `${s.n * 14}ms` }}
            >
              <title>{label}</title>
              {BANDS.map((b) => {
                const t = s.shares[b.key] * (rEnd - rStart)
                if (t <= 0.01) return null
                const d = sector(r, r + t, from, to)
                r += t
                return <path key={b.key} d={d} className={b.cls} style={{ transition: 'd 220ms ease-out' }} />
              })}
              <path
                d={sector(rStart, rEnd, from, to)}
                className={
                  isActive || isFocused
                    ? 'fill-transparent stroke-gold'
                    : fresh.has(s.n)
                      ? 'atlas-fresh fill-transparent stroke-gold'
                      : 'fill-transparent stroke-transparent'
                }
                strokeWidth={isActive ? 2.4 : 1.5}
              />
              <text
                x={tx}
                y={ty}
                textAnchor="middle"
                dominantBaseline="central"
                className={
                  isActive
                    ? 'fill-gold text-[11px] font-bold'
                    : isFocused
                      ? 'fill-stone-900 text-[10.5px] font-semibold'
                      : 'fill-stone-500 text-[10px]'
                }
              >
                {s.n}
              </text>
            </g>
          )
        })}

        {/* Centre: Layal geometric octagram medallion */}
        <g aria-hidden className="pointer-events-none">
          <rect x={-48} y={-48} width={96} height={96} rx={3} className="fill-surface stroke-gold/55" strokeWidth={1.1} />
          <rect x={-48} y={-48} width={96} height={96} rx={3} transform="rotate(45)" className="fill-surface stroke-gold/55" strokeWidth={1.1} />
          <circle r={46} className="fill-surface" />
          {/* Tiny Layal crescent motif at the top of the medallion */}
          <path d="M 1.2 -36 A 4.8 4.8 0 1 0 4.8 -29.2 A 3.8 3.8 0 1 1 1.2 -36 Z" className="fill-gold/80" />
          {f ? (
            <>
              <text y={-13} textAnchor="middle" className="fill-stone-500 text-[9.5px] font-semibold tracking-[0.2em] uppercase">
                Juz {f.n}
              </text>
              <text y={13} textAnchor="middle" className="fill-stone-900 font-display text-[28px]">
                {Math.round(f.heard * 100)}%
              </text>
              <text y={31} textAnchor="middle" className="fill-stone-500 text-[9.5px]">
                {f.read > 0.01 ? `heard · ${Math.round(f.read * 100)}% read` : 'heard'}
              </text>
            </>
          ) : (
            <>
              <text y={-13} textAnchor="middle" className="fill-stone-500 text-[9px] font-semibold tracking-[0.2em] uppercase">
                Heard
              </text>
              <text y={13} textAnchor="middle" className="fill-stone-900 font-display text-[30px]">
                {totals.heardPct}%
              </text>
              <text y={31} textAnchor="middle" className="fill-stone-500 text-[9.5px]">
                {totals.confirmedPct}% confirmed
              </text>
            </>
          )}
        </g>
      </svg>

      <figcaption className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-stone-600">
        {BANDS.map((b) => (
          <span key={b.key} className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <rect
                width="12"
                height="12"
                rx="3"
                className={
                  b.key === 'estimated'
                    ? 'fill-emerald-300'
                    : b.key === 'upcoming'
                      ? 'fill-transparent stroke-stone-400 [stroke-dasharray:2_2]'
                      : b.cls
                }
              />
            </svg>
            {b.label}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
