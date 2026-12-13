import { Link, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import { discover, getHome, type DiscoverCard } from '../fns/discover.functions'
import { TonightPanel } from '../components/home/TonightPanel'
import { startDemo } from '../fns/auth.functions'
import { MasjidCard } from '../components/discover/MasjidCard'
import { interpret, parsePortion } from '../lib/search'
import { useCompareList } from '../lib/compare'
import { formatRange, TOTAL_AYAHS } from '../lib/quran'
import { ColumnsIcon, ListIcon, LocateIcon, MapIcon, SearchIcon, SlidersIcon, SparkIcon, XIcon } from '../components/icons'
import { cx } from '../components/ui'

const MasjidMap = lazy(() => import('../components/discover/MasjidMap').then((m) => ({ default: m.MasjidMap })))

const search = z.object({
  q: z.string().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  place: z.string().max(80).optional(),
  from: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
  to: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
})

export const Route = createFileRoute('/discover')({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const portion = deps.from && deps.to ? { start: deps.from, end: deps.to } : deps.q ? parsePortion(deps.q) : null
    const intent = deps.q ? interpret(deps.q) : { kind: 'empty' as const }
    const [d, home] = await Promise.all([
      discover({
        data: {
          lat: deps.lat,
          lng: deps.lng,
          q: intent.kind === 'text' ? intent.q : undefined,
          portion: portion ? { start: portion.start, end: portion.end } : undefined,
        },
      }),
      getHome(),
    ])
    return { ...d, home }
  },
  head: () => ({ meta: [{ title: 'Discover · Taraweeh Tracker' }] }),
  component: Discover,
})

type Filters = {
  rakaat: 'any' | '8' | '10' | '20'
  sisters: boolean
  wheelchair: boolean
  parking: boolean
  startsBy: string // HH:MM or ''
  maxMiles: number // 0 = any
  verified: boolean
  khatmBy27: boolean
  newToMe: boolean
  portionTonight: boolean
  size: 'any' | 'smaller' | 'larger'
  maxMinutes: number // 0 = any
}
const DEFAULT_FILTERS: Filters = { rakaat: 'any', sisters: false, wheelchair: false, parking: false, startsBy: '', maxMiles: 0, verified: false, khatmBy27: false, newToMe: false, portionTonight: false, size: 'any', maxMinutes: 0 }
/** The masjid's own typical attendance, else its capacity. Never app check-ins. */
const SIZE_SPLIT = 250
const congregation = (c: DiscoverCard) => c.typicalAttendance ?? c.capacity

function applyFilters(cards: DiscoverCard[], f: Filters, portion: boolean) {
  return cards.filter((c) => {
    // Unclaimed listings match on last Ramadan's reported count or, failing that, the labelled estimate.
    if (f.rakaat !== 'any' && String(c.listing === 'directory' ? (c.rakaatLastYear ?? c.rakaatEstimate) : c.rakaat) !== f.rakaat) return false
    if (f.sisters && c.sisters !== 'yes') return false
    if (f.wheelchair && c.wheelchair !== 'yes') return false
    if (f.parking && c.parking !== 'yes') return false
    if (f.startsBy && (!c.startTime || c.startTime > f.startsBy)) return false
    if (f.maxMiles && (c.distanceKm === null || c.distanceKm * 0.621371 > f.maxMiles)) return false
    if (f.verified && c.verification !== 'verified') return false
    if (f.size !== 'any') {
      const n = congregation(c)
      if (n == null || (f.size === 'smaller' ? n >= SIZE_SPLIT : n < SIZE_SPLIT)) return false
    }
    if (f.maxMinutes && (c.durationMin == null || c.durationMin > f.maxMinutes)) return false
    if (f.khatmBy27 && (!c.khatmNight || c.khatmNight > 27)) return false
    if (f.newToMe && !(c.unheardTonight && c.unheardTonight > 0)) return false
    if (portion && !c.portionMatch) return false
    if (portion && f.portionTonight && !c.portionMatch?.tonight) return false
    return true
  })
}

const activeFilterCount = (f: Filters) => Object.entries(f).filter(([k, v]) => v !== (DEFAULT_FILTERS as Record<string, unknown>)[k]).length

function Discover() {
  const data = Route.useLoaderData()
  const s = Route.useSearch()
  const navigate = useNavigate({ from: '/discover' })
  const router = useRouter()
  const [text, setText] = useState(s.q ?? '')
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [view, setView] = useState<'map' | 'list'>('list')
  const [active, setActive] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [sort, setSort] = useState<'distance' | 'time' | 'new' | 'short' | 'khatm'>('distance')
  const compare = useCompareList()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const portion = s.from && s.to ? { start: s.from, end: s.to, label: formatRange(s.from, s.to) } : s.q ? parsePortion(s.q) : null
  const intent = s.q ? interpret(s.q) : null
  const origin =
    s.lat !== undefined && s.lng !== undefined
      ? { lat: s.lat, lng: s.lng, label: s.place ?? 'Your location' }
      : data.origin
        ? { lat: data.origin.lat, lng: data.origin.lng, label: data.origin.label ?? 'Your area' }
        : null

  const results = useMemo(() => {
    const r = applyFilters(data.cards, filters, !!portion)
    if (sort === 'time') r.sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'))
    if (sort === 'new') r.sort((a, b) => (b.unheardTonight ?? -1) - (a.unheardTonight ?? -1))
    if (sort === 'short') r.sort((a, b) => (a.durationMin ?? 999) - (b.durationMin ?? 999))
    if (sort === 'khatm') r.sort((a, b) => (a.khatmNight ?? 99) - (b.khatmNight ?? 99))
    return r
  }, [data.cards, filters, sort, !!portion])
  // Name matches when someone typed a surah name that is also part of a masjid's name (e.g. "Furqan").
  const nameMatches = intent?.kind === 'portion' && s.q ? data.cards.filter((c) => c.name.toLowerCase().includes(s.q!.trim().toLowerCase())) : []

  const submit = async (q: string) => {
    setNotice(null)
    const i = interpret(q)
    if (i.kind === 'postcode') {
      try {
        const pc = i.postcode
        const full = pc.length > 4
        const res = await fetch(`https://api.postcodes.io/${full ? 'postcodes' : 'outcodes'}/${encodeURIComponent(pc)}`)
        if (!res.ok) throw new Error()
        const j = (await res.json()) as { result: { latitude: number; longitude: number } }
        navigate({ search: { lat: j.result.latitude, lng: j.result.longitude, place: pc } })
      } catch {
        setNotice(`We couldn’t look up “${q}”. Check the postcode, or try a town name.`)
      }
      return
    }
    if (i.kind === 'place') return navigate({ search: { lat: i.lat, lng: i.lng, place: i.name } })
    if (i.kind === 'empty') return navigate({ search: { lat: s.lat, lng: s.lng, place: s.place } })
    navigate({ search: { q, lat: s.lat, lng: s.lng, place: s.place } })
  }

  const locate = () => {
    setNotice(null)
    if (!('geolocation' in navigator)) return setNotice('Location isn’t available in this browser. Search by postcode or town instead.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false)
        // Rounded to ~100 m and kept in the page address only; never stored on the server.
        navigate({ search: { ...s, lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000, place: 'Your location' } })
      },
      () => {
        setLocating(false)
        setNotice('Location permission was declined. You can still search by postcode, town or masjid name.')
      },
      { timeout: 10000, maximumAge: 300000 },
    )
  }

  // Real location by default: ask once per visit when nothing else sets the origin (not in the demo, which is pinned to UCL).
  useEffect(() => {
    if (s.lat !== undefined || data.origin?.label !== 'central London') return
    try {
      if (sessionStorage.getItem('tt-asked-location')) return
      sessionStorage.setItem('tt-asked-location', '1')
    } catch {}
    locate()
  }, [])

  const select = (slug: string) => {
    setActive(slug)
    document.getElementById(`card-${slug}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const allDemo = data.cards.some((c) => c.isDemo)

  return (
    <div className="lg:grid lg:h-[100dvh] lg:grid-cols-[minmax(380px,460px)_minmax(0,1fr)]">
      {/* Results column */}
      <div className={cx('flex min-h-0 flex-col lg:overflow-y-auto', view === 'map' && 'hidden lg:flex')}>
        <div className="sticky top-[57px] z-20 border-b border-stone-200 bg-page/95 px-4 pt-4 pb-3 backdrop-blur md:top-0 md:px-6">
          <h1 className="font-display text-2xl md:text-3xl">Where should I pray Taraweeh tonight?</h1>
          <form
            className="mt-3 flex gap-2"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              submit(text)
            }}
          >
            <label className="relative flex-1">
              <span className="sr-only">Postcode, town, masjid or surah</span>
              <SearchIcon size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Postcode, town, masjid or surah"
                className="h-12 w-full rounded-xl border border-stone-300 bg-surface pr-3 pl-10 text-[15px] focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </label>
            <button type="button" onClick={locate} disabled={locating} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-surface text-stone-700 hover:bg-stone-50" aria-label="Use my location" title="Use my location">
              <LocateIcon size={20} className={locating ? 'animate-pulse' : undefined} />
            </button>
          </form>
          <div className="mt-2 flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
            <span className="shrink-0 text-stone-500">{origin ? `Near ${origin.label} · straight-line distances` : 'Search a postcode or town to sort by distance'}</span>
            {['Maryam', 'Al-Kahf', 'Juz 16', 'Ya-Sin'].map((ex) => (
              <button key={ex} onClick={() => (setText(ex), submit(ex))} className="shrink-0 rounded-full border border-stone-200 px-2.5 py-1 text-stone-600 hover:border-stone-300 hover:text-stone-900">
                {ex}
              </button>
            ))}
          </div>
          {notice && <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{notice}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium', activeFilterCount(filters) ? 'border-emerald-500 bg-emerald-50 text-brand-strong' : 'border-stone-200 text-stone-700')}
            >
              <SlidersIcon size={16} /> Filters{activeFilterCount(filters) ? ` · ${activeFilterCount(filters)}` : ''}
            </button>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-9 rounded-lg border border-stone-200 bg-surface px-2 text-sm" aria-label="Sort by">
              <option value="distance">Nearest</option>
              <option value="time">Earliest start</option>
              <option value="short">Shortest Taraweeh</option>
              <option value="khatm">Earliest khatm</option>
              {data.signedIn && <option value="new">Most new to me</option>}
            </select>
            <span className="ml-auto text-sm text-stone-500" aria-live="polite">
              {results.length} {results.length === 1 ? 'masjid' : 'masajid'}
            </span>
          </div>
          {showFilters && <FilterPanel f={filters} set={setFilters} signedIn={data.signedIn} portion={!!portion} />}
        </div>

        <div className="flex-1 space-y-3 px-4 py-4 md:px-6">
          {allDemo && (
            <p className="rounded-xl border border-dashed border-gold/60 bg-gold-soft/50 px-3 py-2 text-xs text-gold-ink">
              Demo: real masajid near UCL (names and locations from OpenStreetMap) on a simulated evening, 21 Feb 2027 (night 15). Cards marked Demo have simulated Taraweeh times, rakaat and nightly portions that the masjid has not published. Facilities and congregation size stay unknown.
            </p>
          )}
          {portion && (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-hero px-4 py-3 text-hero-ink">
              <div>
                <div className="text-xs font-semibold tracking-wider text-hero-soft uppercase">Searching by Quran portion</div>
                <div className="font-semibold">{portion.label}</div>
                <div className="text-xs text-hero-soft">Masajid reciting any of it from tonight onwards</div>
              </div>
              <button onClick={() => (setText(''), navigate({ search: { lat: s.lat, lng: s.lng, place: s.place } }))} aria-label="Clear portion search" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10">
                <XIcon size={18} />
              </button>
            </div>
          )}
          {portion && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={filters.portionTonight} onChange={(e) => setFilters({ ...filters, portionTonight: e.target.checked })} />
              Only masajid reciting it tonight
            </label>
          )}
          {data.home && !portion && <TonightPanel home={data.home} />}
          {!allDemo && data.cards.length > 0 && !data.cards.some((c) => c.listing === 'participating') && !portion && (
            <div className="rounded-2xl border border-stone-200 bg-surface p-4 text-sm text-stone-600">
              <p className="font-semibold text-stone-900">These are real masajid near you, from OpenStreetMap.</p>
              <p className="mt-1">
                None has published its Ramadan 2027 Taraweeh plan here yet, so times and facilities show as unknown rather than guessed. Rakaat marked ~ on the map are estimates until a masjid or worshipper confirms them. Ramadan is
                expected to begin around 8 February 2027. If you help run one,{' '}
                <Link to="/admin/new" className="font-semibold text-brand underline">
                  set up its schedule
                </Link>{' '}
                or open its listing and claim it.
              </p>
            </div>
          )}
          {!data.signedIn && <DemoInvite />}
          {results.length === 0 ? (
            <Empty portion={!!portion} filters={activeFilterCount(filters) > 0} reset={() => setFilters(DEFAULT_FILTERS)} />
          ) : (
            results.map((c) => (
              <MasjidCard key={c.slug} c={c} active={active === c.slug} onSelect={() => setActive(c.slug)} comparing={compare.list.includes(c.slug)} onCompare={() => compare.toggle(c.slug)} portionLabel={portion?.label} />
            ))
          )}
          {nameMatches.length > 0 && (
            <div className="pt-2">
              <h2 className="mb-2 text-sm font-semibold text-stone-600">Masajid named “{s.q}”</h2>
              {nameMatches.map((c) => (
                <Link key={c.slug} to="/m/$slug" params={{ slug: c.slug }} className="block rounded-xl border border-stone-200 px-4 py-3 text-sm font-semibold hover:border-stone-300">
                  {c.name}
                </Link>
              ))}
            </div>
          )}
          <p className="pt-4 text-xs text-stone-500">
            Masajid are listed by distance, never ranked by merit. Congregation sizes are the masjid’s own figures where given, not live counts.{' '}
            <Link to="/about" className="underline">How this works</Link>
          </p>
        </div>
      </div>

      {/* Map column */}
      <div className={cx('relative h-[calc(100dvh-57px-84px)] lg:h-[100dvh]', view === 'list' && 'hidden lg:block')}>
        {mounted && (
          <Suspense fallback={<div className="flex h-full items-center justify-center bg-stone-100 text-sm text-stone-500">Loading map…</div>}>
            <MasjidMap className="h-full w-full" cards={results} origin={origin} active={active} onSelect={(slug) => (window.matchMedia('(min-width: 1024px)').matches ? select(slug) : setActive(slug))} />
          </Suspense>
        )}
        {active && view === 'map' && <MapPeek card={data.cards.find((c) => c.slug === active)!} onClose={() => setActive(null)} />}
      </div>

      {/* Mobile: map/list toggle */}
      <div className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 rounded-full bg-stone-900 p-1 text-sm font-semibold text-page shadow-xl lg:hidden">
        <button onClick={() => setView('list')} aria-pressed={view === 'list'} className={cx('flex h-10 items-center gap-1.5 rounded-full px-4', view === 'list' && 'bg-page text-stone-900')}>
          <ListIcon size={16} /> List
        </button>
        <button onClick={() => setView('map')} aria-pressed={view === 'map'} className={cx('flex h-10 items-center gap-1.5 rounded-full px-4', view === 'map' && 'bg-page text-stone-900')}>
          <MapIcon size={16} /> Map
        </button>
      </div>

      {compare.list.length > 0 && (
        <div className="fixed right-4 bottom-40 z-30 lg:right-6 lg:bottom-6">
          <Link to="/compare" search={{ s: compare.list.join(',') }} className="flex h-12 items-center gap-2 rounded-full bg-gold px-5 text-sm font-bold text-on-gold shadow-xl">
            <ColumnsIcon size={18} /> Compare {compare.list.length}
          </Link>
        </div>
      )}
    </div>
  )

  function DemoInvite() {
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState<string | null>(null)
    return (
      <div className="hero-pattern overflow-hidden rounded-2xl bg-hero p-5 text-hero-ink">
        <p className="font-display text-xl leading-snug">Every masjid’s Taraweeh, one Quran journey.</p>
        <ol className="mt-3 space-y-1.5 text-sm text-hero-soft">
          <li><span className="text-gold">1</span>&ensp;See which part of the Quran each masjid near you recites tonight.</li>
          <li><span className="text-gold">2</span>&ensp;Prepare with the Arabic, a translation, recitation and tafsir.</li>
          <li><span className="text-gold">3</span>&ensp;Watch your own journey through the Quran fill in, across every masjid you pray at.</li>
        </ol>
        <p className="mt-3 text-xs text-hero-soft">Try it in a simulated Ramadan, already at night 15. No sign-up, and your changes stay private.</p>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            try {
              await startDemo()
              await router.invalidate()
              window.scrollTo({ top: 0 })
            } catch (e) {
              setErr((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
          className="mt-3 h-10 rounded-xl bg-gold px-4 text-sm font-bold text-on-gold disabled:opacity-60"
        >
          {busy ? 'Setting up…' : 'Explore the demo'}
        </button>
        {err && <p className="mt-2 text-xs text-amber-200">{err}</p>}
      </div>
    )
  }
}

function FilterPanel({ f, set, signedIn, portion }: { f: Filters; set: (f: Filters) => void; signedIn: boolean; portion: boolean }) {
  const Toggle = ({ k, label }: { k: keyof Filters; label: string }) => (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={!!f[k]} onChange={(e) => set({ ...f, [k]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-stone-200 bg-surface p-3">
      <fieldset className="col-span-2 flex flex-wrap items-center gap-2 text-sm">
        <legend className="sr-only">Rakaat</legend>
        <span className="text-stone-500">Rakaat</span>
        {(['any', '8', '10', '20'] as const).map((r) => (
          <button key={r} type="button" onClick={() => set({ ...f, rakaat: r })} aria-pressed={f.rakaat === r} className={cx('h-8 rounded-lg px-3', f.rakaat === r ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-700')}>
            {r === 'any' ? 'Any' : r}
          </button>
        ))}
      </fieldset>
      <Toggle k="sisters" label="Sisters’ space" />
      <Toggle k="wheelchair" label="Step-free access" />
      <Toggle k="parking" label="Parking" />
      <Toggle k="verified" label="Verified only" />
      <Toggle k="khatmBy27" label="Khatm by night 27" />
      {signedIn && <Toggle k="newToMe" label="New to me tonight" />}
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Starts by</span>
        <select value={f.startsBy} onChange={(e) => set({ ...f, startsBy: e.target.value })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value="">Any time</option>
          {['21:00', '21:15', '21:30', '21:45'].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Length</span>
        <select value={f.maxMinutes} onChange={(e) => set({ ...f, maxMinutes: Number(e.target.value) })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value={0}>Any length</option>
          {[60, 75, 90, 120].map((m) => (
            <option key={m} value={m}>Up to {m} min</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Congregation</span>
        <select value={f.size} onChange={(e) => set({ ...f, size: e.target.value as Filters['size'] })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value="any">Any size</option>
          <option value="smaller">Smaller (under {SIZE_SPLIT})</option>
          <option value="larger">Larger ({SIZE_SPLIT}+)</option>
        </select>
      </label>
      <p className="col-span-2 text-xs text-stone-500">Congregation uses the masjid’s own typical attendance, or its capacity where that’s all it gives. It is not a live count, and size says nothing about which masjid is better.</p>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">Within</span>
        <select value={f.maxMiles} onChange={(e) => set({ ...f, maxMiles: Number(e.target.value) })} className="h-8 rounded-lg border border-stone-200 bg-surface px-1 text-sm">
          <option value={0}>Any distance</option>
          {[1, 2, 3, 5, 10].map((m) => (
            <option key={m} value={m}>{m} mi</option>
          ))}
        </select>
      </label>
      {portion && <p className="col-span-2 text-xs text-stone-500">Showing only masajid that recite the portion you searched for.</p>}
      <button type="button" onClick={() => set(DEFAULT_FILTERS)} className="col-span-2 mt-1 h-8 justify-self-start text-sm font-medium text-brand">
        Reset filters
      </button>
    </div>
  )
}

function Empty({ portion, filters, reset }: { portion: boolean; filters: boolean; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center">
      <p className="font-semibold">No masajid match</p>
      <p className="mt-1 text-sm text-stone-500">
        {portion ? 'No nearby masjid is scheduled to recite that portion from tonight onwards.' : 'Try a wider area or fewer filters.'}
      </p>
      {filters && (
        <button onClick={reset} className="mt-3 h-10 rounded-xl border border-stone-200 px-4 text-sm font-semibold">
          Reset filters
        </button>
      )}
    </div>
  )
}

function MapPeek({ card, onClose }: { card: DiscoverCard; onClose: () => void }) {
  if (!card) return null
  return (
    <div className="absolute inset-x-3 bottom-[4.5rem] z-[500] rounded-2xl bg-surface p-4 shadow-2xl lg:hidden">
      <div className="flex items-start justify-between gap-2">
        <Link to="/m/$slug" params={{ slug: card.slug }} className="font-semibold">
          {card.name}
        </Link>
        <button onClick={onClose} aria-label="Close" className="-mt-1 -mr-1 flex h-9 w-9 items-center justify-center rounded-lg">
          <XIcon size={18} />
        </button>
      </div>
      {card.tonight && <p className="mt-1 text-sm text-stone-600">Tonight: {formatRange(card.tonight.start, card.tonight.end)}</p>}
    </div>
  )
}
