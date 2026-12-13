import { db } from './db.server'
import type { Prefs } from '../lib/prefs'

type Row = {
  pref_area: string
  pref_lat: number | null
  pref_lng: number | null
  pref_radius_km: number | null
  pref_rakaat: string
  pref_sisters: number
  pref_wheelchair: number
  pref_max_minutes: number | null
}

/** Only the signed-in person's own preferences are ever read. */
export function loadPrefs(userId: number): Prefs {
  const r = db()
    .prepare('SELECT pref_area, pref_lat, pref_lng, pref_radius_km, pref_rakaat, pref_sisters, pref_wheelchair, pref_max_minutes FROM users WHERE id = ?')
    .get(userId) as Row | undefined
  if (!r) throw new Error('Account not found')
  return {
    area: r.pref_area,
    lat: r.pref_lat,
    lng: r.pref_lng,
    radiusKm: r.pref_radius_km,
    rakaat: ['8', '10', '20'].includes(r.pref_rakaat) ? (r.pref_rakaat as '8' | '10' | '20') : 'any',
    sisters: !!r.pref_sisters,
    wheelchair: !!r.pref_wheelchair,
    maxMinutes: r.pref_max_minutes,
  }
}

export function storePrefs(userId: number, p: Prefs) {
  db()
    .prepare(
      `UPDATE users SET pref_area = ?, pref_lat = ?, pref_lng = ?, pref_radius_km = ?, pref_rakaat = ?, pref_sisters = ?, pref_wheelchair = ?, pref_max_minutes = ? WHERE id = ?`,
    )
    .run(p.area, p.lat, p.lng, p.radiusKm, p.rakaat, p.sisters ? 1 : 0, p.wheelchair ? 1 : 0, p.maxMinutes, userId)
}
