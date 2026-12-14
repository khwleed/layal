// Interactive masjid map (Leaflet + OpenStreetMap tiles). Loaded only in the browser.
// Markers are the same records as the result list: selecting one selects the other.
import { useEffect, useRef, useState } from 'react'
import type { DiscoverCard } from '../../fns/discover.functions'
import type { LatLng } from '../../lib/geo'

type L = typeof import('leaflet')

const TILES = {
  // OpenStreetMap's standard tiles (no key; light use under the OSM tile usage policy). Dark mode recolours them in CSS.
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

/** The rakaat shown on a marker: the masjid's own count, or last year's or the labelled estimate for unclaimed listings. */
const markerLabel = (c: DiscoverCard) => String(c.listing === 'directory' ? (c.rakaatLastYear ?? (c.rakaatEstimate ? '~' + c.rakaatEstimate : '?')) : c.rakaat)

function markerColor(c: DiscoverCard, active: boolean) {
  if (active) return '#c9a04c'
  if (c.listing === 'directory') return '#857b93'
  return c.verification === 'verified' ? '#6d4bb8' : '#8f7bb8'
}

export function MasjidMap({
  cards,
  origin,
  active,
  onSelect,
  className,
  picked = [],
}: {
  cards: DiscoverCard[]
  origin: (LatLng & { label?: string }) | null
  active: string | null
  onSelect: (slug: string) => void
  className?: string
  /** Masajid chosen in the "Follow your masjid" picker: shown with a tick and a white ring. */
  picked?: string[]
}) {
  const el = useRef<HTMLDivElement>(null)
  const lib = useRef<L | null>(null)
  const map = useRef<import('leaflet').Map | null>(null)
  const tiles = useRef<import('leaflet').TileLayer | null>(null)
  const layer = useRef<import('leaflet').LayerGroup | null>(null)
  const markers = useRef(new Map<string, import('leaflet').Marker>())
  const [ready, setReady] = useState(false)
  const [tileError, setTileError] = useState(false)
  const dark = useDark()
  const roRef = useRef<ResizeObserver | null>(null)
  const lastPts = useRef<[number, number][]>([])
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect

  // Create the map once.
  useEffect(() => {
    let cancelled = false
    import('leaflet').then((mod) => {
      const Lf = (mod as unknown as { default?: L }).default ?? (mod as unknown as L)
      if (cancelled || !el.current || map.current) return
      lib.current = Lf
      map.current = Lf.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: true }).setView([52.4797, -1.8925], 12)
      layer.current = Lf.layerGroup().addTo(map.current)
      setReady(true)
      // The map may start hidden (mobile list view); fix its size and framing whenever it becomes visible.
      let wasEmpty = el.current.clientWidth === 0
      const ro = new ResizeObserver(() => {
        if (!map.current || !el.current) return
        const empty = el.current.clientWidth === 0
        map.current.invalidateSize()
        if (wasEmpty && !empty && lastPts.current.length) map.current.fitBounds(Lf.latLngBounds(lastPts.current).pad(0.15), { maxZoom: 14 })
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
  }, [])

  // Theme-aware tiles, with a visible message if they fail to load.
  useEffect(() => {
    const Lf = lib.current
    if (!ready || !Lf || !map.current) return
    tiles.current?.remove()
    let errors = 0
    tiles.current = Lf.tileLayer(dark ? TILES.dark : TILES.light, { attribution: ATTRIBUTION, maxZoom: 19, className: dark ? 'tiles-dark' : 'tiles-light' })
      .on('tileerror', () => {
        errors++
        if (errors > 3) setTileError(true)
      })
      .on('tileload', () => setTileError(false))
      .addTo(map.current)
  }, [ready, dark])

  // Markers follow the filtered results.
  useEffect(() => {
    const Lf = lib.current
    if (!ready || !Lf || !map.current || !layer.current) return
    layer.current.clearLayers()
    markers.current.clear()
    const pts: [number, number][] = []
    for (const c of cards) {
      if (c.lat === null || c.lng === null) continue
      const isActive = c.slug === active
      const isPicked = picked.includes(c.slug)
      const icon = Lf.divIcon({
        className: '',
        html: `<div class="tt-marker${isActive ? ' active' : ''}" style="width:30px;height:30px;background:${markerColor(c, isActive)}${isPicked ? ';box-shadow:0 0 0 3px #fff' : ''}"><span>${isPicked ? '✓' : markerLabel(c)}</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [4, 30],
      })
      const m = Lf.marker([c.lat, c.lng], { icon, title: c.name, keyboard: true, riseOnHover: true, zIndexOffset: isActive ? 1000 : 0 })
        .on('click', () => selectRef.current(c.slug))
        .bindTooltip(`${escapeHtml(c.name)}${c.tonight ? '' : c.listing === 'directory' ? ' · timetable unknown' : ''}`, { direction: 'top', offset: [10, -28] })
      m.addTo(layer.current)
      markers.current.set(c.slug, m)
      pts.push([c.lat, c.lng])
    }
    if (origin) {
      Lf.circleMarker([origin.lat, origin.lng], { radius: 8, color: '#fffdf9', weight: 3, fillColor: '#3b82f6', fillOpacity: 1 })
        // The label can come from the page address (?place=), and Leaflet renders tooltips as HTML.
        .bindTooltip(escapeHtml(origin.label ?? 'You'), { direction: 'top' })
        .addTo(layer.current)
      pts.push([origin.lat, origin.lng])
    }
    lastPts.current = pts
    if (pts.length && el.current && el.current.clientWidth > 0) map.current.fitBounds(Lf.latLngBounds(pts).pad(0.15), { maxZoom: 14, animate: true })
  }, [ready, cards, origin?.lat, origin?.lng])

  // Highlight and pan to the selected masjid without refitting everything.
  useEffect(() => {
    for (const [slug, m] of markers.current) {
      const node = m.getElement()?.querySelector('.tt-marker') as HTMLElement | null
      if (!node) continue
      const c = cards.find((x) => x.slug === slug)
      node.classList.toggle('active', slug === active)
      if (c) node.style.background = markerColor(c, slug === active)
      const isPicked = picked.includes(slug)
      node.style.boxShadow = isPicked ? '0 0 0 3px #fff' : ''
      const label = node.querySelector('span')
      if (label && c) label.textContent = isPicked ? '✓' : markerLabel(c)
      m.setZIndexOffset(slug === active ? 1000 : isPicked ? 500 : 0)
    }
    const m = active ? markers.current.get(active) : null
    if (m && map.current && !map.current.getBounds().pad(-0.2).contains(m.getLatLng())) map.current.panTo(m.getLatLng())
  }, [active, cards, picked.join(',')])

  return (
    <div className={className} style={{ position: 'relative' }}>
      <div ref={el} className="h-full w-full" role="application" aria-label="Map of masajid. The list of results has the same information." />
      {!ready && <div className="absolute inset-0 flex items-center justify-center bg-stone-100 text-sm text-stone-500">Loading map…</div>}
      {tileError && (
        <div className="absolute top-3 right-3 left-14 z-[500] rounded-xl bg-surface/95 px-3 py-2 text-xs text-stone-700 shadow">
          Map tiles could not load. Masajid are still positioned correctly, and the list has everything.
        </div>
      )}
    </div>
  )
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
