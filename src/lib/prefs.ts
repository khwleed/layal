/** A person's practical circumstances, used to filter masajid before ranking them by Quran coverage. */
export type Prefs = {
  area: string
  lat: number | null
  lng: number | null
  radiusKm: number | null
  rakaat: 'any' | '8' | '10' | '20'
  sisters: boolean
  wheelchair: boolean
  maxMinutes: number | null
}

export const NO_PREFS: Prefs = { area: '', lat: null, lng: null, radiusKm: null, rakaat: 'any', sisters: false, wheelchair: false, maxMinutes: null }

/** Round a location to about 1 km before storing it, so a home address is never kept. */
export const roundCoord = (x: number) => Math.round(x * 100) / 100

type Practical = {
  distanceKm: number | null
  rakaat: number
  sisters: 'yes' | 'no' | 'unknown'
  wheelchair: 'yes' | 'no' | 'unknown'
  durationMin: number | null
}

/**
 * Whether a masjid fits someone's circumstances, and if not, why. Unknown facilities do not pass a requirement
 * (we never assume a facility exists), but the reason says it is unknown rather than missing.
 */
export function fits(m: Practical, p: Prefs): { ok: boolean; reasons: string[] } {
  const reasons: string[] = []
  if (p.radiusKm !== null && p.lat !== null && (m.distanceKm === null || m.distanceKm > p.radiusKm)) reasons.push('Further than your travel radius')
  if (p.rakaat !== 'any' && String(m.rakaat) !== p.rakaat) reasons.push(`Prays ${m.rakaat} rakaat`)
  if (p.sisters && m.sisters !== 'yes') reasons.push(m.sisters === 'unknown' ? 'Sisters’ facilities unknown' : 'No sisters’ facilities')
  if (p.wheelchair && m.wheelchair !== 'yes') reasons.push(m.wheelchair === 'unknown' ? 'Step-free access unknown' : 'No step-free access')
  if (p.maxMinutes !== null && (m.durationMin === null || m.durationMin > p.maxMinutes)) reasons.push(m.durationMin === null ? 'Length unknown' : `Usually about ${m.durationMin} min`)
  return { ok: reasons.length === 0, reasons }
}
