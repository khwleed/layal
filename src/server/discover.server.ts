import { lastYearRakaat } from '../lib/lastyear'
import { currentUser, isDemoUser } from './auth.server'
import { db } from './db.server'
import { canSee, loadNights, rowToInfo, todayFor, type MasjidRow } from './masjid.server'
import { nightDate, nightOn } from '../lib/dates'
import { distanceKm } from '../lib/geo'
import { TOTAL_AYAHS, pagesIn } from '../lib/quran'
import { MAX_NIGHTS, resolve } from '../lib/schedule'
import { toNights } from '../lib/view'
import { heardRanges, type AttendedNight, type MasjidSchedule } from '../lib/coverage'
import type { DiscoverCard, MasjidInfo } from '../lib/types'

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
         AND m.id NOT IN (SELECT sandbox_of FROM masjids WHERE sandbox_user = ? AND sandbox_of IS NOT NULL)
         -- In a demo session, the demo row replaces the plain OpenStreetMap listing of the same masjid.
         AND NOT (? AND m.source = 'osm' AND m.source_ref IN (SELECT source_ref FROM masjids WHERE is_demo = 1 AND source_ref IS NOT NULL))`,
    )
    .all(userId ?? -1, userId ?? -1, userId !== undefined && isDemoUser(userId) ? 1 : 0)
    .filter((r) => canSee(r as MasjidRow, userId)) as MasjidRow[]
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
    durationMin: info.durationMin,
    rakaat: info.rakaat,
    rakaatLastYear: lastYearRakaat(info.lastYear),
    rakaatEstimate: info.listing === 'directory' && !lastYearRakaat(info.lastYear) ? (info.rakaatEstimate ?? null) : null,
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
    .prepare('SELECT m.slug, a.n, a.heard_end, a.heard_exact, a.snap_start, a.snap_end FROM attendance a JOIN masjids m ON m.id = a.masjid_id WHERE a.user_id = ? ORDER BY a.n')
    .all(userId) as { slug: string; n: number; heard_end: number | null; heard_exact: number; snap_start: number | null; snap_end: number | null }[]
  for (const row of rows)
    if (!schedules.has(row.slug)) {
      const m = db().prepare('SELECT * FROM masjids WHERE slug = ?').get(row.slug) as MasjidRow
      const info = rowToInfo(m)
      schedules.set(row.slug, { slug: info.slug, nights: toNights(loadNights(info.id)), startAyah: info.startAyah, todayNight: nightOn(info.firstNightDate, todayFor(info)) })
    }
  const attended: AttendedNight[] = rows.map((r) => ({
    masjid: r.slug,
    n: r.n,
    heardEnd: r.heard_end,
    heardExact: !!r.heard_exact,
    snapshot: r.snap_start !== null && r.snap_end !== null ? { start: r.snap_start, end: r.snap_end } : null,
  }))
  return heardRanges(attended, [...schedules.values()])
}


/** The last ayah of every range the person has heard at Taraweeh, for saving their furthest position to Quran ID. */
export function userHeardEnds(userId: number): number[] {
  return userHeard(userId, new Map()).map((h) => h.end)
}
