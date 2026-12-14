// Interactive masjid map (Leaflet + OpenStreetMap tiles). Loaded only in the browser.
// Features: scroll-hijack protection, zoom-aware clustering in dense areas, recenter control,
// stable viewport on layout resize, and an in-map mosque preview card.
import { Link } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { DiscoverCard } from '../../fns/discover.functions'
import type { LatLng } from '../../lib/geo'
import { formatDistance } from '../../lib/geo'
import { formatRange } from '../../lib/quran'
import { time12 } from '../../lib/format'
import { directionsUrl } from './MasjidCard'
import { ArrowRightIcon, ExternalIcon, LocateIcon, XIcon } from '../icons'

type L = typeof import('leaflet')

const TILES = {
  light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  dark: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
}
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

function useDark() {
  const [dark, setDark] = useState(true)
  useEffect(() => {
    const el = document.documentElement
    const update = () => setDark(el.classList.contains('dark'))
    update()
    const mo = new MutationObserver(update)
    mo.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [])
  return dark
}

function markerColor(c: DiscoverCard, active: boolean) {
  if (active) return '#deb964'
  if (c.listing === 'directory') return '#746a85'
  return c.verification === 'verified' ? '#6e50c4' : '#8b73cf'
}

type Cluster = {
  lat: number
  lng: number
  items: DiscoverCard[]
}

/** Lightweight zoom-aware clustering so dense London areas remain clean and legible. */
function clusterCards(cards: DiscoverCard[], zoom: number, activeSlug: string | null): Cluster[] {
  const withCoords = cards.filter((c) => c.lat !== null && c.lng !== null)
  if (zoom >= 14 || withCoords.length <= 12) {
    return withCoords.map((c) => ({ lat: c.lat!, lng: c.lng!, items: [c] }))
  }
  // Grid cell size in degrees scales with zoom level.
  const cell = zoom <= 11 ? 0.025 : zoom === 12 ? 0.014 : 0.0075
  const buckets = new Map<string, DiscoverCard[]>()
  const singles: Cluster[] = []
  for (const c of withCoords) {
    if (c.slug === activeSlug) {
      singles.push({ lat: c.lat!, lng: c.lng!, items: [c] })
      continue
    }
    const key = `${Math.floor(c.lat! / cell)}:${Math.floor(c.lng! / cell)}`
    const arr = buckets.get(key)
    if (arr) arr.push(c)
    else buckets.set(key, [c])
  }
  const out: Cluster[] = [...singles]
  for (const items of buckets.values()) {
    const lat = items.reduce((s, x) => s + x.lat!, 0) / items.length
    const lng = items.reduce((s, x) => s + x.lng!, 0) / items.length
    out.push({ lat, lng, items })
  }
  return out
}

export function MasjidMap({
  cards,
  origin,
  active,
  onSelect,
  onClearSelection,
  compact = false,
  className,
}: {
  cards: DiscoverCard[]
  origin: (LatLng & { label?: string }) | null
  active: string | null
  onSelect: (slug: string) => void
  onClearSelection?: () => void
  compact?: boolean
  className?: string
}) {
  const el = useRef<HTMLDivElement>(null)
  const lib = useRef<L | null>(null)
  const map = useRef<import('leaflet').Map | null>(null)
  const tiles = useRef<import('leaflet').TileLayer | null>(null)
  const layer = useRef<import('leaflet').LayerGroup | null>(null)
  const markers = useRef(new Map<string, import('leaflet').Marker>())
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(12)
  const [tileError, setTileError] = useState(false)
  const [scrollUnlocked, setScrollUnlocked] = useState(false)
  const dark = useDark()
  const roRef = useRef<ResizeObserver | null>(null)
  const lastPts = useRef<[number, number][]>([])
  const lastFitSignature = useRef<string>('')
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect

  const recenter = useCallback(() => {
    const Lf = lib.current
    if (!Lf || !map.current || !lastPts.current.length) return
    map.current.fitBounds(Lf.latLngBounds(lastPts.current).pad(0.14), { maxZoom: 14, animate: true })
  }, [])

  // Create the map once with scrollWheelZoom disabled by default so it never hijacks page scrolling.
  useEffect(() => {
    let cancelled = false
    import('leaflet').then((mod) => {
      const Lf = (mod as unknown as { default?: L }).default ?? (mod as unknown as L)
      if (cancelled || !el.current || map.current) return
      lib.current = Lf
      const m = Lf.map(el.current, {
        zoomControl: !compact,
        attributionControl: true,
        scrollWheelZoom: false,
      }).setView([51.5246, -0.134], 12)
      m.on('zoomend', () => setZoom(m.getZoom()))
      m.on('click', () => {
        if (!compact) {
          m.scrollWheelZoom.enable()
          setScrollUnlocked(true)
        }
      })
      layer.current = Lf.layerGroup().addTo(m)
      map.current = m
      setReady(true)

      let wasEmpty = el.current.clientWidth === 0
      const ro = new ResizeObserver(() => {
        if (!map.current || !el.current) return
        const empty = el.current.clientWidth === 0
        map.current.invalidateSize({ animate: false })
        if (wasEmpty && !empty && lastPts.current.length) {
          map.current.fitBounds(Lf.latLngBounds(lastPts.current).pad(0.14), { maxZoom: 14, animate: false })
        }
        wasEmpty = empty
      })
      ro.observe(el.current)
      roRef.current = ro
    })
    return () => {
      cancelled = true
      roRef.current?.disconnect()
      map.current?.remove()
      map.current = null
    }
  }, [compact])

  // Theme-aware tiles
  useEffect(() => {
    const Lf = lib.current
    if (!ready || !Lf || !map.current) return
    tiles.current?.remove()
    let errors = 0
    tiles.current = Lf.tileLayer(dark ? TILES.dark : TILES.light, {
      attribution: ATTRIBUTION,
      maxZoom: 19,
      className: dark ? 'tiles-dark' : 'tiles-light',
    })
      .on('tileerror', () => {
        errors++
        if (errors > 3) setTileError(true)
      })
      .on('tileload', () => setTileError(false))
      .addTo(map.current)
  }, [ready, dark])

  // Compute bounds and refit ONLY when the origin or filtered result set changes (not on resize/selection).
  useEffect(() => {
    const Lf = lib.current
    if (!ready || !Lf || !map.current) return
    const pts: [number, number][] = []
    for (const c of cards) {
      if (c.lat !== null && c.lng !== null) pts.push([c.lat, c.lng])
    }
    if (origin) pts.push([origin.lat, origin.lng])
    lastPts.current = pts
    const sig = `${origin?.lat ?? ''},${origin?.lng ?? ''}|${cards.length}|${cards[0]?.slug ?? ''}|${cards[cards.length - 1]?.slug ?? ''}`
    if (pts.length && el.current && el.current.clientWidth > 0 && sig !== lastFitSignature.current) {
      lastFitSignature.current = sig
      map.current.fitBounds(Lf.latLngBounds(pts).pad(0.14), { maxZoom: 14, animate: true })
    }
  }, [ready, cards, origin?.lat, origin?.lng])

  // Render markers and clusters for current zoom level
  useEffect(() => {
    const Lf = lib.current
    if (!ready || !Lf || !map.current || !layer.current) return
    layer.current.clearLayers()
    markers.current.clear()

    const clusters = clusterCards(cards, zoom, active)
    for (const cl of clusters) {
      if (cl.items.length === 1) {
        const c = cl.items[0]
        const isActive = c.slug === active
        const badgeText =
          c.listing === 'directory'
            ? c.rakaatLastYear ?? (c.rakaatEstimate ? `~${c.rakaatEstimate}` : '·')
            : c.rakaat
        const icon = Lf.divIcon({
          className: '',
          html: `<div class="tt-marker${isActive ? ' active' : ''}" style="width:30px;height:30px;background:${markerColor(c, isActive)}"><span>${badgeText}</span></div>`,
          iconSize: [30, 30],
          iconAnchor: [4, 30],
        })
        const m = Lf.marker([c.lat!, c.lng!], {
          icon,
          title: c.name,
          keyboard: true,
          riseOnHover: true,
          zIndexOffset: isActive ? 1000 : 0,
        })
          .on('click', () => selectRef.current(c.slug))
          .bindTooltip(`${escapeHtml(c.name)}${c.startTime ? ` · ${time12(c.startTime)}` : ''}`, {
            direction: 'top',
            offset: [10, -28],
          })
        m.addTo(layer.current)
        markers.current.set(c.slug, m)
      } else {
        const size = cl.items.length >= 10 ? 38 : 34
        const icon = Lf.divIcon({
          className: '',
          html: `<div class="tt-cluster" style="width:${size}px;height:${size}px">${cl.items.length}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        })
        Lf.marker([cl.lat, cl.lng], { icon, title: `${cl.items.length} masajid — zoom in`, keyboard: true })
          .on('click', () => {
            if (!map.current) return
            const pts = cl.items.map((x) => [x.lat!, x.lng!] as [number, number])
            map.current.fitBounds(Lf.latLngBounds(pts).pad(0.25), { maxZoom: Math.max(15, zoom + 2), animate: true })
          })
          .addTo(layer.current)
      }
    }

    if (origin) {
      Lf.circleMarker([origin.lat, origin.lng], {
        radius: 7,
        color: '#fbf7ee',
        weight: 2.5,
        fillColor: '#38bdf8',
        fillOpacity: 1,
      })
        .bindTooltip(escapeHtml(origin.label ?? 'You'), { direction: 'top' })
        .addTo(layer.current)
    }
  }, [ready, cards, zoom, active, origin?.lat, origin?.lng, origin?.label])

  // Gently pan to active marker if it is outside the current viewport.
  useEffect(() => {
    if (!active || !map.current) return
    const c = cards.find((x) => x.slug === active)
    if (!c || c.lat === null || c.lng === null) return
    const ll: [number, number] = [c.lat, c.lng]
    if (!map.current.getBounds().pad(-0.15).contains(ll)) {
      map.current.panTo(ll, { animate: true })
    }
  }, [active, cards])

  const activeCard = active ? cards.find((c) => c.slug === active) ?? null : null

  return (
    <div
      className={className}
      style={{ position: 'relative' }}
      onMouseLeave={() => {
        if (scrollUnlocked && map.current) {
          map.current.scrollWheelZoom.disable()
          setScrollUnlocked(false)
        }
      }}
    >
      <div
        ref={el}
        className="h-full w-full"
        role="application"
        aria-label="Interactive map of London masajid. All results are also available in the list."
      />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-stone-100 text-sm text-stone-500">
          Loading map…
        </div>
      )}

      {/* Map utility controls */}
      {!compact && ready && (
        <div className="absolute top-3 right-3 z-[450] flex items-center gap-1.5">
          <button
            type="button"
            onClick={recenter}
            title="Recenter map to results"
            aria-label="Recenter map to results"
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-stone-200 bg-surface/95 px-2.5 text-xs font-semibold text-stone-700 shadow-md backdrop-blur transition hover:bg-surface hover:text-stone-900"
          >
            <LocateIcon size={14} /> Recenter
          </button>
        </div>
      )}

      {tileError && (
        <div className="absolute top-12 right-3 left-14 z-[450] rounded-xl border border-stone-200 bg-surface/95 px-3 py-2 text-xs text-stone-700 shadow">
          Map tiles could not load. Markers are still positioned accurately, and the list has every masjid.
        </div>
      )}

      {/* Floating in-map mosque preview card */}
      {!compact && activeCard && (
        <div className="absolute inset-x-3 bottom-3 z-[460] rounded-2xl border border-gold/40 bg-surface/95 p-3.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Link to="/m/$slug" params={{ slug: activeCard.slug }} className="truncate text-sm font-semibold text-stone-900 hover:text-brand">
                  {activeCard.name}
                </Link>
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                {[
                  activeCard.distanceKm !== null ? formatDistance(activeCard.distanceKm) : null,
                  activeCard.startTime ? `Taraweeh ${time12(activeCard.startTime)}` : null,
                  activeCard.listing === 'directory' ? 'Schedule not published' : `${activeCard.rakaat} rakaat`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {activeCard.tonight && (
                <p className="mt-1 text-xs font-medium text-brand-strong">
                  Tonight: {formatRange(activeCard.tonight.start, activeCard.tonight.end)}
                </p>
              )}
            </div>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Close preview"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <XIcon size={15} />
              </button>
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <Link
              to="/m/$slug"
              params={{ slug: activeCard.slug }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Open masjid <ArrowRightIcon size={13} />
            </Link>
            {activeCard.lat !== null && activeCard.lng !== null && (
              <a
                href={directionsUrl(activeCard.lat, activeCard.lng, activeCard.name)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 bg-surface px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                Directions <ExternalIcon size={12} />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
