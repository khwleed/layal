// Geography helpers (client-safe).

export type LatLng = { lat: number; lng: number }

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const kmToMiles = (km: number) => km * 0.621371

export function formatDistance(km: number | null | undefined): string {
  if (km == null) return ''
  const mi = kmToMiles(km)
  return mi < 0.1 ? 'Under 0.1 mi' : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`
}

/** A bounding box that contains every point within `km` of the centre (for a cheap SQL pre-filter). */
export function boundingBox(c: LatLng, km: number) {
  const dLat = km / 111.32
  const dLng = km / (111.32 * Math.max(0.01, Math.cos((c.lat * Math.PI) / 180)))
  return { minLat: c.lat - dLat, maxLat: c.lat + dLat, minLng: c.lng - dLng, maxLng: c.lng + dLng }
}

/** Points within `km` of the centre, nearest first, each with its distance. */
export function withinRadius<T extends { lat: number | null; lng: number | null }>(items: T[], c: LatLng, km: number) {
  return items
    .filter((i) => i.lat !== null && i.lng !== null)
    .map((i) => ({ item: i, km: distanceKm(c, { lat: i.lat!, lng: i.lng! }) }))
    .filter((x) => x.km <= km)
    .sort((a, b) => a.km - b.km)
}

/** UK postcode (full or outward code only). */
export const UK_POSTCODE = /^([A-Z]{1,2}\d[A-Z\d]?)(\s*\d[A-Z]{2})?$/i

/** A few UK cities for offline place search, so search still works if the postcode service is unreachable. */
export const PLACES: (LatLng & { name: string })[] = [
  { name: 'Birmingham', lat: 52.4797, lng: -1.8925 },
  { name: 'London', lat: 51.5072, lng: -0.1276 },
  { name: 'Manchester', lat: 53.4808, lng: -2.2426 },
  { name: 'Leicester', lat: 52.6369, lng: -1.1398 },
  { name: 'Bradford', lat: 53.795, lng: -1.7594 },
  { name: 'Leeds', lat: 53.8008, lng: -1.5491 },
  { name: 'Sheffield', lat: 53.3811, lng: -1.4701 },
  { name: 'Glasgow', lat: 55.8642, lng: -4.2518 },
  { name: 'Cardiff', lat: 51.4816, lng: -3.1791 },
  { name: 'Luton', lat: 51.8787, lng: -0.42 },
  { name: 'Blackburn', lat: 53.748, lng: -2.4823 },
  { name: 'Coventry', lat: 52.4068, lng: -1.5197 },
  { name: 'Nottingham', lat: 52.9548, lng: -1.1581 },
  { name: 'Bristol', lat: 51.4545, lng: -2.5879 },
  { name: 'Small Heath', lat: 52.4705, lng: -1.86 },
  { name: 'Sparkhill', lat: 52.4545, lng: -1.8622 },
  { name: 'Edgbaston', lat: 52.4627, lng: -1.9202 },
  { name: 'Selly Oak', lat: 52.4388, lng: -1.9369 },
  { name: 'Handsworth', lat: 52.5075, lng: -1.9254 },
  { name: 'Moseley', lat: 52.4459, lng: -1.8862 },
]

export function findPlace(q: string) {
  const s = q.trim().toLowerCase()
  if (!s) return undefined
  return PLACES.find((p) => p.name.toLowerCase() === s) ?? PLACES.find((p) => p.name.toLowerCase().startsWith(s))
}
