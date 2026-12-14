import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import { getMasjidView } from '../fns/masjid.functions'
import { getQuranChunk } from '../fns/quran.functions'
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

type OpeningAyah = { arabic: string; source: 'quran-foundation' | 'fallback' }

/**
 * The Arabic text of each pair's first ayah, from the Quran Foundation API through the server (an offline copy,
 * labelled as such, if the API can't be reached). Loads the current pair and the next one, so moving on is instant.
 */
function useOpeningAyat(ids: (number | null | undefined)[]) {
  const [cache, setCache] = useState<Record<number, OpeningAyah | 'error'>>({})
  const wanted = ids.filter((id): id is number => typeof id === 'number')
  const missing = wanted.filter((id) => !(id in cache))
  useEffect(() => {
    let live = true
    for (const id of missing)
      getQuranChunk({ data: { start: id, end: id, translation: 'none' } })
        .then((c) => live && setCache((m) => ({ ...m, [id]: c.verses[0]?.arabic ? { arabic: c.verses[0].arabic, source: c.source } : 'error' })))
        .catch(() => live && setCache((m) => ({ ...m, [id]: 'error' })))
    return () => {
      live = false
    }
  }, [missing.join(',')])
  return cache
}

/**
 * Type size for the opening ayah: as large as the screen allows, stepping down for longer ayat.
 * A pair that spans two surahs drops one step, to leave room for the second heading.
 */
const AYAH_SIZES = ['text-[min(7vw,13vh)]', 'text-[min(5.8vw,10.5vh)]', 'text-[min(4.8vw,8.5vh)]', 'text-[min(3.9vw,7vh)]', 'text-[min(3.2vw,5.6vh)]']
const ayahSize = (text: string, twoSurahs: boolean) => {
  const step = [60, 120, 220, 400].findIndex((max) => text.length <= max)
  return AYAH_SIZES[Math.min(AYAH_SIZES.length - 1, (step === -1 ? 4 : step) + (twoSurahs ? 1 : 0))]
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
  const opening = useOpeningAyat([pair?.start, nextPair?.start])
  const first = pair?.start != null ? opening[pair.start] : undefined

  // If the content is taller than the screen (a long opening ayah, or a small screen), first make the ayah's
  // type smaller, but no smaller than 60%, so it stays readable. If it still doesn't fit, scale everything down evenly.
  const mainRef = useRef<HTMLElement>(null)
  const ayahRef = useRef<HTMLParagraphElement>(null)
  const [vw, setVw] = useState(0)
  useEffect(() => {
    const onResize = () => setVw(window.innerWidth * 10000 + window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useLayoutEffect(() => {
    const main = mainRef.current
    const p = ayahRef.current
    const content = main?.firstElementChild as HTMLElement | null
    if (!main || !content) return
    content.style.transform = ''
    // Leave a margin: Arabic marks below the line draw a little outside the text box.
    const room = main.clientHeight * 0.94
    if (p) {
      p.style.fontSize = ''
      const base = parseFloat(getComputedStyle(p).fontSize)
      for (let scale = 0.9; content.offsetHeight > room && scale >= 0.6; scale -= 0.1) p.style.fontSize = `${base * scale}px`
    }
    if (content.offsetHeight > room) content.style.transform = `scale(${room / content.offsetHeight})`
  }, [first, i, n, vw])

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

      <main ref={mainRef} className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-[3vw] text-center">
        {!pair ? (
          <p className="font-display text-[clamp(28px,4vw,72px)]">{night.cancelled ? 'No Taraweeh tonight' : 'No recitation is planned for this night'}</p>
        ) : parts.length === 0 ? (
          <p className="font-display text-[clamp(28px,4vw,72px)]">Tonight’s portion is complete</p>
        ) : (
          // One compact line per surah (Arabic name, English name, ayat), so the opening ayah below can be large.
          <div className="w-full">
            <div className={parts.length > 1 ? 'space-y-[1.5vh]' : ''}>
              {parts.map((g) => (
                <div key={g.surah.n} className="flex flex-wrap items-baseline justify-center gap-x-[2.5vw] gap-y-[1vh]">
                  <span className={cx('arabic leading-[1.4]! text-[#d8b25e]', parts.length > 1 ? 'text-[min(3.8vw,6.5vh)]' : 'text-[min(4.6vw,8vh)]')}>{g.surah.name}</span>
                  <span className={cx('font-display', parts.length > 1 ? 'text-[min(3vw,5vh)]' : 'text-[min(3.6vw,6.2vh)]')}>{g.surah.translit}</span>
                  <span className={cx('font-extrabold tabular-nums', parts.length > 1 ? 'text-[min(3.4vw,5.8vh)]' : 'text-[min(4.2vw,7.4vh)]')}>{ayatLabel(g.from, g.to)}</span>
                </div>
              ))}
            </div>
            {/* The pair's opening ayah, so the congregation can recognise where the imam begins. */}
            <figure className="mx-auto mt-[3vh] max-w-[94vw] border-t border-white/10 pt-[2.5vh]">
              <figcaption className="mb-[1vh] text-[min(1.4vw,2.4vh)] font-semibold tracking-widest text-[#c8bbe0] uppercase">
                Starts with {fromAyahId(pair.start!).surah}:{fromAyahId(pair.start!).ayah}
              </figcaption>
              {first && first !== 'error' ? (
                <>
                  <p ref={ayahRef} lang="ar" className={cx('arabic leading-[1.8]!', ayahSize(first.arabic, parts.length > 1))}>{first.arabic}</p>
                  {first.source === 'fallback' && <p className="mt-[1vh] text-[min(1.1vw,2vh)] text-[#c8bbe0]">Arabic text from an offline copy, as Quran Foundation could not be reached.</p>}
                </>
              ) : first === 'error' ? (
                <p className="text-[min(1.4vw,2.4vh)] text-[#c8bbe0]">The ayah text couldn’t be loaded.</p>
              ) : (
                <p className="arabic text-[min(5.8vw,10.5vh)] opacity-0" aria-hidden>…</p>
              )}
            </figure>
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
            {pairs.length > 0 && (
              <div className="mt-1 text-[0.7em] opacity-70">
                Split evenly by page, so each pair is approximate. The imam may stop earlier or later.
                {first && first !== 'error' && first.source === 'quran-foundation' && ' Quran text from Quran Foundation.'}
              </div>
            )}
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
