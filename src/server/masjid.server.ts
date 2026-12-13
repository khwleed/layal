import { db } from './db.server'
import { currentUser, guestFollows, roleIn } from './auth.server'
import { nightOn, todayIn } from '../lib/dates'
import type { Announcement, Change, MasjidInfo, MasjidView, NightRow } from '../lib/types'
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
}

const toInfo = (r: MasjidRow): MasjidInfo => ({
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
})

export function findMasjid(slug: string): MasjidInfo {
  const row = db().prepare('SELECT * FROM masjids WHERE slug = ?').get(slug) as MasjidRow | undefined
  if (!row) throw new Error('Masjid not found')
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
    todayNight: nightOn(masjid.firstNightDate, todayIn(masjid.timezone)),
    viewer: {
      signedIn: !!user,
      role: user ? roleIn(masjid.id, user.id) : null,
      following: user
        ? !!db().prepare('SELECT 1 FROM follows WHERE user_id = ? AND masjid_id = ?').get(user.id, masjid.id)
        : guestFollows().includes(masjid.slug),
      attended: user
        ? (db().prepare('SELECT n FROM attendance WHERE user_id = ? AND masjid_id = ? ORDER BY n').all(user.id, masjid.id) as { n: number }[]).map(
            (r) => r.n,
          )
        : [],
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
