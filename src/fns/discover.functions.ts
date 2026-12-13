import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { currentUser } from '../server/auth.server'
import { db } from '../server/db.server'
import { rowToInfo, type MasjidRow } from '../server/masjid.server'
import { buildCard, userHeard, visibleMasjidRows } from '../server/discover.server'
import { loadPrefs } from '../server/prefs.server'
import { TOTAL_AYAHS } from '../lib/quran'
import { resolve } from '../lib/schedule'
import { buildCoverage, unheardIn, type MasjidSchedule } from '../lib/coverage'
export type { DiscoverCard } from '../lib/types'

export const discover = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
      q: z.string().max(100).optional(),
      portion: z.object({ start: z.number().int().min(1).max(TOTAL_AYAHS), end: z.number().int().min(1).max(TOTAL_AYAHS) }).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { ensureDemo } = await import('../server/demo.server')
    ensureDemo()
    const user = currentUser()
    const origin = data.lat !== undefined && data.lng !== undefined ? { lat: data.lat, lng: data.lng } : null
    const q = data.q?.trim().toLowerCase() ?? ''
    const rows = visibleMasjidRows(user?.id).filter(
      (r) => !q || r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.address.toLowerCase().includes(q) || r.postcode.toLowerCase().startsWith(q),
    )
    const cards = rows.map((r) => buildCard(rowToInfo(r), origin, data.portion ?? null))
    if (user) {
      const schedules = new Map(cards.map((c) => [c.slug, c.schedule]))
      const heard = userHeard(user.id, schedules)
      if (heard.length) {
        const cov = buildCoverage({ heard, read: [], upcoming: [] })
        for (const c of cards) if (c.tonight) c.unheardTonight = unheardIn(cov, c.tonight)
      }
    }
    cards.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name))
    return {
      cards: cards.map(({ schedule: _s, ...c }) => c),
      signedIn: !!user,
    }
  })

/** Everything the "My Quran" page needs. Coverage is computed in the browser from these ranges. */
export const getJourney = createServerFn({ method: 'GET' }).handler(async () => {
  const user = currentUser()
  if (!user) return null
  const schedules = new Map<string, MasjidSchedule>()
  const heard = userHeard(user.id, schedules)
  const followed = db().prepare('SELECT m.* FROM follows f JOIN masjids m ON m.id = f.masjid_id WHERE f.user_id = ?').all(user.id) as MasjidRow[]
  const followedCards = followed.map((r) => buildCard(rowToInfo(r), null, null))
  const names = Object.fromEntries(
    (db().prepare('SELECT DISTINCT m.slug, m.name FROM attendance a JOIN masjids m ON m.id = a.masjid_id WHERE a.user_id = ?').all(user.id) as { slug: string; name: string }[]).map((r) => [r.slug, r.name]),
  )
  for (const c of followedCards) names[c.slug] = c.name
  const read = db().prepare('SELECT id, start_ayah AS start, end_ayah AS end, created_at AS createdAt FROM reading_log WHERE user_id = ? ORDER BY id').all(user.id) as {
    id: number
    start: number
    end: number
    createdAt: string
  }[]
  const saved = db().prepare('SELECT id, start_ayah AS start, end_ayah AS end, label, created_at AS createdAt FROM saved_portions WHERE user_id = ? ORDER BY id DESC').all(user.id) as {
    id: number
    start: number
    end: number
    label: string
    createdAt: string
  }[]
  const upcoming: { start: number; end: number }[] = []
  for (const c of followedCards)
    for (const x of resolve(c.schedule.nights, c.schedule.startAyah))
      if (x.n >= c.todayNight && x.end !== null && x.actualEnd === null && !x.cancelled) upcoming.push({ start: x.start, end: x.end })
  return {
    user: { name: user.name },
    prefs: loadPrefs(user.id),
    heard,
    read,
    saved,
    upcoming,
    masjidNames: names,
    followed: followedCards.map(({ schedule: _s, ...c }) => c),
  }
})
