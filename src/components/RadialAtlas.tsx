import { useEffect, useMemo, useState } from 'react'
import { juzRange, tally, type Coverage } from '../lib/coverage'
import { surahs } from '../lib/quran'

const R0 = 74
const R1 = 178
const GAP = 1.1 // degrees between juz
const BANDS = [
  { key: 'confirmed', cls: 'fill-emerald-500', label: 'Heard, confirmed' },
  { key: 'estimated', cls: 'fill-[url(#atlas-stripes)]', label: 'Heard, estimated' },
  { key: 'read', cls: 'fill-gold', label: 'Read yourself' },
  { key: 'upcoming', cls: 'fill-transparent stroke-stone-400 [stroke-dasharray:3_3]', label: 'Coming up' },
  { key: 'missing', cls: 'fill-stone-200', label: 'Not yet' },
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
 * The Quran as a 30-part rosette. Each juz is a wedge; from the centre outwards it is filled with the share of its
 * pages that are confirmed, estimated, read, coming up and not yet encountered. Every value comes from the coverage
 * bitmask; nothing is decorative. Newly heard juz glow once after a change.
 */
export function RadialAtlas({ cov, active, onPick, totals }: { cov: Coverage; active: number | null; onPick: (n: number) => void; totals: { heardPct: number; confirmedPct: number } }) {
  const stats: JuzStat[] = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const r = juzRange(i + 1)
        const t = tally(cov, r.start, r.end)
        const sh = (x: number) => x / t.total
        return {
          n: i + 1,
          shares: { confirmed: sh(t.confirmed), estimated: sh(t.estimated), read: sh(t.read), upcoming: sh(t.upcoming), missing: sh(t.missing) },
          heard: sh(t.heard),
          read: sh(t.read),
        }
      }),
    [cov],
  )

  // Which juz gained heard coverage since this browser last drew the atlas.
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

  // Surah boundaries as fine ticks on the outer rim, placed proportionally within their juz.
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
    <figure className="mx-auto w-full max-w-[460px]">
      <svg viewBox="-218 -218 436 436" className="h-auto w-full select-none" role="group" aria-label="Quran atlas: 30 juz arranged in a circle">
        <defs>
          <pattern id="atlas-stripes" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" className="fill-emerald-300" />
            <rect width="2" height="5" className="fill-emerald-500" opacity="0.55" />
          </pattern>
        </defs>

        {/* Surah ticks */}
        {ticks.map((deg, i) => (
          <line key={i} x1={pt(R1 + 6, deg).split(' ')[0]} y1={pt(R1 + 6, deg).split(' ')[1]} x2={pt(R1 + 11, deg).split(' ')[0]} y2={pt(R1 + 11, deg).split(' ')[1]} className="stroke-stone-400" strokeWidth={0.7} opacity={0.6} />
        ))}

        {stats.map((s) => {
          const from = (s.n - 1) * step + GAP / 2
          const to = s.n * step - GAP / 2
          let r = R0
          const isActive = active === s.n
          const label = `Juz ${s.n}: ${Math.round(s.heard * 100)}% heard (${Math.round(s.shares.confirmed * 100)}% confirmed), ${Math.round(s.read * 100)}% read yourself, ${Math.round(s.shares.upcoming * 100)}% coming up`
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
              style={{ animationDelay: `${s.n * 18}ms` }}
            >
              <title>{label}</title>
              {BANDS.map((b) => {
                const t = s.shares[b.key] * (R1 - R0)
                if (t <= 0.01) return null
                const d = sector(r, r + t, from, to)
                r += t
                return <path key={b.key} d={d} className={b.cls} />
              })}
              <path
                d={sector(R0, R1, from, to)}
                className={isActive || focus === s.n ? 'fill-transparent stroke-gold' : fresh.has(s.n) ? 'atlas-fresh fill-transparent stroke-gold' : 'fill-transparent stroke-transparent'}
                strokeWidth={isActive ? 2.5 : 1.5}
              />
              <text x={pt(R1 + 22, (from + to) / 2).split(' ')[0]} y={pt(R1 + 22, (from + to) / 2).split(' ')[1]} textAnchor="middle" dominantBaseline="central" className={isActive ? 'fill-gold text-[11px] font-bold' : 'fill-stone-500 text-[10px]'}>
                {s.n}
              </text>
            </g>
          )
        })}

        {/* Centre: an eight-pointed star, then the figure for the focused juz or the whole Quran */}
        <g aria-hidden className="pointer-events-none">
          <rect x={-46} y={-46} width={92} height={92} className="fill-surface stroke-gold/60" strokeWidth={1} />
          <rect x={-46} y={-46} width={92} height={92} transform="rotate(45)" className="fill-surface stroke-gold/60" strokeWidth={1} />
          <circle r={44} className="fill-surface" />
          {f ? (
            <>
              <text y={-14} textAnchor="middle" className="fill-stone-500 text-[10px] font-semibold tracking-[0.2em] uppercase">
                Juz {f.n}
              </text>
              <text y={12} textAnchor="middle" className="fill-stone-900 font-display text-[26px]">
                {Math.round(f.heard * 100)}%
              </text>
              <text y={30} textAnchor="middle" className="fill-stone-500 text-[9px]">
                heard
              </text>
            </>
          ) : (
            <>
              <text y={-14} textAnchor="middle" className="fill-stone-500 text-[9px] font-semibold tracking-[0.2em] uppercase">
                Heard
              </text>
              <text y={12} textAnchor="middle" className="fill-stone-900 font-display text-[28px]">
                {totals.heardPct}%
              </text>
              <text y={30} textAnchor="middle" className="fill-stone-500 text-[9px]">
                {totals.confirmedPct}% confirmed
              </text>
            </>
          )}
        </g>
      </svg>
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-stone-600">
        {BANDS.map((b) => (
          <span key={b.key} className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <rect width="12" height="12" rx="3" className={b.key === 'estimated' ? 'fill-emerald-300' : b.key === 'upcoming' ? 'fill-transparent stroke-stone-400 [stroke-dasharray:2_2]' : b.cls} />
            </svg>
            {b.label}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
