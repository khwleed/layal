// Regenerate listings/london-masajid.json from OpenStreetMap (ODbL): Muslim places of worship within 8 km of UCL.
// Run: npm run fetch:london
import { mkdirSync, writeFileSync } from 'node:fs'

const query = '[out:json][timeout:60];(nwr["amenity"="place_of_worship"]["religion"="muslim"](around:8000,51.5246,-0.1340););out center tags;'
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'TaraweehTracker/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: 'data=' + encodeURIComponent(query),
})
if (!res.ok) throw new Error(`Overpass ${res.status}`)
const { elements } = await res.json()
const seen = new Set()
const out = []
for (const e of elements) {
  const t = e.tags ?? {}
  const lat = e.lat ?? e.center?.lat
  const lng = e.lon ?? e.center?.lon
  const osm = `${e.type}/${e.id}`
  if (!t.name || lat == null || lng == null || seen.has(osm)) continue
  seen.add(osm)
  const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ')
  out.push({
    osm,
    name: t.name,
    address: [street, t['addr:city']].filter(Boolean).join(', '),
    postcode: t['addr:postcode'] ?? '',
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    website: t.website ?? t['contact:website'] ?? '',
  })
}
out.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.osm.localeCompare(b.osm))
mkdirSync('listings', { recursive: true })
writeFileSync('listings/london-masajid.json', JSON.stringify(out, null, 1))
console.log(`Wrote ${out.length} listings to listings/london-masajid.json`)
