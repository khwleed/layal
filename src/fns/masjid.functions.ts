import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { guestFollows, isDemoUser, requireRole, requireUser, setGuestFollows } from '../server/auth.server'
import { db } from '../server/db.server'
import { findMasjid, loadView, logChange, savePlannedEnds, slugify } from '../server/masjid.server'
import { userHeardEnds, visibleMasjidRows } from '../server/discover.server'
import { currentUser } from '../server/auth.server'
import { generatePlan, MAX_NIGHTS, resolve } from '../lib/schedule'
import { toNights } from '../lib/view'
import { attendanceRecord } from '../lib/attendance'
import { syncInBackground } from '../server/quranid.server'
import { TOTAL_AYAHS } from '../lib/quran'
import type { Change, MasjidSummary } from '../lib/types'

const presetIds = ['juz-30', 'finish-29', 'finish-27', 'ruku', 'haramain', 'fast-20', 'fast-15', 'fast-10', 'custom'] as const
const snapUnits = ['ayah', 'ruku', 'page', 'quarter', 'juz', 'surah'] as const
const ayah = z.number().int().min(1).max(TOTAL_AYAHS)
const night = z.number().int().min(1).max(MAX_NIGHTS)
const plan = z.array(z.object({ n: night, plannedEnd: ayah.nullable() })).max(MAX_NIGHTS)

// ------------------------------------------------------------------------------------------
// Public
// ------------------------------------------------------------------------------------------

export const searchMasjids = createServerFn({ method: 'GET' })
  .validator(z.object({ q: z.string().max(100) }))
  .handler(async ({ data }): Promise<MasjidSummary[]> => {
    // Same visibility rule as Discover: never another guest's sandbox, never demo rows when the demo is off.
    // Creates Al Demo Masjid on first use, so it can be followed from /join like any other masjid.
    const { ensureDemo } = await import('../server/demo.server')
    ensureDemo()
    const q = data.q.trim().toLowerCase()
    return visibleMasjidRows(currentUser()?.id)
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.address.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 30)
      .map((r) => ({ slug: r.slug, name: r.name, city: r.city, ramadanYear: r.ramadan_year })) as MasjidSummary[]
  })

export const getMasjidView = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const { ensureDemo } = await import('../server/demo.server')
    ensureDemo()
    return loadView(data.slug)
  })

// ------------------------------------------------------------------------------------------
// Admin: create and configure
// ------------------------------------------------------------------------------------------

const settings = z.object({
  name: z.string().trim().min(2, 'Please enter the masjid name').max(120),
  city: z.string().trim().max(80),
  address: z.string().trim().max(200),
  timezone: z.string().max(60),
  taraweehTime: z.string().trim().max(40),
  rakaat: z.number().int().min(2).max(40),
  witr: z.number().int().min(0).max(11),
  ramadanYear: z.number().int().min(2024).max(2100),
  firstNightDate: z.iso.date(),
})

export const createMasjid = createServerFn({ method: 'POST' })
  .validator(settings.extend({ preset: z.enum(presetIds), snap: z.enum(snapUnits), plan }))
  .handler(async ({ data }) => {
    const user = requireUser()
    if (isDemoUser(user.id)) throw new Error('Demo accounts cannot create real masjid listings. Create a free account to add your masjid.')
    const slug = slugify(data.name)
    const tx = db().transaction(() => {
      const res = db()
        .prepare(
          `INSERT INTO masjids (slug, name, city, address, timezone, taraweeh_time, rakaat, witr, ramadan_year, first_night_date, preset, snap)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(slug, data.name, data.city, data.address, data.timezone, data.taraweehTime, data.rakaat, data.witr, data.ramadanYear, data.firstNightDate, data.preset, data.snap)
      const id = Number(res.lastInsertRowid)
      db().prepare(`INSERT INTO masjid_members (masjid_id, user_id, role) VALUES (?, ?, 'admin')`).run(id, user.id)
      const nights = data.plan.length
        ? data.plan
        : generatePlan({ preset: data.preset, snap: data.snap, rakaat: data.rakaat, finishNight: 30 })
      savePlannedEnds(id, Array.from({ length: MAX_NIGHTS }, (_, i) => ({ n: i + 1, plannedEnd: nights.find((x) => x.n === i + 1)?.plannedEnd ?? null })))
      logChange(id, user.name, 'Created the masjid and published the Ramadan schedule')
    })
    tx()
    return { slug }
  })

const tri = z.enum(['yes', 'no', 'unknown'])
/** Practical information: location, start time and length, facilities and congregation. */
const practical = z.object({
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  postcode: z.string().trim().max(10),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/, 'Use HH:MM'),
  durationMin: z.number().int().min(10).max(300).nullable(),
  sisters: tri,
  sistersNote: z.string().trim().max(200),
  wheelchair: tri,
  parking: tri,
  capacity: z.number().int().min(1).max(100000).nullable(),
  typicalAttendance: z.number().int().min(1).max(100000).nullable(),
  attendanceBasis: z.enum(['', 'masjid-estimate', 'headcount', 'historical']),
  attendanceNote: z.string().trim().max(200),
  website: z.union([z.literal(''), z.url('Enter the full website address, starting with https://').max(200)]),
  affiliation: z.string().trim().max(120),
})

/**
 * Saves everything on the admin "Settings & sharing" tab: the masjid's details and its practical information.
 * Both updates run in one transaction, so a rejected field never leaves the page half saved.
 */
export const updateMasjidProfile = createServerFn({ method: 'POST' })
  .validator(settings.extend(practical.shape).extend({ slug: z.string() }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id)
    if (data.typicalAttendance !== null && !data.attendanceBasis) throw new Error('Please say where the attendance figure comes from.')
    const tx = db().transaction(() => {
      db()
        .prepare(
          `UPDATE masjids SET name = ?, city = ?, address = ?, timezone = ?, taraweeh_time = ?, rakaat = ?, witr = ?, ramadan_year = ?, first_night_date = ? WHERE id = ?`,
        )
        .run(data.name, data.city, data.address, data.timezone, data.taraweehTime, data.rakaat, data.witr, data.ramadanYear, data.firstNightDate, m.id)
      db()
        .prepare(
          `UPDATE masjids SET lat = ?, lng = ?, postcode = ?, start_time = ?, duration_min = ?, sisters = ?, sisters_note = ?, wheelchair = ?, parking = ?,
             capacity = ?, typical_attendance = ?, attendance_basis = ?, attendance_note = ?,
             attendance_updated_at = CASE WHEN typical_attendance IS NOT ? THEN datetime('now') ELSE attendance_updated_at END,
             website = ?, affiliation = ?, info_updated_at = datetime('now') WHERE id = ?`,
        )
        .run(
          data.lat, data.lng, data.postcode.toUpperCase(), data.startTime, data.durationMin, data.sisters, data.sistersNote, data.wheelchair, data.parking,
          data.capacity, data.typicalAttendance, data.typicalAttendance ? data.attendanceBasis : '', data.attendanceNote, data.typicalAttendance,
          data.website, data.affiliation, m.id,
        )
      logChange(m.id, user.name, 'Updated masjid details and practical information')
    })
    tx()
    return { ok: true }
  })

/** Replace the plan for some or all nights, e.g. after choosing a new pace or editing by hand. */
export const saveSchedule = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      slug: z.string(),
      plan,
      preset: z.enum(presetIds).optional(),
      snap: z.enum(snapUnits).optional(),
      summary: z.string().max(300),
      publicNotice: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id, ['admin', 'imam'])
    const tx = db().transaction(() => {
      savePlannedEnds(m.id, data.plan)
      if (data.preset || data.snap)
        db()
          .prepare('UPDATE masjids SET preset = COALESCE(?, preset), snap = COALESCE(?, snap) WHERE id = ?')
          .run(data.preset ?? null, data.snap ?? null, m.id)
      logChange(m.id, user.name, data.summary)
      if (data.publicNotice) logChange(m.id, user.name, data.publicNotice, true)
    })
    tx()
    return { ok: true }
  })

/** Record what was actually recited on a night (or cancel it), together with any re-planned later nights. */
export const recordNight = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      slug: z.string(),
      n: night,
      actualEnd: ayah.nullable(),
      cancelled: z.boolean(),
      plan,
      summary: z.string().max(300),
      publicNotice: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id, ['admin', 'imam'])
    const tx = db().transaction(() => {
      db()
        .prepare(
          `INSERT INTO nights (masjid_id, n, actual_end, cancelled) VALUES (?, ?, ?, ?)
           ON CONFLICT (masjid_id, n) DO UPDATE SET actual_end = excluded.actual_end, cancelled = excluded.cancelled`,
        )
        .run(m.id, data.n, data.cancelled ? null : data.actualEnd, data.cancelled ? 1 : 0)
      savePlannedEnds(m.id, data.plan)
      logChange(m.id, user.name, data.summary)
      if (data.publicNotice) logChange(m.id, user.name, data.publicNotice, true)
    })
    tx()
    return { ok: true }
  })

export const setNightDetails = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      slug: z.string(),
      n: night,
      rakaat: z.number().int().min(2).max(40).nullable(),
      imamName: z.string().trim().max(80).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id, ['admin', 'imam'])
    db()
      .prepare(
        `INSERT INTO nights (masjid_id, n, rakaat, imam_name) VALUES (?, ?, ?, ?)
         ON CONFLICT (masjid_id, n) DO UPDATE SET rakaat = excluded.rakaat, imam_name = excluded.imam_name`,
      )
      .run(m.id, data.n, data.rakaat, data.imamName || null)
    logChange(m.id, user.name, `Updated night ${data.n} details (rakaat: ${data.rakaat ?? 'default'}, imam: ${data.imamName || '—'})`)
    return { ok: true }
  })

export const setNote = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), n: night, note: z.string().max(5000) }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id, ['admin', 'imam'])
    const note = data.note.trim() || null
    db()
      .prepare(
        `INSERT INTO nights (masjid_id, n, note, note_author, note_updated_at) VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT (masjid_id, n) DO UPDATE SET note = excluded.note, note_author = excluded.note_author, note_updated_at = excluded.note_updated_at`,
      )
      .run(m.id, data.n, note, note ? user.name : null)
    logChange(m.id, user.name, note ? `Wrote a note for night ${data.n}` : `Removed the note for night ${data.n}`)
    return { ok: true }
  })

export const addAnnouncement = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), body: z.string().trim().min(1).max(1000) }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id, ['admin', 'imam'])
    db().prepare('INSERT INTO announcements (masjid_id, body, author) VALUES (?, ?, ?)').run(m.id, data.body, user.name)
    return { ok: true }
  })

export const deleteAnnouncement = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), id: z.number().int() }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    requireRole(m.id, ['admin', 'imam'])
    db().prepare('DELETE FROM announcements WHERE id = ? AND masjid_id = ?').run(data.id, m.id)
    return { ok: true }
  })

// ------------------------------------------------------------------------------------------
// Admin: team and history
// ------------------------------------------------------------------------------------------

export const getAdminData = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { role } = requireRole(m.id, ['admin', 'imam'])
    const members = db()
      .prepare(
        `SELECT u.id, u.name, u.email, mm.role FROM masjid_members mm JOIN users u ON u.id = mm.user_id WHERE mm.masjid_id = ? ORDER BY mm.role, u.name`,
      )
      .all(m.id) as { id: number; name: string; email: string; role: 'admin' | 'imam' }[]
    const history = (
      db()
        .prepare('SELECT id, author, summary, public, created_at AS createdAt FROM changes WHERE masjid_id = ? ORDER BY id DESC LIMIT 100')
        .all(m.id) as any[]
    ).map((c) => ({ ...c, public: !!c.public })) as Change[]
    return { role, members, history }
  })

export const addMember = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), email: z.string().trim(), role: z.enum(['admin', 'imam']) }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id)
    if (isDemoUser(user.id)) throw new Error('Team members cannot be added to a demo copy.')
    const target = db().prepare('SELECT id, name FROM users WHERE email = ?').get(data.email) as { id: number; name: string } | undefined
    if (!target) throw new Error('No account uses that email yet. Ask them to create a free account first, then add them here.')
    db()
      .prepare(
        `INSERT INTO masjid_members (masjid_id, user_id, role) VALUES (?, ?, ?) ON CONFLICT (masjid_id, user_id) DO UPDATE SET role = excluded.role`,
      )
      .run(m.id, target.id, data.role)
    logChange(m.id, user.name, `Added ${target.name} as ${data.role}`)
    return { ok: true }
  })

export const removeMember = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), userId: z.number().int() }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id)
    const admins = db().prepare(`SELECT user_id FROM masjid_members WHERE masjid_id = ? AND role = 'admin'`).all(m.id) as { user_id: number }[]
    if (admins.length === 1 && admins[0].user_id === data.userId) throw new Error('A masjid needs at least one admin.')
    db().prepare('DELETE FROM masjid_members WHERE masjid_id = ? AND user_id = ?').run(m.id, data.userId)
    logChange(m.id, user.name, 'Removed a team member')
    return { ok: true }
  })

export const getMyMasjids = createServerFn({ method: 'GET' }).handler(async () => {
  const user = requireUser()
  return db()
    .prepare(
      `SELECT m.slug, m.name, m.city, m.ramadan_year AS ramadanYear, mm.role FROM masjid_members mm JOIN masjids m ON m.id = mm.masjid_id WHERE mm.user_id = ? ORDER BY m.name`,
    )
    .all(user.id) as (MasjidSummary & { role: 'admin' | 'imam' })[]
})

// ------------------------------------------------------------------------------------------
// Followers
// ------------------------------------------------------------------------------------------

/** Follow or unfollow. Works without an account: a guest's follows live in a cookie. */
export const setFollow = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), follow: z.boolean() }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const user = currentUser()
    if (!user) {
      const rest = guestFollows().filter((s) => s !== m.slug)
      setGuestFollows(data.follow ? [m.slug, ...rest] : rest)
    } else if (data.follow) db().prepare('INSERT OR IGNORE INTO follows (user_id, masjid_id) VALUES (?, ?)').run(user.id, m.id)
    else db().prepare('DELETE FROM follows WHERE user_id = ? AND masjid_id = ?').run(user.id, m.id)
    return { ok: true }
  })

/** Follow several masajid at once (the end of the join flow), with or without an account. */
export const followMasjids = createServerFn({ method: 'POST' })
  .validator(z.object({ slugs: z.array(z.string()).min(1).max(20) }))
  .handler(async ({ data }) => {
    const found = data.slugs.map((s) => findMasjid(s))
    const user = currentUser()
    if (!user) setGuestFollows([...found.map((m) => m.slug), ...guestFollows()])
    else for (const m of found) db().prepare('INSERT OR IGNORE INTO follows (user_id, masjid_id) VALUES (?, ?)').run(user.id, m.id)
    return { ok: true }
  })

export const setAttendance = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      slug: z.string(),
      n: night,
      attended: z.boolean(),
      /** Partial attendance: rakaat prayed (of the night's total). Gives an estimated stopping point. */
      heardRakaat: z.number().int().min(1).max(40).nullable().optional(),
      /** Partial attendance: the exact last verse heard, if the person knows it. Takes precedence over rakaat. */
      heardEndAyah: ayah.nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = requireUser()
    const m = findMasjid(data.slug)
    if (data.attended) {
      const view = loadView(data.slug)
      const r = resolve(toNights(view.nights), m.startAyah)[data.n - 1]
      const total = view.nights.find((x) => x.n === data.n)?.rakaat ?? m.rakaat
      const rec = attendanceRecord(r, view.todayNight, total, { heardRakaat: data.heardRakaat, heardEndAyah: data.heardEndAyah })
      db()
        .prepare(
          `INSERT INTO attendance (user_id, masjid_id, n, heard_end, heard_rakaat, heard_exact, snap_start, snap_end, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT (user_id, masjid_id, n) DO UPDATE SET heard_end = excluded.heard_end, heard_rakaat = excluded.heard_rakaat,
             heard_exact = excluded.heard_exact, snap_start = excluded.snap_start, snap_end = excluded.snap_end`,
        )
        .run(user.id, m.id, data.n, rec.heardEnd, rec.heardRakaat, rec.exact ? 1 : 0, rec.snapshot?.start ?? null, rec.snapshot?.end ?? null)
      db().prepare('INSERT OR IGNORE INTO follows (user_id, masjid_id) VALUES (?, ?)').run(user.id, m.id)
      syncInBackground(user.id, () => userHeardEnds(user.id)) // saves their new position to Quran ID, if connected
    } else db().prepare('DELETE FROM attendance WHERE user_id = ? AND masjid_id = ? AND n = ?').run(user.id, m.id, data.n)
    return { ok: true }
  })

/** Everything the personal dashboard needs: followed masajid with their nights and the user's attendance. */
export const getMyDashboard = createServerFn({ method: 'GET' }).handler(async () => {
  const user = requireUser()
  const slugs = db()
    .prepare('SELECT m.slug FROM follows f JOIN masjids m ON m.id = f.masjid_id WHERE f.user_id = ? ORDER BY m.name')
    .all(user.id) as { slug: string }[]
  return { user, masjids: slugs.map((s) => loadView(s.slug)) }
})

// ------------------------------------------------------------------------------------------
// Verification requests
// ------------------------------------------------------------------------------------------

export const requestVerification = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), contact: z.string().trim().min(5).max(120), message: z.string().trim().max(1000) }))
  .handler(async ({ data }) => {
    const m = findMasjid(data.slug)
    const { user } = requireRole(m.id)
    db().prepare(`UPDATE masjids SET verification = 'pending' WHERE id = ? AND verification = 'unverified'`).run(m.id)
    db()
      .prepare(`INSERT INTO info_requests (masjid_id, kind, name, contact, role, message, user_id) VALUES (?, 'claim', ?, ?, 'masjid admin', ?, ?)`)
      .run(m.id, user.name, data.contact, data.message || 'Requesting verification of our profile', user.id)
    logChange(m.id, user.name, 'Requested profile verification')
    return { ok: true }
  })
