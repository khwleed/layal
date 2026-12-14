import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import { getMasjidView } from '../fns/masjid.functions'
import { formatDate } from '../lib/dates'
import { splitIntoPairs, type RakaatPair } from '../lib/pairs'
import { fromAyahId, surahs } from '../lib/quran'
import { MAX_NIGHTS } from '../lib/schedule'
import { buildNights } from '../lib/view'
import { ArrowLeftIcon, ArrowRightIcon, ExpandIcon, XIcon } from '../components/icons'
import { cx } from '../components/ui'

export const Route = createFileRoute('/m/$slug/screen')({
  validateSearch: z.object({ night: z.coerce.number().int().min(1).max(MAX_NIGHTS).optional() }),
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `Screen · ${loaderData.masjid.name}` : 'Screen' }] }),
  component: Screen,
})

/** The surahs in a range, e.g. Al-Baqarah 280–286 then Ali 'Imran 1–9. */
function segments(start: number, end: number) {
  const out: { surah: (typeof surahs)[number]; from: number; to: number }[] = []
  let id = start
  while (id <= end) {
    const { surah, ayah } = fromAyahId(id)
    const s = surahs[surah - 1]
    const last = Math.min(end, s.start + s.ayahs - 1)
    out.push({ surah: s, from: ayah, to: last - s.start + 1 })
    id = last + 1
  }
  return out
}

const ayatLabel = (from: number, to: number) => (from === to ? `Ayah ${from}` : `Ayat ${from}–${to}`)
const rakaatLabel = (p: RakaatPair) => (p.fromRakah === p.toRakah ? `Rakah ${p.fromRakah}` : `Rakaat ${p.fromRakah}–${p.toRakah}`)
const shortRange = (p: RakaatPair) =>
  p.start === null || p.end === null ? 'No new ayat' : segments(p.start, p.end).map((g) => `${g.surah.translit} ${g.from === g.to ? g.from : `${g.from}–${g.to}`}`).join(', ')

/**
 * Presentation mode for a screen in the masjid: tonight's portion, one pair of rakaat at a time, in very large type.
 * Whoever runs the screen moves on after each salah with a presentation clicker, the arrow keys, the space bar or the buttons.
 */
function Screen() {
  const view = Route.useLoaderData()
  const { masjid } = view
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const nights = useMemo(() => buildNights(masjid, view.nights, view.todayNight), [masjid, view.nights, view.todayNight])
  const n = search.night ?? Math.max(1, Math.min(MAX_NIGHTS, view.todayNight))
  const night = nights[n - 1]
  const pairs = useMemo(() => (night.end === null ? [] : splitIntoPairs(night.start, night.end, night.rakaat)), [night])

  // Remember the current pair for this night, so reloading the screen doesn't send it back to the start.
  const key = `screen:${masjid.slug}:${masjid.ramadanYear}:${n}`
  const [i, setI] = useState(0)
  useEffect(() => {
    const saved = Number(localStorage.getItem(key))
    setI(Number.isInteger(saved) && saved >= 0 && saved < pairs.length ? saved : 0)
  }, [key, pairs.length])
  const go = useCallback(
    (d: number) =>
      setI((cur) => {
        const v = Math.max(0, Math.min(pairs.length - 1, cur + d))
        localStorage.setItem(key, String(v))
        return v
      }),
    [key, pairs.length],
  )
  const setNight = (to: number) => navigate({ search: { night: Math.max(1, Math.min(MAX_NIGHTS, to)) }, replace: true })

  const toggleFullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      // Leave keys alone while the night dropdown has focus.
      if (e.target instanceof HTMLElement && e.target.closest('select, input, textarea')) return
      // Presentation clickers send PageDown/PageUp or the arrow keys.
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) (e.preventDefault(), go(1))
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) (e.preventDefault(), go(-1))
      else if (e.key === 'Home') go(-Infinity)
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  // Keep the screen awake while it is showing (where the browser supports it).
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const request = () =>
      (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        ?.request('screen')
        .then((l) => (lock = l))
        .catch(() => {})
    request()
    const onVisible = () => document.visibilityState === 'visible' && request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release().catch(() => {})
    }
  }, [])

  const pair = pairs[i]
  const nextPair = pairs[i + 1]
  const parts = pair && pair.start !== null && pair.end !== null ? segments(pair.start, pair.end) : []

  return (
    // `fixed!` because .hero-pattern sets position: relative, which would otherwise win.
    <div className="hero-pattern fixed! inset-0 flex flex-col overflow-hidden bg-[#1c1130] text-[#fbf7ee] select-none">
      <header className="relative flex items-center justify-between gap-4 px-[4vw] pt-[3vh] text-[clamp(14px,1.6vw,26px)]">
        <div className="min-w-0">
          <div className="truncate font-semibold">{masjid.name}</div>
          <div className="text-[#c8bbe0]">
            Night {n} · {formatDate(night.date)}
            {masjid.isDemo && <span className="ml-3 rounded-full bg-[#d8b25e]/20 px-3 py-0.5 text-[0.8em] text-[#d8b25e]">Demo schedule, simulated</span>}
          </div>
        </div>
        {pair && <div className="shrink-0 text-right font-semibold tracking-widest text-[#d8b25e] uppercase">{rakaatLabel(pair)}<span className="text-[#c8bbe0]"> of {night.rakaat}</span></div>}
      </header>

      <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-[4vw] text-center">
        {!pair ? (
          <p className="font-display text-[clamp(28px,4vw,72px)]">{night.cancelled ? 'No Taraweeh tonight' : 'No recitation is planned for this night'}</p>
        ) : parts.length === 0 ? (
          <p className="font-display text-[clamp(28px,4vw,72px)]">Tonight’s portion is complete</p>
        ) : (
          // A pair that runs into the next surah shows both, in smaller type so they fit.
          <div className={parts.length > 1 ? 'space-y-[3vh]' : ''}>
            {parts.map((g) => (
              <div key={g.surah.n}>
                <div className={cx('arabic leading-[1.5]! text-[#d8b25e]', parts.length > 1 ? 'text-[min(5vw,8vh)]' : 'text-[min(8vw,14vh)]')}>{g.surah.name}</div>
                <div className={cx('font-display leading-tight', parts.length > 1 ? 'text-[min(4vw,6.5vh)]' : 'text-[min(6vw,10vh)]')}>{g.surah.translit}</div>
                <div className={cx('mt-[1vh] leading-none font-extrabold tabular-nums', parts.length > 1 ? 'text-[min(6vw,9vh)]' : 'text-[min(9vw,16vh)]')}>
                  {ayatLabel(g.from, g.to)}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <footer className="relative px-[4vw] pb-[3vh] text-[clamp(14px,1.6vw,26px)]">
        {pairs.length > 0 && (
          <div className="mb-[2vh] flex justify-center gap-[0.6vw]" aria-hidden>
            {pairs.map((p, k) => (
              <span key={p.index} className={'h-[1vh] min-h-2 w-[3vw] max-w-12 rounded-full ' + (k < i ? 'bg-[#d8b25e]/60' : k === i ? 'bg-[#d8b25e]' : 'bg-white/15')} />
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0 text-[#c8bbe0]">
            {nextPair ? (
              <>
                Next, {rakaatLabel(nextPair).toLowerCase()}: <span className="font-semibold text-[#fbf7ee]">{shortRange(nextPair)}</span>
              </>
            ) : pair ? (
              'Last pair tonight'
            ) : null}
            {pairs.length > 0 && <div className="mt-1 text-[0.7em] opacity-70">Split evenly by page, so each pair is approximate. The imam may stop earlier or later.</div>}
          </div>
          {/* Controls stay small and dim so they don't distract during the salah. */}
          <div className="flex shrink-0 items-center gap-2 opacity-40 transition hover:opacity-100 focus-within:opacity-100">
            <Ctrl label="Previous pair" onClick={() => go(-1)} disabled={i === 0}><ArrowLeftIcon size={22} /></Ctrl>
            <Ctrl label="Next pair" onClick={() => go(1)} disabled={i >= pairs.length - 1}><ArrowRightIcon size={22} /></Ctrl>
            <select
              aria-label="Night"
              value={n}
              onChange={(e) => setNight(Number(e.target.value))}
              className="h-11 rounded-xl border border-white/20 bg-transparent px-2 text-base text-[#fbf7ee] [&>option]:text-black"
            >
              {nights.map((x) => <option key={x.n} value={x.n}>Night {x.n}</option>)}
            </select>
            <Ctrl label="Full screen (F)" onClick={toggleFullscreen}><ExpandIcon size={22} /></Ctrl>
            <Link to="/m/$slug" params={{ slug: masjid.slug }} aria-label="Close presentation" title="Close presentation" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20">
              <XIcon size={22} />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function Ctrl({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 disabled:opacity-30">
      {children}
    </button>
  )
}
