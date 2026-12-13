import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { currentUser } from '../server/auth.server'
import { db } from '../server/db.server'
import { loadNights, rowToInfo, todayFor, type MasjidRow } from '../server/masjid.server'
import { nightDate, nightOn } from '../lib/dates'
import { distanceKm } from '../lib/geo'
import { TOTAL_AYAHS, pagesIn } from '../lib/quran'
import { MAX_NIGHTS, resolve } from '../lib/schedule'
import { toNights } from '../lib/view'
import { buildCoverage, heardRanges, unheardIn, type AttendedNight, type MasjidSchedule } from '../lib/coverage'
import type { MasjidInfo } from '../lib/types'

export type DiscoverCard = {
  slug: string
  name: string
  area: string
  postcode: string
  lat: number | null
  lng: number | null
  distanceKm: number | null
  startTime: string
  taraweehTime: string
  finishTime: string | null
  rakaat: number
  witr: number
  todayNight: number
  tonight: { start: number; end: number; confirmed: boolean; pages: number } | null
  tonightCancelled: boolean
  /** Average pages per night over the remaining plan. */
  pace: number | null
  khatmNight: number | null
  khatmDate: string | null
  capacity: number | null
  typicalAttendance: number | null
  attendanceBasis: MasjidInfo['attendanceBasis']
  sisters: MasjidInfo['sisters']
  wheelchair: MasjidInfo['wheelchair']
  parking: MasjidInfo['parking']
  verification: MasjidInfo['verification']
  listing: MasjidInfo['listing']
  infoUpdatedAt: string | null
  scheduleUpdatedAt: string | null
  isDemo: boolean
  sandbox: boolean
  /** First night from tonight onwards that recites part of the searched portion. */
  portionMatch: { n: number; date: string; start: number; end: number; tonight: boolean } | null
  /** Verses in tonight's recitation the signed-in person hasn't heard yet. */
  unheardTonight: number | null
}

const addMinutes = (hhmm: string, mins: number) => {
  const [h, m] = hhmm.split(':').map(Number)
  const t = (h * 60 + m + mins) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** Masajid visible to this viewer: everyone sees shared rows; a guest's private copy replaces its original. */
export function visibleMasjidRows(userId: number | undefined): MasjidRow[] {
  return db()
    .prepare(
      `SELECT * FROM masjids m
       WHERE (m.sandbox_user IS NULL OR m.sandbox_user = ?)
         AND m.id NOT IN (SELECT sandbox_of FROM masjids WHERE sandbox_user = ? AND sandbox_of IS NOT NULL)`,
    )
    .all(userId ?? -1, userId ?? -1) as MasjidRow[]
}

export function buildCard(info: MasjidInfo, origin: { lat: number; lng: number } | null, portion: { start: number; end: number } | null): DiscoverCard & { schedule: MasjidSchedule } {
  const nights = toNights(loadNights(info.id))
  const r = resolve(nights, info.startAyah)
  const todayNight = nightOn(info.firstNightDate, todayFor(info))
  const participating = info.listing === 'participating'
  const tn = participating && todayNight >= 1 && todayNight <= MAX_NIGHTS ? r[todayNight - 1] : null
  const khatm = participating ? (r.find((x) => x.end === TOTAL_AYAHS)?.n ?? null) : null
  const remaining = r.filter((x) => x.n >= Math.max(1, todayNight) && x.end !== null)
  const pace = participating && remaining.length ? remaining.reduce((t, x) => t + x.pages, 0) / remaining.length : null
  let portionMatch: DiscoverCard['portionMatch'] = null
  if (portion && participating)
    for (const x of r) {
      if (x.n < Math.max(1, todayNight) || x.end === null) continue
      const s = Math.max(x.start, portion.start)
      const e = Math.min(x.end, portion.end)
      if (e >= s) {
        portionMatch = { n: x.n, date: nightDate(info.firstNightDate, x.n), start: s, end: e, tonight: x.n === todayNight }
        break
      }
    }
  return {
    slug: info.slug,
    name: info.name,
    area: info.address,
    postcode: info.postcode,
    lat: info.lat,
    lng: info.lng,
    distanceKm: origin && info.lat !== null && info.lng !== null ? distanceKm(origin, { lat: info.lat, lng: info.lng }) : null,
    startTime: info.startTime,
    taraweehTime: info.taraweehTime,
    finishTime: info.startTime && info.durationMin ? addMinutes(info.startTime, info.durationMin) : null,
    rakaat: info.rakaat,
    witr: info.witr,
    todayNight,
    tonight: tn && tn.end !== null ? { start: tn.start, end: tn.end, confirmed: tn.actualEnd !== null, pages: pagesIn(tn.start, tn.end) } : null,
    tonightCancelled: !!tn?.cancelled,
    pace,
    khatmNight: khatm,
    khatmDate: khatm ? nightDate(info.firstNightDate, khatm) : null,
    capacity: info.capacity,
    typicalAttendance: info.typicalAttendance,
    attendanceBasis: info.attendanceBasis,
    sisters: info.sisters,
    wheelchair: info.wheelchair,
    parking: info.parking,
    verification: info.verification,
    listing: info.listing,
    infoUpdatedAt: info.infoUpdatedAt,
    scheduleUpdatedAt: info.scheduleUpdatedAt,
    isDemo: info.isDemo,
    sandbox: info.sandbox,
    portionMatch,
    unheardTonight: null,
    schedule: { slug: info.slug, nights, startAyah: info.startAyah, todayNight },
  }
}

/** Heard ranges for a user across every masjid they attended (schedules loaded as needed). */
export function userHeard(userId: number, schedules: Map<string, MasjidSchedule>) {
  const rows = db()
    .prepare('SELECT m.slug, a.n, a.heard_end FROM attendance a JOIN masjids m ON m.id = a.masjid_id WHERE a.user_id = ? ORDER BY a.n')
    .all(userId) as { slug: string; n: number; heard_end: number | null }[]
  for (const row of rows)
    if (!schedules.has(row.slug)) {
      const m = db().prepare('SELECT * FROM masjids WHERE slug = ?').get(row.slug) as MasjidRow
      const info = rowToInfo(m)
      schedules.set(row.slug, { slug: info.slug, nights: toNights(loadNights(info.id)), startAyah: info.startAyah, todayNight: nightOn(info.firstNightDate, todayFor(info)) })
    }
  const attended: AttendedNight[] = rows.map((r) => ({ masjid: r.slug, n: r.n, heardEnd: r.heard_end }))
  return heardRanges(attended, [...schedules.values()])
}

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
    heard,
    read,
    saved,
    upcoming,
    masjidNames: names,
    followed: followedCards.map(({ schedule: _s, ...c }) => c),
  }
})
