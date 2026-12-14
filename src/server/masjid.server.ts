import { estimatedRakaat, lastYearFor, lastYearSisters } from '../lib/lastyear'
import { db } from './db.server'
import { currentUser, demoEnabled, guestFollows, isDemoUser, roleIn } from './auth.server'
import { nightOn, todayIn } from '../lib/dates'
import type { Announcement, AttendanceBasis, Change, MasjidInfo, MasjidView, NightRow, Tri } from '../lib/types'
import { DEMO_TODAY, PUBLIC_DEMO_SLUG } from '../lib/demo'
import { TOTAL_AYAHS } from '../lib/quran'
import { MAX_NIGHTS } from '../lib/schedule'

type MasjidRow = {
  id: number
  slug: string
  name: string
  city: string
  address: string
  timezone: string
  taraweeh_time: string
  rakaat: number
  witr: number
  ramadan_year: number
  first_night_date: string
  preset: string
  snap: string
  start_ayah: number
  lat: number | null
  lng: number | null
  postcode: string
  start_time: string
  duration_min: number | null
  sisters: string
  sisters_note: string
  wheelchair: string
  parking: string
  capacity: number | null
  typical_attendance: number | null
  attendance_basis: string
  attendance_note: string
  attendance_updated_at: string | null
  website: string
  affiliation: string
  listing: string
  verification: string
  verified_at: string | null
  info_updated_at: string | null
  schedule_updated_at: string | null
  is_demo: number
  sandbox_user: number | null
  source_ref?: string | null
  source?: string
}

const toInfo = (r: MasjidRow): MasjidInfo => withLastYear({
  id: r.id,
  slug: r.slug,
  name: r.name,
  city: r.city,
  address: r.address,
  timezone: r.timezone,
  taraweehTime: r.taraweeh_time,
  rakaat: r.rakaat,
  witr: r.witr,
  ramadanYear: r.ramadan_year,
  firstNightDate: r.first_night_date,
  preset: r.preset as MasjidInfo['preset'],
  snap: r.snap as MasjidInfo['snap'],
  startAyah: r.start_ayah,
  lat: r.lat,
  lng: r.lng,
  postcode: r.postcode,
  startTime: r.start_time,
  durationMin: r.duration_min,
  sisters: r.sisters as Tri,
  sistersNote: r.sisters_note,
  wheelchair: r.wheelchair as Tri,
  parking: r.parking as Tri,
  capacity: r.capacity,
  typicalAttendance: r.typical_attendance,
  attendanceBasis: r.attendance_basis as AttendanceBasis,
  attendanceNote: r.attendance_note,
  attendanceUpdatedAt: r.attendance_updated_at,
  website: r.website,
  affiliation: r.affiliation,
  listing: r.listing as MasjidInfo['listing'],
  verification: r.verification as MasjidInfo['verification'],
  verifiedAt: r.verified_at,
  infoUpdatedAt: r.info_updated_at,
  scheduleUpdatedAt: r.schedule_updated_at,
  isDemo: !!r.is_demo,
  sandbox: r.sandbox_user !== null,
  lastYear: lastYearFor(r.source_ref),
  rakaatEstimate: r.source === 'osm' ? estimatedRakaat(r.source_ref) : null,
})

/** An unclaimed listing with no sisters' information of its own shows what was published last year, labelled. */
function withLastYear(m: MasjidInfo): MasjidInfo {
  if (m.listing === 'directory' && m.sisters === 'unknown' && lastYearSisters(m.lastYear))
    return { ...m, sisters: 'yes', sistersNote: 'Women’s Taraweeh space listed in 2026 (see source below)' }
  return m
}

export const rowToInfo = toInfo
export type { MasjidRow }

/** "Today" for a masjid: the fixed demo date for demo masajid, the real date in its timezone otherwise. */
export function todayFor(m: Pick<MasjidInfo, 'isDemo' | 'timezone'>): string {
  return m.isDemo ? DEMO_TODAY : todayIn(m.timezone)
}

export function todayNightFor(m: MasjidInfo): number {
  return nightOn(m.firstNightDate, todayFor(m))
}

/** One visibility rule for every endpoint: private sandboxes only for their guest, demo rows only when the demo is enabled. */
export function canSee(row: { slug?: string; sandbox_user: number | null; is_demo?: number }, userId: number | undefined) {
  // Al Demo Masjid is fictional and labelled as a demo, so everyone may see and follow it while the demo is on.
  if (row.is_demo && row.slug === PUBLIC_DEMO_SLUG && row.sandbox_user === null) return demoEnabled()
  // The other simulated demo schedules (on real masajid) are only visible inside a demo session.
  if (row.is_demo && (!demoEnabled() || userId === undefined || !isDemoUser(userId))) return false
  return row.sandbox_user === null || row.sandbox_user === userId
}

export function findMasjid(slug: string): MasjidInfo {
  const row = db().prepare('SELECT * FROM masjids WHERE slug = ?').get(slug) as MasjidRow | undefined
  if (!row || !canSee(row, currentUser()?.id)) throw new Error('Masjid not found')
  return toInfo(row)
}

export function loadNights(masjidId: number): NightRow[] {
  const rows = db().prepare('SELECT * FROM nights WHERE masjid_id = ? ORDER BY n').all(masjidId) as any[]
  return rows.map((r) => ({
    n: r.n,
    plannedEnd: r.planned_end,
    actualEnd: r.actual_end,
    cancelled: !!r.cancelled,
    rakaat: r.rakaat,
    imamName: r.imam_name,
    note: r.note,
    noteAuthor: r.note_author,
    noteUpdatedAt: r.note_updated_at,
  }))
}

export function loadView(slug: string): MasjidView {
  const masjid = findMasjid(slug)
  const user = currentUser()
  const announcements = db()
    .prepare('SELECT id, body, author, created_at AS createdAt FROM announcements WHERE masjid_id = ? ORDER BY id DESC LIMIT 10')
    .all(masjid.id) as Announcement[]
  const updates = (
    db()
      .prepare(
        'SELECT id, author, summary, public, created_at AS createdAt FROM changes WHERE masjid_id = ? AND public = 1 ORDER BY id DESC LIMIT 5',
      )
      .all(masjid.id) as any[]
  ).map((c) => ({ ...c, public: !!c.public })) as Change[]
  return {
    masjid,
    nights: loadNights(masjid.id),
    announcements,
    updates,
    todayNight: todayNightFor(masjid),
    viewer: {
      signedIn: !!user,
      role: user ? roleIn(masjid.id, user.id) : null,
      following: user
        ? !!db().prepare('SELECT 1 FROM follows WHERE user_id = ? AND masjid_id = ?').get(user.id, masjid.id)
        : guestFollows().includes(masjid.slug),
      ...attendanceFor(user?.id, masjid.id),
    },
  }
}

export function logChange(masjidId: number, author: string, summary: string, isPublic = false) {
  db().prepare('INSERT INTO changes (masjid_id, author, summary, public) VALUES (?, ?, ?, ?)').run(masjidId, author, summary, isPublic ? 1 : 0)
}

export type PlannedEnds = { n: number; plannedEnd: number | null }[]

/** Validate and store planned ends for nights. Unlisted nights are left as they are. */
export function savePlannedEnds(masjidId: number, plan: PlannedEnds) {
  const stmt = db().prepare(
    `INSERT INTO nights (masjid_id, n, planned_end) VALUES (?, ?, ?)
     ON CONFLICT (masjid_id, n) DO UPDATE SET planned_end = excluded.planned_end`,
  )
  const tx = db().transaction(() => {
    for (const { n, plannedEnd } of plan) {
      if (!Number.isInteger(n) || n < 1 || n > MAX_NIGHTS) throw new Error(`Invalid night ${n}`)
      if (plannedEnd !== null && (!Number.isInteger(plannedEnd) || plannedEnd < 1 || plannedEnd > TOTAL_AYAHS))
        throw new Error(`Invalid ayah for night ${n}`)
      stmt.run(masjidId, n, plannedEnd)
    }
    touchSchedule(masjidId)
  })
  tx()
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 40) || 'masjid'
  let slug = base
  for (let i = 2; db().prepare('SELECT 1 FROM masjids WHERE slug = ?').get(slug); i++) slug = `${base}-${i}`
  return slug
}

function attendanceFor(userId: number | undefined, masjidId: number) {
  if (!userId) return { attended: [], partial: {}, partialExact: {} }
  const rows = db().prepare('SELECT n, heard_end, heard_exact FROM attendance WHERE user_id = ? AND masjid_id = ? ORDER BY n').all(userId, masjidId) as {
    n: number
    heard_end: number | null
    heard_exact: number
  }[]
  const partial: Record<number, number> = {}
  const partialExact: Record<number, boolean> = {}
  for (const r of rows)
    if (r.heard_end !== null) {
      partial[r.n] = r.heard_end
      partialExact[r.n] = !!r.heard_exact
    }
  return { attended: rows.map((r) => r.n), partial, partialExact }
}

export function touchSchedule(masjidId: number) {
  db().prepare("UPDATE masjids SET schedule_updated_at = datetime('now') WHERE id = ?").run(masjidId)
}
