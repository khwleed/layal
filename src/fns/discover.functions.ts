import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { currentUser, guestFollows } from '../server/auth.server'
import { db } from '../server/db.server'
import { rowToInfo, type MasjidRow } from '../server/masjid.server'
import { buildCard, userHeard, visibleMasjidRows } from '../server/discover.server'
import { loadPrefs } from '../server/prefs.server'
import { demoEnabled } from '../server/auth.server'
import { DEFAULT_AREA, DEMO_AREA, PUBLIC_DEMO_SLUG } from '../lib/demo'
import { nightDate } from '../lib/dates'
import { distanceKm } from '../lib/geo'
import { tally } from '../lib/coverage'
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
    const { ensureDirectory } = await import('../server/directory.server')
    ensureDirectory()
    const user = currentUser()
    // Origin: what the person searched for, else their saved area, else the simulated demo area (demo only).
    let origin: { lat: number; lng: number } | null = data.lat !== undefined && data.lng !== undefined ? { lat: data.lat, lng: data.lng } : null
    let originLabel: string | null = null
    if (!origin && user) {
      const p = loadPrefs(user.id)
      if (p.lat !== null && p.lng !== null) {
        origin = { lat: p.lat, lng: p.lng }
        originLabel = p.area || 'Your area'
      }
    }
    const demoOn = demoEnabled()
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
    // Inside a demo session (simulated schedules on real masajid), measure from the pinned demo area.
    if (!origin && demoOn && cards.some((c) => c.isDemo && c.slug !== PUBLIC_DEMO_SLUG)) {
      origin = { lat: DEMO_AREA.lat, lng: DEMO_AREA.lng }
      originLabel = DEMO_AREA.name
      for (const c of cards) c.distanceKm = c.lat !== null && c.lng !== null ? distanceKm(origin, { lat: c.lat, lng: c.lng }) : null
      cards.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name))
    }
    if (!origin && cards.length) {
      // No search and no saved area: measure from central London until the person shares a location.
      origin = { lat: DEFAULT_AREA.lat, lng: DEFAULT_AREA.lng }
      originLabel = DEFAULT_AREA.name
      for (const c of cards) c.distanceKm = c.lat !== null && c.lng !== null ? distanceKm(origin, { lat: c.lat, lng: c.lng }) : null
      cards.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name))
    }
    return {
      cards: cards.map(({ schedule: _s, ...c }) => c),
      signedIn: !!user,
      origin: origin ? { ...origin, label: originLabel } : null,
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

/**
 * The masajid someone follows, for the "My Masjid" page: from their account, or from the guest cookie for people who
 * follow without an account (in the order they followed them).
 */
export const getMyMasjids = createServerFn({ method: 'GET' }).handler(async () => {
  const user = currentUser()
  const rows = visibleMasjidRows(user?.id)
  let followed: MasjidRow[]
  if (user) {
    const ids = new Set((db().prepare('SELECT masjid_id FROM follows WHERE user_id = ?').all(user.id) as { masjid_id: number }[]).map((r) => r.masjid_id))
    followed = rows.filter((r) => ids.has(r.id))
  } else {
    const bySlug = new Map(rows.map((r) => [r.slug, r]))
    followed = guestFollows().flatMap((slug) => bySlug.get(slug) ?? [])
  }
  return {
    signedIn: !!user,
    followed: followed.map((r) => {
      const { schedule: _s, ...card } = buildCard(rowToInfo(r), null, null)
      return card
    }),
  }
})

/**
 * The personal "tonight" panel: where the person usually prays, what will be recited, whether the imam changed
 * the plan, and how their journey is going. Null for visitors and for people who follow no masjid yet.
 */
export const getHome = createServerFn({ method: 'GET' }).handler(async () => {
  const user = currentUser()
  if (!user) return null
  const followed = visibleMasjidRows(user.id).filter((r) =>
    db().prepare('SELECT 1 FROM follows WHERE user_id = ? AND masjid_id = ?').get(user.id, r.id),
  )
  if (!followed.length) return { primary: null, others: [], journey: null, name: user.name }
  // The masjid they most recently recorded attending, else the first they follow.
  const last = db()
    .prepare('SELECT masjid_id FROM attendance WHERE user_id = ? ORDER BY n DESC, created_at DESC LIMIT 1')
    .get(user.id) as { masjid_id: number } | undefined
  // A demo guest's own private masjid comes first, so the imam story and the personal story meet.
  const primaryRow = followed.find((r) => r.sandbox_user === user.id) ?? followed.find((r) => r.id === last?.masjid_id) ?? followed[0]
  const cards = followed.map((r) => buildCard(rowToInfo(r), null, null))
  const schedules = new Map(cards.map((c) => [c.slug, c.schedule]))
  const heard = userHeard(user.id, schedules)
  const read = db().prepare('SELECT start_ayah AS start, end_ayah AS end FROM reading_log WHERE user_id = ?').all(user.id) as { start: number; end: number }[]
  const cov = buildCoverage({ heard, read, upcoming: [] })
  const t = tally(cov)
  for (const c of cards) if (c.tonight) c.unheardTonight = unheardIn(cov, c.tonight)
  const primary = cards.find((c) => c.slug === primaryRow.slug)!
  const notice = db()
    .prepare(`SELECT summary, created_at AS createdAt FROM changes WHERE masjid_id = ? AND public = 1 ORDER BY id DESC LIMIT 1`)
    .get(primaryRow.id) as { summary: string; createdAt: string } | undefined
  const strip = ({ schedule: _s, ...c }: (typeof cards)[number]) => c
  return {
    name: user.name,
    primary: { ...strip(primary), notice: notice ?? null, date: primary.todayNight >= 1 ? nightDate(rowToInfo(primaryRow).firstNightDate, primary.todayNight) : null },
    others: cards.filter((c) => c.slug !== primary.slug && c.tonight).map(strip).slice(0, 3),
    journey: {
      heardPct: Math.round((t.heard / t.total) * 100),
      confirmedPct: Math.round((t.confirmed / t.total) * 100),
      readPct: Math.round((t.read / t.total) * 100),
      nights: heard.length,
      masajid: new Set(heard.map((h) => h.masjid)).size,
    },
  }
})

/**
 * The next four nights at masajid that suit the person: their followed masajid plus any within their travel radius
 * (default 25 km) of their saved area. Each option is that masjid's planned (or recorded) range on that date.
 */
export const getPlanner = createServerFn({ method: 'GET' }).handler(async () => {
  const user = currentUser()
  if (!user) return null
  const prefs = loadPrefs(user.id)
  const followedIds = new Set((db().prepare('SELECT masjid_id FROM follows WHERE user_id = ?').all(user.id) as { masjid_id: number }[]).map((r) => r.masjid_id))
  const origin = prefs.lat !== null && prefs.lng !== null ? { lat: prefs.lat, lng: prefs.lng } : null
  const radius = prefs.radiusKm ?? 25
  const rows = visibleMasjidRows(user.id).filter((r) => {
    if (r.listing !== 'participating') return false
    if (followedIds.has(r.id)) return true
    return !!origin && r.lat !== null && r.lng !== null && distanceKm(origin, { lat: r.lat, lng: r.lng }) <= radius
  })
  let today: string | null = null
  const days = new Map<string, { date: string; options: { slug: string; name: string; n: number; start: number; end: number; confirmed: boolean; startTime: string }[] }>()
  for (const r of rows) {
    const info = rowToInfo(r)
    const card = buildCard(info, null, null)
    const resolved = resolve(card.schedule.nights, info.startAyah)
    for (let k = 0; k < 4; k++) {
      const n = card.todayNight + k
      if (n < 1 || n > resolved.length) continue
      const x = resolved[n - 1]
      if (x.cancelled || x.end === null) continue
      const date = nightDate(info.firstNightDate, n)
      if (k === 0 && (!today || date < today)) today = date
      if (!days.has(date)) days.set(date, { date, options: [] })
      days.get(date)!.options.push({ slug: info.slug, name: info.name, n, start: x.start, end: x.end, confirmed: x.actualEnd !== null, startTime: info.startTime })
    }
  }
  const out = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
  for (const d of out) d.options.sort((a, b) => a.name.localeCompare(b.name))
  return { days: out, today }
})
