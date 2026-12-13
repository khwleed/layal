import { interpret } from './search'

/** Resolve a UK postcode (via postcodes.io, in the browser) or a known town to an approximate location. */
export async function lookupArea(q: string): Promise<{ name: string; lat: number; lng: number } | null> {
  const i = interpret(q)
  if (i.kind === 'place') return { name: i.name, lat: i.lat, lng: i.lng }
  if (i.kind !== 'postcode') return null
  const pc = i.postcode
  const full = pc.length > 4
  try {
    const res = await fetch(`https://api.postcodes.io/${full ? 'postcodes' : 'outcodes'}/${encodeURIComponent(pc)}`)
    if (!res.ok) return null
    const j = (await res.json()) as { result: { latitude: number; longitude: number } }
    // Keep only the outward code as the label, never a full home postcode.
    return { name: full ? pc.slice(0, -3).trim() : pc, lat: j.result.latitude, lng: j.result.longitude }
  } catch {
    return null
  }
}
