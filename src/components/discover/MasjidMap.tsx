import { Link, useRouteContext } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DiscoverCard } from '../../fns/discover.functions'
import { time12 } from '../../lib/format'
import { formatDistance } from '../../lib/geo'
import { formatRange } from '../../lib/quran'
import { ArrowRightIcon, ColumnsIcon, ExternalIcon, LocateIcon, MapIcon, XIcon } from '../icons'
import { cx } from '../ui'
import { directionsUrl } from './MasjidCard'

// Leaflet renders tooltip strings as HTML, and masjid names can come from anyone who registers a masjid.
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type MapboxConfig = { token: string; dark: string; light: string } | null

const OSM_ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
const MAPBOX_ATTRIBUTION =
  '© <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">Mapbox</a> ' +
  OSM_ATTRIBUTION +
  ' <a href="https://www.mapbox.com/map-feedback/" target="_blank" rel="noreferrer"><strong>Improve this map</strong></a>'

/**
 * Where the map tiles come from. Mapbox (when the server has a public token) uses its plain dark style, tinted navy in CSS
 * to sit with the Layal palette, in dark mode and a soft light style otherwise. Without a token, OpenStreetMap tiles are recoloured
 * with the .tiles-dark / .tiles-light CSS filters instead.
 */
function tileUrl(mapbox: MapboxConfig, dark: boolean) {
  if (!mapbox) return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
  const style = dark ? mapbox.dark : mapbox.light
  return `https://api.mapbox.com/styles/v1/${style}/tiles/512/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(mapbox.token)}`
}

/** Only Mapbox's own dark style is tinted; a custom Mapbox Studio style is shown as designed. */
const tinted = (mapbox: MapboxConfig, dark: boolean) => !!mapbox && dark && mapbox.dark === 'mapbox/dark-v11'

const LONDON = { lat: 51.509, lng: -0.118 }

export type MapLayoutMode = 'balanced' | 'map'

type MapProps = {
  cards: DiscoverCard[]
  origin: { lat: number; lng: number } | null
  active: string | null
  onSelect: (slug: string) => void
  onClearSelection?: () => void
  className?: string
  layoutMode?: MapLayoutMode
  onLayoutChange?: (mode: MapLayoutMode) => void
  /** Masajid chosen in the "Follow your masjid" picker: shown with a tick and a white ring. */
  picked?: string[]
  /** Pick mode: the preview card offers Select instead of opening the masjid page. */
  onTogglePick?: (slug: string) => void
}

type ClusterItem =
  | { kind: 'single'; card: DiscoverCard }
  | { kind: 'cluster'; lat: number; lng: number; cards: DiscoverCard[] }

function useDarkMode() {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true,
  )
  useEffect(() => {
    const el = document.documentElement
    const obs = new MutationObserver(() => setDark(el.classList.contains('dark')))
    obs.observe(el, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

function clusterCards(cards: DiscoverCard[], zoom: number): ClusterItem[] {
  const positioned = cards.filter((c): c is DiscoverCard & { lat: number; lng: number } => c.lat !== null && c.lng !== null)
  if (zoom >= 13) return positioned.map((card) => ({ kind: 'single', card }))
  const cellDeg = zoom <= 10 ? 0.032 : zoom === 11 ? 0.018 : 0.01
  const buckets = new Map<string, (DiscoverCard & { lat: number; lng: number })[]>()
  for (const c of positioned) {
    const key = `${Math.floor(c.lat / cellDeg)}:${Math.floor(c.lng / cellDeg)}`
    const arr = buckets.get(key)
    if (arr) arr.push(c)
    else buckets.set(key, [c])
  }
  const out: ClusterItem[] = []
  for (const group of buckets.values()) {
    if (group.length === 1) {
      out.push({ kind: 'single', card: group[0] })
    } else {
      const lat = group.reduce((s, c) => s + c.lat, 0) / group.length
      const lng = group.reduce((s, c) => s + c.lng, 0) / group.length
      out.push({ kind: 'cluster', lat, lng, cards: group })
    }
  }
  return out
}

function markerPalette(c: DiscoverCard, isActive: boolean, dark: boolean) {
  if (isActive) return '#d8c39b'
  if (c.listing === 'directory') return dark ? '#2f3c52' : '#636a78'
  return dark ? '#a7a4dc' : '#5c57a6'
}

export function MasjidMap({
  cards,
  origin,
  active,
  onSelect,
  onClearSelection,
  className,
  layoutMode,
  onLayoutChange,
  picked = [],
  onTogglePick,
}: MapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import('leaflet').Map | null>(null)
  const tileRef = useRef<import('leaflet').TileLayer | null>(null)
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null)
  const leafletRef = useRef<typeof import('leaflet') | null>(null)
  const userMovedRef = useRef(false)
  const fitSignatureRef = useRef('')

  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(12)
  const [scrollHint, setScrollHint] = useState(false)
  const dark = useDarkMode()
  const mapbox: MapboxConfig = useRouteContext({ from: '__root__' }).map.mapbox

  const activeCard = useMemo(() => (active ? cards.find((c) => c.slug === active) ?? null : null), [active, cards])

  useEffect(() => {
    let alive = true
    import('leaflet').then((L) => {
      if (!alive || !containerRef.current || mapRef.current) return
      leafletRef.current = L
      const first = cards.find((c) => c.lat !== null && c.lng !== null)
      const start = origin ?? (first ? { lat: first.lat!, lng: first.lng! } : LONDON)
      const map = L.map(containerRef.current, {
        zoomControl: false,
        scrollWheelZoom: false,
      }).setView([start.lat, start.lng], 12)
      L.control.zoom({ position: 'bottomright' }).addTo(map)
      tileRef.current = L.tileLayer(
        tileUrl(mapbox, dark),
        mapbox
          ? { tileSize: 512, zoomOffset: -1, maxZoom: 19, attribution: MAPBOX_ATTRIBUTION, className: tinted(mapbox, dark) ? 'tiles-mapbox tiles-mapbox-tint' : 'tiles-mapbox' }
          : { maxZoom: 18, attribution: OSM_ATTRIBUTION, className: dark ? 'tiles-dark' : 'tiles-light' },
      ).addTo(map)
      layerRef.current = L.layerGroup().addTo(map)
      mapRef.current = map

      map.on('zoomend', () => {
        setZoom(map.getZoom())
        userMovedRef.current = true
      })
      map.on('dragend', () => {
        userMovedRef.current = true
      })
      map.on('click', () => {
        map.scrollWheelZoom.enable()
      })
      map.on('mouseout', () => {
        map.scrollWheelZoom.disable()
      })

      setReady(true)
    })
    return () => {
      alive = false
      mapRef.current?.remove()
      mapRef.current = null
      tileRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const onWheel = () => {
      const map = mapRef.current
      if (!map || map.scrollWheelZoom.enabled()) return
      setScrollHint(true)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setScrollHint(false), 1500)
    }
    el.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      if (timer) clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el || !ready) return
    const ro = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ready])

  // Follow the theme: swap the Mapbox style, or the CSS recolouring of OpenStreetMap tiles.
  useEffect(() => {
    const layer = tileRef.current
    if (!layer) return
    if (mapbox) {
      layer.setUrl(tileUrl(mapbox, dark))
      layer.getContainer()?.classList.toggle('tiles-mapbox-tint', tinted(mapbox, dark))
      return
    }
    const el = layer.getContainer()
    if (!el) return
    el.classList.toggle('tiles-dark', dark)
    el.classList.toggle('tiles-light', !dark)
  }, [dark, ready])

  const recenter = () => {
    const L = leafletRef.current
    const map = mapRef.current
    if (!L || !map) return
    userMovedRef.current = false
    const pts: [number, number][] = cards
      .filter((c) => c.lat !== null && c.lng !== null)
      .map((c) => [c.lat!, c.lng!])
    if (origin) pts.push([origin.lat, origin.lng])
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 13 })
    } else if (pts.length === 1) {
      map.setView(pts[0], 13)
    } else {
      map.setView([LONDON.lat, LONDON.lng], 12)
    }
  }

  useEffect(() => {
    if (!ready) return
    const sig = `${origin?.lat ?? ''},${origin?.lng ?? ''}|${cards.length}|${cards[0]?.slug ?? ''}`
    if (fitSignatureRef.current === sig && userMovedRef.current) return
    fitSignatureRef.current = sig
    recenter()
  }, [ready, cards, origin?.lat, origin?.lng])

  useEffect(() => {
    const L = leafletRef.current
    const map = mapRef.current
    const group = layerRef.current
    if (!ready || !L || !map || !group) return
    group.clearLayers()

    if (origin) {
      L.circleMarker([origin.lat, origin.lng], {
        radius: 6,
        color: '#d8c39b',
        weight: 2,
        fillColor: '#080b12',
        fillOpacity: 1,
      })
        .bindTooltip('Search location', { direction: 'top' })
        .addTo(group)
    }

    const items = clusterCards(cards, zoom)
    for (const item of items) {
      if (item.kind === 'cluster') {
        const hasActive = item.cards.some((c) => c.slug === active)
        const size = item.cards.length >= 10 ? 34 : 30
        const icon = L.divIcon({
          className: '',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div class="tt-cluster" style="width:${size}px;height:${size}px;${hasActive ? 'border-color:#a7a4dc;' : ''}">${item.cards.length}</div>`,
        })
        L.marker([item.lat, item.lng], { icon })
          .bindTooltip(`${item.cards.length} masajid · click to zoom in`, { direction: 'top' })
          .on('click', () => {
            const bounds = L.latLngBounds(
              item.cards.filter((c) => c.lat !== null && c.lng !== null).map((c) => [c.lat!, c.lng!] as [number, number]),
            )
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: Math.max(zoom + 2, 14) })
          })
          .addTo(group)
        continue
      }

      const c = item.card
      if (c.lat === null || c.lng === null) continue
      const isActive = c.slug === active
      const isPicked = picked.includes(c.slug)
      const color = markerPalette(c, isActive, dark)
      const isDirectory = c.listing === 'directory'
      const label = isDirectory
        ? c.rakaatLastYear
          ? `${c.rakaatLastYear}`
          : c.rakaatEstimate
            ? `~${c.rakaatEstimate}`
            : ''
        : `${c.rakaat}`
      const icon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        html: `<div class="tt-marker${isActive ? ' active' : ''}${isDirectory && !isActive ? ' directory' : ''}" style="width:28px;height:28px;background:${color}${isPicked ? ';box-shadow:0 0 0 3px #fff' : ''}"><span>${isPicked ? '✓' : label}</span></div>`,
      })
      const tooltip = !isDirectory && c.startTime ? `${c.name} · ${time12(c.startTime)}` : c.name
      L.marker([c.lat, c.lng], { icon, zIndexOffset: isActive ? 1000 : isPicked ? 500 : 0 })
        .bindTooltip(escapeHtml(tooltip), { direction: 'top', offset: [0, -24] })
        .on('click', () => onSelect(c.slug))
        .addTo(group)
    }
  }, [ready, cards, origin?.lat, origin?.lng, active, dark, zoom, picked.join(',')])

  return (
    <div className={cx('relative h-full w-full', className)}>
      <div ref={containerRef} className="h-full w-full" aria-label="Map of masajid" />

      {/* Dynamic-Island floating layout control — top centre of the map */}
      {layoutMode && onLayoutChange && (
        <div className="pointer-events-none absolute top-3 right-0 left-0 z-[440] hidden justify-center lg:flex">
          <div
            role="group"
            aria-label="Map size"
            className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full border border-stone-200/80 bg-surface/90 p-1 shadow-lg backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => onLayoutChange('balanced')}
              aria-pressed={layoutMode === 'balanced'}
              className={cx(
                'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition',
                layoutMode === 'balanced' ? 'bg-stone-900 text-page' : 'text-stone-500 hover:text-stone-900',
              )}
            >
              <ColumnsIcon size={13} /> Balanced
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('map')}
              aria-pressed={layoutMode === 'map'}
              className={cx(
                'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition',
                layoutMode === 'map' ? 'bg-stone-900 text-page' : 'text-stone-500 hover:text-stone-900',
              )}
            >
              <MapIcon size={13} /> Expanded
            </button>
          </div>
        </div>
      )}

      {/* Recenter button */}
      <button
        type="button"
        onClick={recenter}
        aria-label="Recenter map"
        title="Recenter map"
        className="absolute top-3 right-3 z-[430] inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200/80 bg-surface/90 text-stone-700 shadow-md backdrop-blur-md transition hover:bg-surface hover:text-stone-900"
      >
        <LocateIcon size={14} />
      </button>

      {/* Brief scroll-zoom hint */}
      {scrollHint && (
        <div className="pointer-events-none absolute bottom-14 left-1/2 z-[430] -translate-x-1/2 rounded-full bg-stone-900/90 px-3 py-1 text-[11px] font-medium text-page shadow-md">
          Click map to scroll-zoom
        </div>
      )}

      {/* Concise floating mosque preview card inside the map */}
      {/* In pick mode the picker shows its own preview on phones, placed clear of its List/Map switch. */}
      {activeCard && (
        <div className={cx('absolute right-3 bottom-3 left-3 z-[440] rounded-2xl border border-stone-200/80 bg-surface/95 p-3.5 shadow-xl backdrop-blur-md sm:max-w-sm', onTogglePick && 'hidden lg:block')}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm leading-snug font-medium text-stone-900">{activeCard.name}</div>
              <div className="mt-0.5 text-xs text-stone-500">
                {activeCard.distanceKm != null ? `${formatDistance(activeCard.distanceKm)} · ` : ''}
                {activeCard.listing === 'participating' && activeCard.startTime
                  ? `${time12(activeCard.startTime)} · ${activeCard.rakaat} rakaat`
                  : 'Schedule not published'}
              </div>
            </div>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Close preview"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <XIcon size={14} />
              </button>
            )}
          </div>
          {activeCard.listing === 'participating' && activeCard.tonight && (
            <div className="mt-1.5 text-xs font-medium text-brand">
              {formatRange(activeCard.tonight.start, activeCard.tonight.end)}
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
            {onTogglePick ? (
              <button
                type="button"
                onClick={() => onTogglePick(activeCard.slug)}
                aria-pressed={picked.includes(activeCard.slug)}
                className={cx(
                  'inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium transition',
                  picked.includes(activeCard.slug) ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-page hover:opacity-90',
                )}
              >
                {picked.includes(activeCard.slug) ? 'Selected' : 'Select'}
              </button>
            ) : (
            <Link
              to="/m/$slug"
              params={{ slug: activeCard.slug }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-stone-900 px-3 text-xs font-medium text-page transition hover:opacity-90"
            >
              Open masjid <ArrowRightIcon size={12} />
            </Link>
            )}
            <a
              href={directionsUrl(activeCard.lat, activeCard.lng, activeCard.name)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 px-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100"
            >
              Directions <ExternalIcon size={11} />
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
