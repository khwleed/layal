import { Link, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import { discover, getHome, type DiscoverCard } from '../fns/discover.functions'
import { TonightPanel } from '../components/home/TonightPanel'
import { startDemo } from '../fns/auth.functions'
import { MasjidCard } from '../components/discover/MasjidCard'
import { interpret, parsePortion } from '../lib/search'
import { useCompareList } from '../lib/compare'
import { formatRange, TOTAL_AYAHS } from '../lib/quran'
import {
  ArrowRightIcon,
  CalendarIcon,
  ColumnsIcon,
  ExpandIcon,
  ListIcon,
  LocateIcon,
  MapIcon,
  SearchIcon,
  SlidersIcon,
  SparkIcon,
  XIcon,
} from '../components/icons'
import { cx } from '../components/ui'

const MasjidMap = lazy(() => import('../components/discover/MasjidMap').then((m) => ({ default: m.MasjidMap })))

const search = z.object({
  q: z.string().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  place: z.string().max(80).optional(),
  from: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
  to: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
  night: z.number().int().min(1).max(30).optional(),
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
  head: () => ({ meta: [{ title: 'Discover · Layal' }] }),
  component: Discover,
})

type LayoutMode = 'balanced' | 'list' | 'map'
type SortKey = 'distance' | 'time' | 'new' | 'short' | 'khatm' | 'size-desc' | 'size-asc'

type Filters = {
  rakaat: 'any' | '8' | '10' | '20'
  sisters: boolean
  wheelchair: boolean
  parking: boolean
  startsBy: string
  maxMiles: number
  verified: boolean
  khatmBy27: boolean
  newToMe: boolean
  portionTonight: boolean
  size: 'any' | 'smaller' | 'larger'
  maxMinutes: number
}

const DEFAULT_FILTERS: Filters = {
  rakaat: 'any',
  sisters: false,
  wheelchair: false,
  parking: false,
  startsBy: '',
  maxMiles: 0,
  verified: false,
  khatmBy27: false,
  newToMe: false,
  portionTonight: false,
  size: 'any',
  maxMinutes: 0,
}

const SIZE_SPLIT = 250
const congregation = (c: DiscoverCard) => c.typicalAttendance ?? c.capacity

function applyFilters(cards: DiscoverCard[], f: Filters, portion: boolean, nightFilter?: number) {
  return cards.filter((c) => {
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
    if (nightFilter && c.khatmNight && nightFilter > c.khatmNight) return false
    if (f.newToMe && !(c.unheardTonight && c.unheardTonight > 0)) return false
    if (portion && !c.portionMatch) return false
    if (portion && f.portionTonight && !c.portionMatch?.tonight) return false
    return true
  })
}

const activeFilterCount = (f: Filters) => Object.entries(f).filter(([k, v]) => v !== (DEFAULT_FILTERS as Record<string, unknown>)[k]).length

const LAYOUT_KEY = 'layal-discover-layout'
const SPLIT_KEY = 'layal-discover-split'

function Discover() {
  const data = Route.useLoaderData()
  const s = Route.useSearch()
  const navigate = useNavigate({ from: '/discover' })
  const router = useRouter()

  const [text, setText] = useState(s.q ?? '')
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [layout, setLayout] = useState<LayoutMode>('balanced')
  const [listPct, setListPct] = useState(62)
  const [mobileMapOpen, setMobileMapOpen] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [sort, setSort] = useState<SortKey>('distance')
  const compare = useCompareList()
  const [mounted, setMounted] = useState(false)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  // Restore saved layout & split preferences
  useEffect(() => {
    setMounted(true)
    try {
      const savedLayout = localStorage.getItem(LAYOUT_KEY) as LayoutMode | null
      if (savedLayout === 'balanced' || savedLayout === 'list' || savedLayout === 'map') setLayout(savedLayout)
      const savedSplit = Number(localStorage.getItem(SPLIT_KEY))
      if (Number.isFinite(savedSplit) && savedSplit >= 46 && savedSplit <= 74) setListPct(savedSplit)
    } catch {}
  }, [])

  const changeLayout = (next: LayoutMode) => {
    setLayout(next)
    try {
      localStorage.setItem(LAYOUT_KEY, next)
    } catch {}
  }

  const updateSplit = (nextPct: number) => {
    const clamped = Math.max(46, Math.min(74, Math.round(nextPct)))
    setListPct(clamped)
    try {
      localStorage.setItem(SPLIT_KEY, String(clamped))
    } catch {}
  }

  // Draggable split divider pointer handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !splitContainerRef.current) return
      const rect = splitContainerRef.current.getBoundingClientRect()
      const pct = ((e.clientX - rect.left) / rect.width) * 100
      updateSplit(pct)
    }
    const onUp = () => {
      if (!draggingRef.current) return
      draggingRef.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [])

  const portion = s.from && s.to ? { start: s.from, end: s.to, label: formatRange(s.from, s.to) } : s.q ? parsePortion(s.q) : null
  const intent = s.q ? interpret(s.q) : null
  const origin =
    s.lat !== undefined && s.lng !== undefined
      ? { lat: s.lat, lng: s.lng, label: s.place ?? 'Your location' }
      : data.origin
        ? { lat: data.origin.lat, lng: data.origin.lng, label: data.origin.label ?? 'Your area' }
        : null

  const hasCongregationData = useMemo(() => data.cards.some((c) => congregation(c) != null), [data.cards])

  const results = useMemo(() => {
    const r = applyFilters(data.cards, filters, !!portion, s.night)
    if (sort === 'time') r.sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'))
    if (sort === 'new') r.sort((a, b) => (b.unheardTonight ?? -1) - (a.unheardTonight ?? -1))
    if (sort === 'short') r.sort((a, b) => (a.durationMin ?? 999) - (b.durationMin ?? 999))
    if (sort === 'khatm') r.sort((a, b) => (a.khatmNight ?? 99) - (b.khatmNight ?? 99))
    if (sort === 'size-desc') r.sort((a, b) => (congregation(b) ?? -1) - (congregation(a) ?? -1))
    if (sort === 'size-asc') r.sort((a, b) => (congregation(a) ?? 999999) - (congregation(b) ?? 999999))
    return r
  }, [data.cards, filters, sort, !!portion, s.night])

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
        navigate({ search: { lat: j.result.latitude, lng: j.result.longitude, place: pc, night: s.night } })
      } catch {
        setNotice(`Could not look up “${q}”. Check the postcode or try a town name.`)
      }
      return
    }
    if (i.kind === 'place') return navigate({ search: { lat: i.lat, lng: i.lng, place: i.name, night: s.night } })
    if (i.kind === 'empty') return navigate({ search: { lat: s.lat, lng: s.lng, place: s.place, night: s.night } })
    navigate({ search: { q, lat: s.lat, lng: s.lng, place: s.place, night: s.night } })
  }

  const locate = () => {
    setNotice(null)
    if (!('geolocation' in navigator)) return setNotice('Location isn’t available in this browser. Search by postcode or area instead.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false)
        navigate({
          search: {
            ...s,
            lat: Math.round(p.coords.latitude * 1000) / 1000,
            lng: Math.round(p.coords.longitude * 1000) / 1000,
            place: 'Your location',
          },
        })
      },
      () => {
        setLocating(false)
        setNotice('Location permission was declined. You can still search by postcode, area or masjid name.')
      },
      { timeout: 10000, maximumAge: 300000 },
    )
  }

  // Ask once per visit when nothing else sets the origin
  useEffect(() => {
    if (s.lat !== undefined || data.origin?.label !== 'central London') return
    try {
      if (sessionStorage.getItem('tt-asked-location')) return
      sessionStorage.setItem('tt-asked-location', '1')
    } catch {}
    locate()
  }, [])

  const selectFromMap = (slug: string) => {
    setActive(slug)
    if (window.matchMedia('(min-width: 1024px)').matches) {
      document.getElementById(`card-${slug}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }

  const hasParticipating = data.cards.some((c) => c.listing === 'participating')
  const filterCount = activeFilterCount(filters)

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 md:px-6 lg:px-8">
      {/* Shared Discover Header */}
      <header className="rounded-3xl border border-stone-200 bg-surface p-4 shadow-sm md:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl tracking-tight text-stone-900 md:text-3xl">Discover Taraweeh</h1>
            <p className="mt-0.5 text-sm text-stone-500">
              {origin ? `Near ${origin.label}` : 'Search by postcode, area, masjid or Quran portion'}
              {' · '}
              <span className="font-medium text-stone-700" aria-live="polite">
                {results.length} {results.length === 1 ? 'masjid' : 'masajid'}
              </span>
            </p>
          </div>

          {/* Desktop 3-mode layout control */}
          <div
            role="group"
            aria-label="Map layout mode"
            className="hidden items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1 lg:inline-flex"
          >
            {(
              [
                ['balanced', 'Balanced', ColumnsIcon],
                ['list', 'List only', ListIcon],
                ['map', 'Expanded map', MapIcon],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => changeLayout(mode)}
                aria-pressed={layout === mode}
                className={cx(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition',
                  layout === mode
                    ? 'bg-surface text-stone-900 shadow-sm ring-1 ring-stone-200'
                    : 'text-stone-500 hover:text-stone-900',
                )}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Location + Night selector + Filters + Sort */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <form
            className="flex flex-1 gap-2"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              submit(text)
            }}
          >
            <label className="relative flex-1">
              <span className="sr-only">Postcode, area, masjid or surah</span>
              <SearchIcon size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-stone-400" />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Postcode, London area, masjid or surah (e.g. Al-Kahf, Juz 16)"
                className="h-11 w-full rounded-xl border border-stone-300 bg-page pr-9 pl-10 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
              {text && (
                <button
                  type="button"
                  onClick={() => {
                    setText('')
                    submit('')
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:text-stone-700"
                >
                  <XIcon size={15} />
                </button>
              )}
            </label>
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-stone-300 bg-page px-3 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              aria-label="Use my location"
              title="Use my location"
            >
              <LocateIcon size={17} className={locating ? 'animate-pulse text-brand' : undefined} />
              <span className="hidden sm:inline">Near me</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            {/* Ramadan night selector */}
            <label className="relative inline-flex shrink-0 items-center">
              <CalendarIcon size={15} className="pointer-events-none absolute left-3 text-stone-400" />
              <select
                value={s.night ?? ''}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : undefined
                  navigate({ search: { ...s, night: val } })
                }}
                aria-label="Ramadan night"
                className="h-11 min-w-[116px] shrink-0 rounded-xl border border-stone-200 bg-page pr-3 pl-8 text-sm font-medium text-stone-700 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">Tonight</option>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    Night {n}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className={cx(
                'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-sm font-medium transition',
                filterCount
                  ? 'border-emerald-500 bg-emerald-50 text-brand-strong'
                  : 'border-stone-200 bg-page text-stone-700 hover:bg-stone-100',
              )}
            >
              <SlidersIcon size={15} />
              Filters{filterCount ? ` (${filterCount})` : ''}
            </button>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-11 shrink-0 rounded-xl border border-stone-200 bg-page px-3 text-sm font-medium text-stone-700 focus:border-emerald-600 focus:outline-none"
              aria-label="Sort masajid"
            >
              <option value="distance">Nearest</option>
              <option value="time">Earliest start</option>
              <option value="short">Shortest Taraweeh</option>
              <option value="khatm">Earliest khatm</option>
              {hasCongregationData && <option value="size-desc">Largest congregation</option>}
              {hasCongregationData && <option value="size-asc">Smallest congregation</option>}
              {data.signedIn && <option value="new">Most new to me</option>}
            </select>
          </div>
        </div>

        {/* Quick discovery chips + Khatm-night shortcut */}
        <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto text-xs">
          <button
            type="button"
            onClick={() => setFilters({ ...filters, khatmBy27: !filters.khatmBy27 })}
            aria-pressed={filters.khatmBy27}
            className={cx(
              'inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 font-medium transition',
              filters.khatmBy27
                ? 'border-gold bg-gold-soft text-gold-ink'
                : 'border-stone-200 bg-page text-stone-600 hover:border-stone-300 hover:text-stone-900',
            )}
          >
            <SparkIcon size={12} /> Khatm by Night 27
          </button>
          {['Al-Kahf', 'Maryam', 'Ya-Sin', 'Juz 16', 'Juz 30'].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setText(ex)
                submit(ex)
              }}
              className="shrink-0 rounded-full border border-stone-200 bg-page px-3 py-1 text-stone-600 transition hover:border-stone-300 hover:text-stone-900"
            >
              {ex}
            </button>
          ))}
        </div>

        {notice && (
          <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {notice}
          </p>
        )}

        {showFilters && <FilterPanel f={filters} set={setFilters} signedIn={data.signedIn} portion={!!portion} />}
      </header>

      {/* Mobile compact integrated map preview above results */}
      <div className="mt-4 lg:hidden">
        {!mobileMapOpen ? (
          <div className="relative h-48 overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-sm">
            {mounted && (
              <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-stone-500">Loading map…</div>}>
                <MasjidMap className="h-full w-full" cards={results} origin={origin} active={active} onSelect={selectFromMap} compact />
              </Suspense>
            )}
            <button
              type="button"
              onClick={() => setMobileMapOpen(true)}
              className="absolute right-3 bottom-3 z-[450] inline-flex h-9 items-center gap-1.5 rounded-xl bg-hero px-3.5 text-xs font-semibold text-hero-ink shadow-lg ring-1 ring-gold/40"
            >
              <ExpandIcon size={14} /> Expand map
            </button>
          </div>
        ) : (
          <div className="relative h-[68dvh] min-h-[380px] overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-lg">
            {mounted && (
              <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-stone-500">Loading map…</div>}>
                <MasjidMap
                  className="h-full w-full"
                  cards={results}
                  origin={origin}
                  active={active}
                  onSelect={(slug) => setActive(slug)}
                  onClearSelection={() => setActive(null)}
                />
              </Suspense>
            )}
            <button
              type="button"
              onClick={() => setMobileMapOpen(false)}
              className="absolute top-3 left-14 z-[450] inline-flex h-8 items-center gap-1.5 rounded-xl border border-stone-200 bg-surface/95 px-3 text-xs font-semibold text-stone-800 shadow-md backdrop-blur"
            >
              <ListIcon size={14} /> Back to list
            </button>
          </div>
        )}
      </div>

      {/* Main content area: Desktop 3-mode layout + Mobile list */}
      <div
        ref={splitContainerRef}
        className={cx(
          'mt-5',
          layout === 'balanced' && 'lg:flex lg:items-start lg:gap-0',
          layout === 'map' && 'lg:grid lg:grid-cols-[minmax(320px,35%)_minmax(0,1fr)] lg:items-start lg:gap-5',
        )}
      >
        {/* Results column */}
        <section
          aria-label="Masjid results"
          style={layout === 'balanced' ? { flexBasis: `${listPct}%` } : undefined}
          className={cx('min-w-0 space-y-4', layout === 'balanced' && 'lg:shrink-0 lg:pr-3', mobileMapOpen && 'hidden lg:block')}
        >
          {portion && (
            <div className="flex items-start justify-between gap-3 rounded-2xl bg-hero px-4 py-3 text-hero-ink">
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-hero-soft uppercase">Quran portion search</div>
                <div className="mt-0.5 font-semibold">{portion.label}</div>
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-hero-soft">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-gold"
                    checked={filters.portionTonight}
                    onChange={(e) => setFilters({ ...filters, portionTonight: e.target.checked })}
                  />
                  Only masajid reciting it tonight
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setText('')
                  navigate({ search: { lat: s.lat, lng: s.lng, place: s.place, night: s.night } })
                }}
                aria-label="Clear portion search"
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10"
              >
                <XIcon size={16} />
              </button>
            </div>
          )}

          {data.home && !portion && <TonightPanel home={data.home} />}

          {/* Concise Ramadan preview invite when browsing unclaimed London listings */}
          {!data.signedIn && !hasParticipating && !portion && <ExperienceInvite />}

          {results.length === 0 ? (
            <Empty portion={!!portion} filters={filterCount > 0} reset={() => setFilters(DEFAULT_FILTERS)} />
          ) : (
            <div
              className={cx(
                'grid gap-3',
                layout === 'list' ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' : layout === 'balanced' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1',
              )}
            >
              {results.map((c) => (
                <MasjidCard
                  key={c.slug}
                  c={c}
                  active={active === c.slug}
                  onSelect={() => setActive(c.slug)}
                  comparing={compare.list.includes(c.slug)}
                  onCompare={() => compare.toggle(c.slug)}
                  portionLabel={portion?.label}
                />
              ))}
            </div>
          )}

          {nameMatches.length > 0 && (
            <div className="pt-2">
              <h2 className="mb-2 text-sm font-semibold text-stone-600">Masajid named “{s.q}”</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {nameMatches.map((c) => (
                  <Link
                    key={c.slug}
                    to="/m/$slug"
                    params={{ slug: c.slug }}
                    className="block rounded-xl border border-stone-200 bg-surface px-4 py-3 text-sm font-semibold hover:border-stone-300"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Accessible draggable divider in Balanced mode */}
        {layout === 'balanced' && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize results and map"
            aria-valuemin={46}
            aria-valuemax={74}
            aria-valuenow={listPct}
            tabIndex={0}
            onPointerDown={() => {
              draggingRef.current = true
              document.body.style.cursor = 'col-resize'
              document.body.style.userSelect = 'none'
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') updateSplit(listPct - 4)
              if (e.key === 'ArrowRight') updateSplit(listPct + 4)
            }}
            title="Drag to resize map width"
            className="group hidden w-4 shrink-0 cursor-col-resize items-center justify-center focus:outline-none lg:sticky lg:top-4 lg:flex lg:h-[calc(100dvh-2rem)]"
          >
            <span className="h-14 w-1 rounded-full bg-stone-300 transition group-hover:h-20 group-hover:bg-gold group-focus-visible:bg-gold" />
          </div>
        )}

        {/* Bounded sticky Map panel (desktop) */}
        {layout !== 'list' && (
          <aside
            aria-label="Masjid map"
            className={cx(
              'hidden min-w-0 lg:sticky lg:top-4 lg:block lg:self-start',
              layout === 'balanced' && 'flex-1 pl-1',
            )}
          >
            <div
              className={cx(
                'overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-lg',
                layout === 'map'
                  ? 'h-[calc(100dvh-2rem)] min-h-[520px]'
                  : 'h-[calc(100dvh-2rem)] min-h-[480px]',
              )}
            >
              {mounted && (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center bg-stone-100 text-sm text-stone-500">
                      Loading map…
                    </div>
                  }
                >
                  <MasjidMap
                    className="h-full w-full"
                    cards={results}
                    origin={origin}
                    active={active}
                    onSelect={selectFromMap}
                    onClearSelection={() => setActive(null)}
                  />
                </Suspense>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Compare floating pill */}
      {compare.list.length > 0 && (
        <div className="fixed right-4 bottom-24 z-30 md:right-6 md:bottom-6">
          <Link
            to="/compare"
            search={{ s: compare.list.join(',') }}
            className="flex h-12 items-center gap-2 rounded-full bg-gold px-5 text-sm font-bold text-on-gold shadow-xl transition hover:brightness-105"
          >
            <ColumnsIcon size={17} /> Compare {compare.list.length}
          </Link>
        </div>
      )}
    </div>
  )

  function ExperienceInvite() {
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState<string | null>(null)
    return (
      <div className="hero-pattern overflow-hidden rounded-2xl border border-gold/25 bg-hero p-5 text-hero-ink">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="max-w-xl">
            <p className="font-display text-lg leading-snug">Ramadan 2027 schedules aren’t published yet.</p>
            <p className="mt-1 text-xs leading-relaxed text-hero-soft">
              These 62 London masajid are real listings from OpenStreetMap. Launch the interactive Ramadan preview to explore nightly portions, the Quran reader, and your radial Quran atlas right now.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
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
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gold px-4 text-sm font-bold text-on-gold transition hover:brightness-105 disabled:opacity-60"
            >
              {busy ? 'Opening…' : 'Explore Ramadan'} <ArrowRightIcon size={15} />
            </button>
            <Link
              to="/setup"
              className="inline-flex h-10 items-center rounded-xl border border-white/20 px-3.5 text-xs font-semibold text-hero-ink transition hover:bg-white/10"
            >
              Publish a schedule
            </Link>
          </div>
        </div>
        {err && <p className="mt-2 text-xs text-amber-200">{err}</p>}
      </div>
    )
  }
}

function FilterPanel({ f, set, signedIn, portion }: { f: Filters; set: (f: Filters) => void; signedIn: boolean; portion: boolean }) {
  const Toggle = ({ k, label }: { k: keyof Filters; label: string }) => (
    <label className="flex min-h-9 items-center gap-2 text-sm text-stone-700">
      <input
        type="checkbox"
        className="h-4 w-4 accent-emerald-600"
        checked={!!f[k]}
        onChange={(e) => set({ ...f, [k]: e.target.checked })}
      />
      {label}
    </label>
  )
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 rounded-2xl border border-stone-200 bg-page p-4 sm:grid-cols-3 lg:grid-cols-4">
      <fieldset className="col-span-2 flex flex-wrap items-center gap-1.5 text-sm sm:col-span-3 lg:col-span-4">
        <legend className="sr-only">Rakaat</legend>
        <span className="mr-1 text-xs font-semibold tracking-wider text-stone-500 uppercase">Rakaat</span>
        {(['any', '8', '10', '20'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => set({ ...f, rakaat: r })}
            aria-pressed={f.rakaat === r}
            className={cx(
              'h-8 rounded-lg px-3 text-xs font-semibold transition',
              f.rakaat === r ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200',
            )}
          >
            {r === 'any' ? 'Any' : `${r} rakaat`}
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
        <span className="text-xs text-stone-500">Starts by</span>
        <select
          value={f.startsBy}
          onChange={(e) => set({ ...f, startsBy: e.target.value })}
          className="h-8 rounded-lg border border-stone-200 bg-surface px-2 text-xs"
        >
          <option value="">Any time</option>
          {['21:00', '21:15', '21:30', '21:45'].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs text-stone-500">Length</span>
        <select
          value={f.maxMinutes}
          onChange={(e) => set({ ...f, maxMinutes: Number(e.target.value) })}
          className="h-8 rounded-lg border border-stone-200 bg-surface px-2 text-xs"
        >
          <option value={0}>Any</option>
          {[60, 75, 90, 120].map((m) => (
            <option key={m} value={m}>
              Up to {m} min
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs text-stone-500">Congregation</span>
        <select
          value={f.size}
          onChange={(e) => set({ ...f, size: e.target.value as Filters['size'] })}
          className="h-8 rounded-lg border border-stone-200 bg-surface px-2 text-xs"
        >
          <option value="any">Any</option>
          <option value="smaller">Under {SIZE_SPLIT}</option>
          <option value="larger">{SIZE_SPLIT}+</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs text-stone-500">Within</span>
        <select
          value={f.maxMiles}
          onChange={(e) => set({ ...f, maxMiles: Number(e.target.value) })}
          className="h-8 rounded-lg border border-stone-200 bg-surface px-2 text-xs"
        >
          <option value={0}>Any distance</option>
          {[1, 2, 3, 5, 10].map((m) => (
            <option key={m} value={m}>
              {m} mi
            </option>
          ))}
        </select>
      </label>
      {portion && (
        <p className="col-span-2 text-xs text-stone-500 sm:col-span-3 lg:col-span-4">
          Showing masajid reciting your searched Quran portion.
        </p>
      )}
      <div className="col-span-2 flex justify-end sm:col-span-3 lg:col-span-4">
        <button type="button" onClick={() => set(DEFAULT_FILTERS)} className="h-8 text-xs font-semibold text-brand hover:underline">
          Reset all filters
        </button>
      </div>
    </div>
  )
}

function Empty({ portion, filters, reset }: { portion: boolean; filters: boolean; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-surface/60 p-8 text-center">
      <p className="font-display text-lg text-stone-900">No masajid match</p>
      <p className="mt-1 text-sm text-stone-500">
        {portion ? 'No nearby masjid is scheduled to recite that portion from tonight onwards.' : 'Try expanding your radius or clearing a filter.'}
      </p>
      {filters && (
        <button
          type="button"
          onClick={reset}
          className="mt-4 h-10 rounded-xl border border-stone-200 bg-surface px-4 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          Reset filters
        </button>
      )}
    </div>
  )
}
