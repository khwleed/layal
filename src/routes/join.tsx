import { Link, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import { discover } from '../fns/discover.functions'
import { followMasjids } from '../fns/masjid.functions'
import { MasjidCard } from '../components/discover/MasjidCard'
import { DEFAULT_FILTERS, Empty, FilterPanel, activeFilterCount, applyFilters, sortCards, type Filters, type SortKey } from '../components/discover/Filters'
import { useOriginSearch } from '../components/discover/useOriginSearch'
import { BrandMark } from '../components/Onboarding'
import { ThemeToggle } from '../components/ThemeToggle'
import { ArrowRightIcon, ListIcon, LocateIcon, MapIcon, SearchIcon, SlidersIcon, XIcon } from '../components/icons'
import { ErrorText, cx, useAction } from '../components/ui'
import { interpret, parsePortion } from '../lib/search'
import { PUBLIC_DEMO_SLUG } from '../lib/demo'

const MasjidMap = lazy(() => import('../components/discover/MasjidMap').then((m) => ({ default: m.MasjidMap })))

/** `?masjid=<slug>` preselects a masjid, e.g. from a masjid's own page or QR code. The rest is the same search as Discover. */
export const Route = createFileRoute('/join')({
  validateSearch: z.object({
    masjid: z.string().optional(),
    q: z.string().max(100).optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    place: z.string().max(80).optional(),
  }),
  loaderDeps: ({ search: { q, lat, lng, place } }) => ({ q, lat, lng, place }),
  loader: ({ deps }) => {
    const portion = deps.q ? parsePortion(deps.q) : null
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
  head: () => ({ meta: [{ title: 'Follow your masjid · Layal' }] }),
  component: Join,
})

type Picked = { slug: string; name: string }

/**
 * Worshipper onboarding: find the masajid you pray at with the same search, map and cards as Discover, select them
 * and go straight in. No account needed; without one, the follows are remembered in a cookie and move into an
 * account if one is made later.
 */
function Join() {
  const data = Route.useLoaderData()
  const s = Route.useSearch()
  const navigate = useNavigate({ from: '/join' })
  const router = useRouter()
  const [picked, setPicked] = useState<Picked[]>(() => data.cards.filter((c) => c.slug === s.masjid).map((c) => ({ slug: c.slug, name: c.name })))
  const { pending, error, run } = useAction()

  const [text, setText] = useState(s.q ?? '')
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [view, setView] = useState<'map' | 'list'>('list')
  const [active, setActive] = useState<string | null>(s.masjid ?? null)
  const [sort, setSort] = useState<SortKey>('distance')
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  // A new search replaces the page address, dropping ?masjid=; the selection itself lives in `picked`.
  const { submit, locate, notice, locating } = useOriginSearch(s, (next) => navigate({ search: next }))

  const portion = s.q ? parsePortion(s.q) : null
  const origin =
    s.lat !== undefined && s.lng !== undefined
      ? { lat: s.lat, lng: s.lng, label: s.place ?? 'Your location' }
      : data.origin
        ? { lat: data.origin.lat, lng: data.origin.lng, label: data.origin.label ?? 'Your area' }
        : null
  // Al Demo Masjid, the masjid everyone can try the app with, goes first wherever the visitor is.
  const results = useMemo(() => {
    const r = sortCards(applyFilters(data.cards, filters, !!portion), sort)
    const demo = r.findIndex((c) => c.slug === PUBLIC_DEMO_SLUG)
    return demo > 0 ? [r[demo], ...r.slice(0, demo), ...r.slice(demo + 1)] : r
  }, [data.cards, filters, sort, !!portion])

  // Ask for the browser's location once per visit, as Discover does, when nothing else sets the origin.
  useEffect(() => {
    if (s.lat !== undefined || data.origin?.label !== 'central London') return
    try {
      if (sessionStorage.getItem('tt-asked-location')) return
      sessionStorage.setItem('tt-asked-location', '1')
    } catch {}
    locate()
  }, [])

  // Bring a preselected masjid into view.
  useEffect(() => {
    if (s.masjid) document.getElementById(`card-${s.masjid}`)?.scrollIntoView({ block: 'center' })
  }, [])

  const toggle = (slug: string, name: string) =>
    setPicked((p) => (p.some((x) => x.slug === slug) ? p.filter((x) => x.slug !== slug) : [...p, { slug, name }]))
  const isPicked = (slug: string) => picked.some((x) => x.slug === slug)

  const follow = () => {
    if (!picked.length) return
    run(async () => {
      await followMasjids({ data: { slugs: picked.map((m) => m.slug) } })
      await router.invalidate()
      // The last, optional onboarding step. /connect passes straight on if Quran ID is off or already connected.
      await router.navigate({ to: '/connect', search: { next: `/m/${picked[0].slug}` } })
    })
  }

  const select = (slug: string) => {
    setActive(slug)
    if (window.matchMedia('(min-width: 1024px)').matches) document.getElementById(`card-${slug}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  const allDemo = data.cards.some((c) => c.isDemo && c.slug !== PUBLIC_DEMO_SLUG)
  const activeCard = active ? data.cards.find((c) => c.slug === active) : undefined

  return (
    <div className="flex h-[100dvh] flex-col">
      <header className="flex shrink-0 items-center justify-between border-b border-stone-200 px-4 py-3 md:px-6">
        <BrandMark />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link to="/" aria-label="Leave and go to the home page" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
            <XIcon size={20} />
          </Link>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(380px,460px)_minmax(0,1fr)]">
        {/* Results column */}
        <div className={cx('min-h-0 overflow-y-auto', view === 'map' && 'hidden lg:block')}>
          <div className="sticky top-0 z-20 border-b border-stone-200 bg-page/95 px-4 pt-4 pb-3 backdrop-blur md:px-6">
            <div className="text-xs font-semibold tracking-widest text-amber-700 uppercase">Follow your masjid</div>
            <h1 className="font-display mt-1 text-2xl md:text-3xl">Where do you pray Taraweeh?</h1>
            <p className="mt-1 text-sm text-stone-600">Select your masjid. You can follow more than one.</p>
            <form
              className="mt-3 flex gap-2"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                submit(text)
              }}
            >
              <label className="relative flex-1">
                <span className="sr-only">Postcode, town or masjid</span>
                <SearchIcon size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" />
                <input
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Postcode, town or masjid"
                  className="h-12 w-full rounded-xl border border-stone-300 bg-surface pr-3 pl-10 text-[15px] focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                />
              </label>
              <button type="button" onClick={locate} disabled={locating} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-surface text-stone-700 hover:bg-stone-50" aria-label="Use my location" title="Use my location">
                <LocateIcon size={20} className={locating ? 'animate-pulse' : undefined} />
              </button>
            </form>
            <p className="mt-2 text-xs text-stone-500">{origin ? `Near ${origin.label} · straight-line distances` : 'Search a postcode or town to sort by distance'}</p>
            {notice && <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{notice}</p>}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium', activeFilterCount(filters) ? 'border-emerald-500 bg-emerald-50 text-brand-strong' : 'border-stone-200 text-stone-700')}
              >
                <SlidersIcon size={16} /> Filters{activeFilterCount(filters) ? ` · ${activeFilterCount(filters)}` : ''}
              </button>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-9 rounded-lg border border-stone-200 bg-surface px-2 text-sm" aria-label="Sort by">
                <option value="distance">Nearest</option>
                <option value="time">Earliest start</option>
                <option value="short">Shortest Taraweeh</option>
                <option value="khatm">Earliest khatm</option>
              </select>
              <span className="ml-auto text-sm text-stone-500" aria-live="polite">
                {results.length} {results.length === 1 ? 'masjid' : 'masajid'}
              </span>
            </div>
            {showFilters && <FilterPanel f={filters} set={setFilters} signedIn={false} portion={!!portion} />}
          </div>

          <div className="space-y-3 px-4 py-4 md:px-6">
            {allDemo && (
              <p className="rounded-xl border border-dashed border-gold/60 bg-gold-soft/50 px-3 py-2 text-xs text-gold-ink">
                Demo: real masajid near UCL (names and locations from OpenStreetMap) on a simulated evening, 21 Feb 2027 (night 15). Cards marked Demo have simulated Taraweeh times, rakaat and nightly portions that the masjid has not published.
              </p>
            )}
            {results.length === 0 ? (
              <Empty portion={!!portion} filters={activeFilterCount(filters) > 0} reset={() => setFilters(DEFAULT_FILTERS)} />
            ) : (
              results.map((c) => (
                <MasjidCard key={c.slug} c={c} active={active === c.slug} onSelect={() => setActive(c.slug)} portionLabel={portion?.label} pick={{ selected: isPicked(c.slug), onToggle: () => toggle(c.slug, c.name) }} />
              ))
            )}
            <p className="pt-2 pb-24 text-xs text-stone-500 lg:pb-4">
              Can’t find yours? Ask your masjid to <Link to="/setup" className="underline">register</Link>; it takes a few minutes. Masajid are listed by distance, never ranked by merit.
            </p>
          </div>
        </div>

        {/* Map column */}
        {/* `isolate` keeps Leaflet's own z-indexes (400 and up) inside this column, under the fixed List/Map switch. */}
        <div className={cx('relative isolate min-h-0', view === 'list' && 'hidden lg:block')}>
          {mounted && (
            <Suspense fallback={<div className="flex h-full items-center justify-center bg-stone-100 text-sm text-stone-500">Loading map…</div>}>
              <MasjidMap className="h-full w-full" cards={results} origin={origin} active={active} onSelect={select} onClearSelection={() => setActive(null)} picked={picked.map((x) => x.slug)} onTogglePick={(slug) => toggle(slug, data.cards.find((c) => c.slug === slug)?.name ?? slug)} />
            </Suspense>
          )}
          {/* On a phone, tapping a marker shows the masjid with a Select button. */}
          {view === 'map' && activeCard && (
            <div className="absolute inset-x-3 bottom-24 z-[500] flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-2xl lg:hidden">
              <div className="min-w-0">
                <div className="truncate font-semibold">{activeCard.name}</div>
                <div className="truncate text-xs text-stone-500">{activeCard.area}</div>
              </div>
              <button
                type="button"
                onClick={() => toggle(activeCard.slug, activeCard.name)}
                aria-pressed={isPicked(activeCard.slug)}
                className={cx('h-10 shrink-0 rounded-xl px-4 text-sm font-semibold', isPicked(activeCard.slug) ? 'bg-emerald-600 text-white' : 'border border-stone-300')}
              >
                {isPicked(activeCard.slug) ? 'Selected' : 'Select'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile: map/list toggle */}
      <div className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 rounded-full bg-stone-900 p-1 text-sm font-semibold text-page shadow-xl lg:hidden">
        <button type="button" onClick={() => setView('list')} aria-pressed={view === 'list'} className={cx('flex h-10 items-center gap-1.5 rounded-full px-4', view === 'list' && 'bg-page text-stone-900')}>
          <ListIcon size={16} /> List
        </button>
        <button type="button" onClick={() => setView('map')} aria-pressed={view === 'map'} className={cx('flex h-10 items-center gap-1.5 rounded-full px-4', view === 'map' && 'bg-page text-stone-900')}>
          <MapIcon size={16} /> Map
        </button>
      </div>

      <footer className="relative z-30 shrink-0 border-t border-stone-200 bg-page/95 px-4 py-3 backdrop-blur md:px-6" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-sm text-stone-500" aria-live="polite">
            {picked.length ? `${picked.length} selected: ${picked.map((x) => x.name).join(', ')}` : 'None selected'}
          </span>
          <button
            type="button"
            onClick={follow}
            disabled={pending || picked.length === 0}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-6 text-base font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? 'Opening…' : 'Start following'}
            <ArrowRightIcon size={18} />
          </button>
        </div>
        {error && <div className="mt-2"><ErrorText error={error} /></div>}
      </footer>
    </div>
  )
}
