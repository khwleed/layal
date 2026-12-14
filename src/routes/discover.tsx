import { Link, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import { startDemo } from '../fns/auth.functions'
import { discover, type DiscoverCard } from '../fns/discover.functions'
import { MasjidCard } from '../components/discover/MasjidCard'
import type { MapLayoutMode } from '../components/discover/MasjidMap'
import {
  ArrowRightIcon,
  ColumnsIcon,
  ListIcon,
  LocateIcon,
  MapIcon,
  SearchIcon,
  SlidersIcon,
  XIcon,
} from '../components/icons'
import { cx } from '../components/ui'
import { useCompareList } from '../lib/compare'
import { formatRange, TOTAL_AYAHS } from '../lib/quran'
import { interpret, parsePortion } from '../lib/search'

const MasjidMap = lazy(() => import('../components/discover/MasjidMap').then((m) => ({ default: m.MasjidMap })))

const searchSchema = z.object({
  q: z.string().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  place: z.string().max(80).optional(),
  from: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
  to: z.number().int().min(1).max(TOTAL_AYAHS).optional(),
  night: z.number().int().min(1).max(30).optional(),
})

export const Route = createFileRoute('/discover')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const portion = deps.from && deps.to ? { start: deps.from, end: deps.to } : deps.q ? parsePortion(deps.q) : null
    const intent = deps.q ? interpret(deps.q) : { kind: 'empty' as const }
    return discover({
      data: {
        lat: deps.lat,
        lng: deps.lng,
        q: intent.kind === 'text' ? intent.q : undefined,
        portion: portion ? { start: portion.start, end: portion.end } : undefined,
      },
    })
  },
  head: () => ({ meta: [{ title: 'Discover — Layal' }] }),
  component: Discover,
})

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

const activeFilterCount = (f: Filters, sort: SortKey, night?: number) => {
  let count = Object.entries(f).filter(([k, v]) => v !== (DEFAULT_FILTERS as Record<string, unknown>)[k]).length
  if (sort !== 'distance') count++
  if (night) count++
  return count
}

const LAYOUT_KEY = 'layal-discover-layout-v2'
const SPLIT_KEY = 'layal-discover-split'
const SEARCH_SUGGESTIONS = ['Al-Kahf', 'Maryam', 'Ya-Sin', 'Juz 16', 'Juz 30', 'Euston']

function Discover() {
  const data = Route.useLoaderData()
  const { follows } = Route.useRouteContext()
  const followedSet = useMemo(() => new Set(follows), [follows])
  const s = Route.useSearch()
  const navigate = useNavigate({ from: '/discover' })

  const [text, setText] = useState(s.q ?? '')
  const [searchFocused, setSearchFocused] = useState(false)
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [layout, setLayout] = useState<MapLayoutMode>('balanced')
  const [listPct, setListPct] = useState(56)
  const [mobileMapOpen, setMobileMapOpen] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [sort, setSort] = useState<SortKey>('distance')
  const compare = useCompareList()
  const [mounted, setMounted] = useState(false)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  useEffect(() => {
    setMounted(true)
    try {
      const savedLayout = localStorage.getItem(LAYOUT_KEY) as MapLayoutMode | null
      if (savedLayout === 'balanced' || savedLayout === 'map') setLayout(savedLayout)
      const savedSplit = Number(localStorage.getItem(SPLIT_KEY))
      if (Number.isFinite(savedSplit) && savedSplit >= 44 && savedSplit <= 68) setListPct(savedSplit)
    } catch {}
  }, [])

  const changeLayout = (next: MapLayoutMode) => {
    setLayout(next)
    try {
      localStorage.setItem(LAYOUT_KEY, next)
    } catch {}
  }

  const updateSplit = (nextPct: number) => {
    const clamped = Math.max(44, Math.min(68, Math.round(nextPct)))
    setListPct(clamped)
    try {
      localStorage.setItem(SPLIT_KEY, String(clamped))
    } catch {}
  }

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

  const nameMatches =
    intent?.kind === 'portion' && s.q ? data.cards.filter((c) => c.name.toLowerCase().includes(s.q!.trim().toLowerCase())) : []

  const submit = async (q: string) => {
    setNotice(null)
    setSearchFocused(false)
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
    const el = document.getElementById(`card-${slug}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const hasParticipating = data.cards.some((c) => c.listing === 'participating')
  const filterCount = activeFilterCount(filters, sort, s.night)

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 md:px-6 lg:px-8">
      {/* Open, minimal Discover header — no enclosing container */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-2xl tracking-tight text-stone-900 md:text-3xl">Discover</h1>
          <p className="text-xs text-stone-500" aria-live="polite">
            {origin ? `Near ${origin.label} · ` : ''}
            {results.length} {results.length === 1 ? 'masjid' : 'masajid'}
            {s.night ? ` · Night ${s.night}` : ''}
          </p>
        </div>

        {/* Main search bar: ONLY Search input, Near me, and Filters */}
        <div className="flex items-center gap-2">
          <form
            className="relative flex flex-1 items-center gap-2"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              submit(text)
            }}
          >
            <label className="relative flex-1">
              <span className="sr-only">Search postcode, area, masjid or surah</span>
              <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-stone-400" />
              <input
                value={text}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => setText(e.target.value)}
                placeholder="Postcode, area, masjid or surah (e.g. Al-Kahf, Juz 16)"
                className="h-11 w-full rounded-xl border border-stone-200 bg-surface pr-9 pl-10 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-emerald-500 focus:outline-none"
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

            {searchFocused && !text && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 bg-surface p-2.5 shadow-xl">
                <span className="px-1.5 text-[11px] text-stone-400">Try</span>
                {SEARCH_SUGGESTIONS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      setText(ex)
                      submit(ex)
                    }}
                    className="rounded-lg bg-stone-100 px-2.5 py-1 text-xs text-stone-700 transition hover:bg-stone-200 hover:text-stone-900"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-surface px-3.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              aria-label="Use my location"
              title="Use my location"
            >
              <LocateIcon size={16} className={locating ? 'animate-pulse text-brand' : 'text-stone-500'} />
              <span className="hidden sm:inline">Near me</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            className={cx(
              'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition',
              filterCount
                ? 'border-emerald-500/70 bg-emerald-50 text-brand-strong'
                : 'border-stone-200 bg-surface text-stone-700 hover:bg-stone-100',
            )}
          >
            <SlidersIcon size={15} />
            <span>Filters{filterCount ? ` (${filterCount})` : ''}</span>
          </button>
        </div>

        {notice && <p className="text-xs text-amber-700">{notice}</p>}

        {showFilters && (
          <FilterDrawer
            f={filters}
            onChange={setFilters}
            sort={sort}
            onSort={setSort}
            night={s.night}
            onNight={(night) => navigate({ search: { ...s, night } })}
            signedIn={data.signedIn}
            hasCongregationData={hasCongregationData}
            resetAll={() => {
              setFilters(DEFAULT_FILTERS)
              setSort('distance')
              if (s.night) navigate({ search: { ...s, night: undefined } })
            }}
          />
        )}
      </header>

      {/* Mobile compact map preview / expandable map */}
      <div className="mt-4 lg:hidden">
        {!mobileMapOpen ? (
          <button
            type="button"
            onClick={() => setMobileMapOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-surface px-4 py-3 text-left transition hover:bg-stone-100"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-stone-800">
              <MapIcon size={16} className="text-brand" />
              View {results.length} masajid on map
            </span>
            <span className="text-xs font-medium text-brand">Expand →</span>
          </button>
        ) : (
          <div className="relative h-[58dvh] min-h-[340px] overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-lg">
            {mounted && (
              <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-stone-500">Loading map…</div>}>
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
              className="absolute top-3 left-3 z-[450] inline-flex h-8 items-center gap-1.5 rounded-full border border-stone-200/80 bg-surface/95 px-3 text-xs font-medium text-stone-800 shadow-md backdrop-blur-md"
            >
              <ListIcon size={13} /> List
            </button>
          </div>
        )}
      </div>

      {/* Main split workspace: Results (left) + Draggable divider + Sticky Map (right) */}
      <div
        ref={splitContainerRef}
        className={cx(
          'mt-6 transition-[gap] duration-200',
          layout === 'balanced'
            ? 'lg:flex lg:items-start lg:gap-0'
            : 'lg:grid lg:grid-cols-[minmax(300px,34%)_minmax(0,1fr)] lg:items-start lg:gap-5',
        )}
      >
        {/* Results column */}
        <section
          aria-label="Masjid results"
          style={layout === 'balanced' ? { flexBasis: `${listPct}%` } : undefined}
          className={cx(
            'min-w-0 space-y-3',
            layout === 'balanced' && 'lg:shrink-0 lg:pr-2',
            mobileMapOpen && 'hidden lg:block',
          )}
        >
          {portion && (
            <div className="flex items-start justify-between gap-3 rounded-2xl bg-surface-raised px-4 py-3">
              <div>
                <div className="text-xs text-stone-400">Quran portion</div>
                <div className="mt-0.5 text-sm font-medium text-stone-900">{portion.label}</div>
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-stone-500">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-emerald-500"
                    checked={filters.portionTonight}
                    onChange={(e) => setFilters({ ...filters, portionTonight: e.target.checked })}
                  />
                  Reciting tonight only
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setText('')
                  navigate({ search: { lat: s.lat, lng: s.lng, place: s.place, night: s.night } })
                }}
                aria-label="Clear portion search"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <XIcon size={15} />
              </button>
            </div>
          )}

          {!data.signedIn && !hasParticipating && !portion && <ExperienceInvite />}

          {results.length === 0 ? (
            <Empty
              portion={!!portion}
              filters={filterCount > 0}
              reset={() => {
                setFilters(DEFAULT_FILTERS)
                setSort('distance')
                if (s.night) navigate({ search: { ...s, night: undefined } })
              }}
            />
          ) : (
            <div className="space-y-2">
              {results.map((c) => (
                <MasjidCard
                  key={c.slug}
                  c={c}
                  active={active === c.slug}
                  onSelect={() => setActive(c.slug)}
                  comparing={compare.list.includes(c.slug)}
                  onCompare={() => compare.toggle(c.slug)}
                  portionLabel={portion?.label}
                  followed={followedSet.has(c.slug)}
                />
              ))}
            </div>
          )}

          {nameMatches.length > 0 && (
            <div className="pt-3">
              <h2 className="mb-2 text-xs font-medium text-stone-500">Masajid matching “{s.q}”</h2>
              <div className="space-y-1.5">
                {nameMatches.map((c) => (
                  <Link
                    key={c.slug}
                    to="/m/$slug"
                    params={{ slug: c.slug }}
                    className="block rounded-xl bg-surface px-4 py-3 text-sm font-medium text-stone-800 transition hover:bg-surface-raised hover:text-brand"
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
            aria-valuemin={44}
            aria-valuemax={68}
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
            <span className="h-12 w-1 rounded-full bg-stone-300/70 transition group-hover:h-20 group-hover:bg-gold group-focus-visible:bg-gold" />
          </div>
        )}

        {/* Sticky Map panel with Dynamic-Island mode control */}
        <aside
          aria-label="Masjid map"
          className={cx(
            'hidden min-w-0 lg:sticky lg:top-4 lg:block lg:self-start',
            layout === 'balanced' && 'flex-1 pl-1',
          )}
        >
          <div className="h-[calc(100dvh-2rem)] min-h-[480px] overflow-hidden rounded-2xl border border-stone-200/80 bg-surface shadow-lg transition-all duration-200">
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
                  layoutMode={layout}
                  onLayoutChange={changeLayout}
                />
              </Suspense>
            )}
          </div>
        </aside>
      </div>

      {/* Floating Compare bar */}
      {compare.list.length > 0 && (
        <div className="fixed right-4 bottom-24 left-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-surface/95 px-4 py-3 text-stone-900 shadow-2xl backdrop-blur-md md:bottom-6">
          <span className="flex items-center gap-2 text-sm font-medium">
            <ColumnsIcon size={16} className="text-gold" />
            {compare.list.length} selected to compare
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={compare.clear}
              className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:text-stone-900"
            >
              Clear
            </button>
            <Link
              to="/compare"
              search={{ s: compare.list.join(',') }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-stone-900 px-3 text-xs font-medium text-page transition hover:opacity-90"
            >
              Compare <ArrowRightIcon size={12} />
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

function ExperienceInvite() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const enter = async () => {
    setBusy(true)
    try {
      await startDemo()
      await router.invalidate()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3.5">
      <p className="text-xs leading-relaxed text-stone-500">
        Ramadan 2027 schedules aren’t published yet. Open the interactive Ramadan workspace to explore nightly schedules and the Quran atlas.
      </p>
      <button
        type="button"
        onClick={enter}
        disabled={busy}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 text-xs font-medium text-page transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? 'Opening…' : 'Open workspace'} <ArrowRightIcon size={13} />
      </button>
    </div>
  )
}

function FilterDrawer({
  f,
  onChange,
  sort,
  onSort,
  night,
  onNight,
  signedIn,
  hasCongregationData,
  resetAll,
}: {
  f: Filters
  onChange: (f: Filters) => void
  sort: SortKey
  onSort: (s: SortKey) => void
  night?: number
  onNight: (n?: number) => void
  signedIn: boolean
  hasCongregationData: boolean
  resetAll: () => void
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-stone-200/80 bg-surface p-4 text-xs">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1">
          <span className="text-stone-500">Sort by</span>
          <select
            value={sort}
            onChange={(e) => onSort(e.target.value as SortKey)}
            className="h-9 w-full rounded-lg border border-stone-200 bg-page px-2.5 text-xs font-medium text-stone-800 focus:border-emerald-500 focus:outline-none"
          >
            <option value="distance">Nearest</option>
            <option value="time">Earliest start</option>
            <option value="short">Shortest Taraweeh</option>
            <option value="khatm">Earliest khatm</option>
            {hasCongregationData && <option value="size-desc">Largest congregation</option>}
            {hasCongregationData && <option value="size-asc">Smallest congregation</option>}
            {signedIn && <option value="new">Most new to me</option>}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-stone-500">Ramadan night</span>
          <select
            value={night ?? ''}
            onChange={(e) => onNight(e.target.value ? Number(e.target.value) : undefined)}
            className="h-9 w-full rounded-lg border border-stone-200 bg-page px-2.5 text-xs font-medium text-stone-800 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Tonight</option>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Night {n}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-stone-500">Distance</span>
          <select
            value={f.maxMiles}
            onChange={(e) => onChange({ ...f, maxMiles: Number(e.target.value) })}
            className="h-9 w-full rounded-lg border border-stone-200 bg-page px-2.5 text-xs font-medium text-stone-800 focus:border-emerald-500 focus:outline-none"
          >
            <option value={0}>Any distance</option>
            <option value={1}>Within 1 mile</option>
            <option value={2}>Within 2 miles</option>
            <option value={5}>Within 5 miles</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-stone-500">Maximum length</span>
          <select
            value={f.maxMinutes}
            onChange={(e) => onChange({ ...f, maxMinutes: Number(e.target.value) })}
            className="h-9 w-full rounded-lg border border-stone-200 bg-page px-2.5 text-xs font-medium text-stone-800 focus:border-emerald-500 focus:outline-none"
          >
            <option value={0}>Any length</option>
            <option value={60}>Under 1 hr</option>
            <option value={90}>Under 1 hr 30</option>
            <option value={120}>Under 2 hrs</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/60 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['any', '8', '10', '20'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChange({ ...f, rakaat: r })}
              className={cx(
                'h-8 rounded-lg px-2.5 font-medium transition',
                f.rakaat === r ? 'bg-stone-900 text-page' : 'bg-stone-100 text-stone-600 hover:text-stone-900',
              )}
            >
              {r === 'any' ? 'Any rakaat' : `${r} rakaat`}
            </button>
          ))}
          <Toggle label="Sisters’ space" on={f.sisters} set={(v) => onChange({ ...f, sisters: v })} />
          <Toggle label="Step-free" on={f.wheelchair} set={(v) => onChange({ ...f, wheelchair: v })} />
          <Toggle label="Parking" on={f.parking} set={(v) => onChange({ ...f, parking: v })} />
          <Toggle label="Khatm by Night 27" on={f.khatmBy27} set={(v) => onChange({ ...f, khatmBy27: v })} />
          {signedIn && <Toggle label="New to me" on={f.newToMe} set={(v) => onChange({ ...f, newToMe: v })} />}
        </div>

        <button type="button" onClick={resetAll} className="text-xs font-medium text-stone-500 hover:text-stone-900">
          Reset all
        </button>
      </div>
    </div>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => set(!on)}
      aria-pressed={on}
      className={cx(
        'h-8 rounded-lg px-2.5 font-medium transition',
        on ? 'bg-emerald-100 text-brand-strong' : 'bg-stone-100 text-stone-600 hover:text-stone-900',
      )}
    >
      {label}
    </button>
  )
}

function Empty({ portion, filters, reset }: { portion: boolean; filters: boolean; reset: () => void }) {
  return (
    <div className="rounded-2xl bg-surface p-8 text-center">
      <p className="text-sm font-medium text-stone-800">
        {portion ? 'No masjid matches that Quran portion.' : 'No masajid match these filters.'}
      </p>
      {filters && (
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex h-9 items-center rounded-xl border border-stone-200 px-4 text-xs font-medium text-stone-700 hover:bg-stone-100"
        >
          Reset filters
        </button>
      )}
    </div>
  )
}
