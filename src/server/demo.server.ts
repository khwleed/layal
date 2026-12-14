// Demo data: a clearly labelled, simulated Ramadan 2027 on real central London masajid near UCL.
// Names, addresses and positions come from OpenStreetMap (ODbL). Everything about Taraweeh (times, rakaat, nightly
// portions, notes) is simulated and labelled as such, unless `lastYear` cites what the masjid itself published.
// Facilities, congregation size and verification are left unknown: we never invent them for a real masjid.
//
// Safety:
// - Only rows marked is_demo = 1 (masajid and users) are ever deleted or replaced. Real data is never touched.
// - seedDemo() refuses to run when NODE_ENV=production unless ALLOW_DEMO_SEED=1 is set explicitly.
// - Al Demo Masjid is fictional and is the one demo row every visitor sees: they follow it through the normal
//   /join flow. The simulated schedules on real masajid stay inside demo sessions only.
import { randomBytes } from 'node:crypto'
import type Database from 'better-sqlite3'
import { db } from './db.server'
import { hashPassword } from './password.server'
import { TOTAL_AYAHS, formatRange, juzEnds, toAyahId } from '../lib/quran'
import { adjust, generatePlan, resolve, type Night, type PresetId } from '../lib/schedule'
import type { SnapUnit } from '../lib/quran'
import { nightOn } from '../lib/dates'
import { DEMO_AREA, DEMO_TODAY, PUBLIC_DEMO_SLUG } from '../lib/demo'

export const DEMO_PASSWORD = 'ramadan123'
const TZ = 'Europe/London'

type DemoMasjid = {
  slug: string
  /** OpenStreetMap element this demo row stands in for (hidden from demo users as a duplicate). Empty if fictional. */
  osm: string
  name: string
  area: string
  address: string
  postcode: string
  website: string
  lat: number
  lng: number
  rakaat: number
  witr: number
  time: string // HH:MM
  duration: number | null
  preset: PresetId
  snap: SnapUnit
  firstNight: string
  sisters: 'yes' | 'no' | 'unknown'
  sistersNote?: string
  wheelchair: 'yes' | 'no' | 'unknown'
  parking: 'yes' | 'no' | 'unknown'
  capacity: number | null
  typical: number | null
  basis: '' | 'masjid-estimate' | 'headcount' | 'historical'
  verification: 'unverified' | 'pending' | 'verified'
  listing?: 'participating' | 'directory'
  /** Nights (before today) on which something other than the plan happened. */
  events?: Record<number, { delta?: number; cancel?: boolean; adjust?: 'keep-finish' | 'shift' | 'none' }>
  /** Most recent nights left unrecorded (shown as estimated, not confirmed). */
  unrecordedTail?: number
}

// Real masajid (OSM), nearest to UCL first. Their Taraweeh schedules here are simulated for the demo.
export const DEMO_MASJIDS: DemoMasjid[] = [
  { slug: 'demo-kings-cross-mosque', osm: 'node/478688703', name: "King's Cross Mosque and Islamic Centre", area: "Kings Cross", address: "Cromer Street, London", postcode: 'WC1H 8DU', lat: 51.528205, lng: -0.121217, website: 'https://www.kingscrossmosque.org/', rakaat: 20, witr: 3, time: '21:00', duration: 100, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 4: { delta: -18, adjust: 'none' }, 11: { delta: 22, adjust: 'shift' } } },
  { slug: 'demo-shahjalal-euston', osm: 'node/294745606', name: "Shahjalal Jame Masjid Euston Mosque", area: "Euston", address: "", postcode: '', lat: 51.527302, lng: -0.137452, website: '', rakaat: 20, witr: 3, time: '21:15', duration: 95, preset: 'finish-27', snap: 'ruku', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 5: { delta: -12, adjust: 'none' }, 9: { delta: 25, adjust: 'keep-finish' } } },
  { slug: 'demo-somers-town-islamic-centre', osm: 'node/974064426', name: "Somers Town Islamic Cultural and Education Centre", area: "Somers Town", address: "68 Churchway, London", postcode: 'NW1 1LT', lat: 51.529602, lng: -0.130691, website: '', rakaat: 8, witr: 3, time: '21:20', duration: 70, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', unrecordedTail: 3 },
  { slug: 'demo-holborn-mosque', osm: 'way/54510419', name: "Holborn Muslim Community & Welfare Association", area: "Holborn", address: "33 Brookes Court, London", postcode: 'EC1N 7RR', lat: 51.519317, lng: -0.111434, website: 'https://holbornmosque.org/', rakaat: 20, witr: 3, time: '21:10', duration: 110, preset: 'ruku', snap: 'ruku', firstNight: '2027-02-08', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified' },
  { slug: 'demo-islamic-centre-berwick-street', osm: 'node/14178877175', name: "Islamic Centre", area: "Soho", address: "10 Berwick Street, London", postcode: 'W1F 0PX', lat: 51.51329, lng: -0.134533, website: 'https://www.iccl.org.uk', rakaat: 8, witr: 3, time: '21:30', duration: 60, preset: 'finish-29', snap: 'page', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 6: { cancel: true, adjust: 'keep-finish' } } },
  { slug: 'demo-al-nehar-mosque', osm: 'node/3247084973', name: "Al-Nehar Mosque & Education Centre", area: "Caledonian Road", address: "70 Caledonian Road, London", postcode: 'N1 9DN', lat: 51.532653, lng: -0.119568, website: 'https://alneharmosque.com', rakaat: 20, witr: 3, time: '21:05', duration: 120, preset: 'fast-20', snap: 'ruku', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 12: { delta: -30, adjust: 'keep-finish' } } },
  { slug: 'demo-mayfair-islamic-centre', osm: 'way/631733297', name: "Mayfair Islamic Centre", area: "Mayfair", address: "19 Hertford Street, London", postcode: 'W1J 7RU', lat: 51.505376, lng: -0.148987, website: 'http://mayfairislamiccentre.org.uk/', rakaat: 8, witr: 3, time: '21:25', duration: 55, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-08', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified' },
  { slug: 'demo-london-central-mosque', osm: 'way/5983916', name: "London Central Mosque", area: "Regent's Park", address: "London", postcode: 'NW8 7RG', lat: 51.528985, lng: -0.165074, website: '', rakaat: 20, witr: 3, time: '21:15', duration: 105, preset: 'haramain', snap: 'page', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified' },
  { slug: 'demo-edgware-road-mosque', osm: 'node/13803264702', name: "Edgware Road Mosque", area: "Marylebone", address: "245 Old Marylebone Road, London", postcode: 'NW1 5QT', lat: 51.518442, lng: -0.166453, website: 'http://edgwareroadmosque.org', rakaat: 8, witr: 3, time: '21:40', duration: 65, preset: 'finish-27', snap: 'page', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 8: { delta: 10, adjust: 'keep-finish' } } },
  { slug: 'demo-masjid-salahuddin', osm: 'way/242168914', name: "Masjid Salahuddin", area: "Paddington", address: "1 Norfolk Place, London", postcode: 'W2 1QN', lat: 51.516306, lng: -0.171529, website: 'http://salahuddintrust.co.uk/', rakaat: 20, witr: 3, time: '21:10', duration: 90, preset: 'finish-29', snap: 'ruku', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified' },
  { slug: 'demo-kentish-town-baitul-aman', osm: 'way/99509751', name: "Kentish Town Baitul Aman Masjid", area: "Kentish Town", address: "156-158 Weedington Road, London", postcode: 'NW5 4NU', lat: 51.550078, lng: -0.150512, website: 'https://ktbam.co.uk/', rakaat: 20, witr: 3, time: '21:00', duration: 115, preset: 'fast-15', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified' },
  { slug: 'demo-holloway-mosque', osm: 'way/270765051', name: "Holloway Mosque", area: "Holloway", address: "152 Holloway Road, London", postcode: 'N7 8DD', lat: 51.550974, lng: -0.10984, website: '', rakaat: 20, witr: 3, time: '', duration: null, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', listing: 'directory' },
  { slug: 'demo-hoxton-islah', osm: 'node/5931064082', name: "Hoxton Islah", area: "Hoxton", address: "71 Pitfield Street, London", postcode: 'N1 6BT', lat: 51.529497, lng: -0.083677, website: '', rakaat: 8, witr: 3, time: '', duration: null, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', listing: 'directory' },
]

/** Fictional, visible to every visitor while the demo is on, and followed through the regular /join flow. */
export const PUBLIC_DEMO_MASJID: DemoMasjid = { slug: PUBLIC_DEMO_SLUG, osm: '', name: 'Al Demo Masjid', area: 'Bloomsbury', address: 'Fictional demo masjid, Bloomsbury, London', postcode: '', lat: 51.5226, lng: -0.129, website: '', rakaat: 20, witr: 3, time: '21:00', duration: 100, preset: 'juz-30', snap: 'juz', firstNight: '2027-02-07', sisters: 'unknown', wheelchair: 'unknown', parking: 'unknown', capacity: null, typical: null, basis: '', verification: 'unverified', events: { 5: { delta: -15, adjust: 'none' }, 10: { delta: 20, adjust: 'keep-finish' } } }

export const DEMO_USERS = {
  imam: { email: 'imam@demo.test', name: 'Imam Yusuf (demo)' },
  hafiz: { email: 'bilal@demo.test', name: 'Hafiz Bilal (demo)' },
  follower: { email: 'aisha@demo.test', name: 'Aisha (demo)' },
}

/** The follower's simulated month: which nights she prayed where (night numbers per masjid). */
const FOLLOWER_ATTENDANCE: [string, number[], Record<number, number>?][] = [
  ['demo-kings-cross-mosque', [1, 2, 3, 4]],
  ['demo-shahjalal-euston', [4, 5, 6, 7, 8]], // overlaps with King's Cross's night 4 (both read early Al-Baqarah portions)
  ['demo-somers-town-islamic-centre', [11, 12, 13]], // 8 rakaat, juz 11-13; night 13 is not yet confirmed by the masjid
  ['demo-al-nehar-mosque', [10]],
  ['demo-kentish-town-baitul-aman', [14]],
]

function guard() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== '1' && process.env.DEMO_MODE !== '1')
    throw new Error('Refusing to seed demo data in production. Set DEMO_MODE=1 (public demo) or ALLOW_DEMO_SEED=1 to confirm (only is_demo rows are replaced).')
}

/** Remove all demo rows (and only demo rows). */
export function clearDemo(d: Database.Database = db()) {
  d.transaction(() => {
    d.prepare('DELETE FROM masjids WHERE is_demo = 1').run()
    d.prepare('DELETE FROM users WHERE is_demo = 1').run()
  })()
}

function addUser(d: Database.Database, email: string, name: string, password = DEMO_PASSWORD) {
  return Number(d.prepare('INSERT INTO users (email, name, password_hash, is_demo) VALUES (?, ?, ?, 1)').run(email, name, hashPassword(password)).lastInsertRowid)
}

function plannedMonth(m: DemoMasjid): { nights: Night[]; log: string[]; notes: Record<number, string> } {
  let nights = generatePlan({ preset: m.preset, snap: m.snap, rakaat: m.rakaat, finishNight: 27 })
  const today = nightOn(m.firstNight, DEMO_TODAY)
  const log: string[] = []
  const notes: Record<number, string> = {}
  const lastRecorded = today - 1 - (m.unrecordedTail ?? 0)
  for (let n = 1; n <= lastRecorded; n++) {
    const r = resolve(nights)[n - 1]
    const ev = m.events?.[n]
    if (ev?.cancel) {
      nights = nights.map((x) => (x.n === n ? { ...x, cancelled: true, actualEnd: null } : x))
      nights = adjust(nights, n, { kind: ev.adjust ?? 'keep-finish' }, m.snap === 'juz' ? 'ruku' : m.snap)
      log.push(`Marked night ${n} as cancelled (simulated: building maintenance); kept the khatm night and spread the portion over the remaining nights`)
      continue
    }
    if (r.end === null) break
    let actual = r.end
    if (ev?.delta) actual = Math.max(r.start, Math.min(TOTAL_AYAHS, actual + ev.delta))
    nights = nights.map((x) => (x.n === n ? { ...x, actualEnd: actual } : x))
    if (ev?.delta) {
      nights = adjust(nights, n, { kind: ev.adjust ?? 'none' }, m.snap === 'juz' ? 'ruku' : m.snap)
      const more = ev.delta > 0
      const how = { 'keep-finish': 'kept the khatm night and rebalanced the remaining nights', shift: `moved the khatm ${more ? 'earlier' : 'later'}`, none: 'the next night simply starts where this one stopped' }[ev.adjust ?? 'none']
      log.push(`Recorded night ${n}: read ${Math.abs(ev.delta)} ayat ${more ? 'more' : 'less'} than planned; ${how}`)
      notes[n] = more
        ? `Alhamdulillah, we read a little further than planned tonight. (Simulated demo note.)`
        : `We stopped a little earlier than planned tonight. (Simulated demo note.)`
    } else log.push(`Recorded night ${n} as read as planned`)
  }
  return { nights, log, notes }
}

/** Replace the demo data. Safe to run repeatedly; never touches non-demo rows. */
export function seedDemo(d: Database.Database = db()) {
  guard()
  clearDemo(d)
  const users = {
    imam: addUser(d, DEMO_USERS.imam.email, DEMO_USERS.imam.name),
    hafiz: addUser(d, DEMO_USERS.hafiz.email, DEMO_USERS.hafiz.name),
    follower: addUser(d, DEMO_USERS.follower.email, DEMO_USERS.follower.name),
  }
  d.prepare('UPDATE users SET pref_area = ?, pref_lat = ?, pref_lng = ? WHERE id = ?').run(DEMO_AREA.name, DEMO_AREA.lat, DEMO_AREA.lng, users.follower)
  const ids: Record<string, number> = {}
  d.transaction(() => {
    for (const m of [PUBLIC_DEMO_MASJID, ...DEMO_MASJIDS]) ids[m.slug] = insertMasjid(d, m, users)
    // Follower history across several masajid, including one partial night.
    const att = d.prepare('INSERT INTO attendance (user_id, masjid_id, n, heard_end, heard_rakaat, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    const fol = d.prepare('INSERT OR IGNORE INTO follows (user_id, masjid_id) VALUES (?, ?)')
    for (const [slug, ns] of FOLLOWER_ATTENDANCE) {
      fol.run(users.follower, ids[slug])
      for (const n of ns) att.run(users.follower, ids[slug], n, null, null, DEMO_TODAY)
    }
    // Personal reading at home: Juz 30 (separate from attendance).
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, ?, ?)').run(users.follower, juzEnds[28] + 1, TOTAL_AYAHS)
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, ?, ?)').run(users.follower, toAyahId(18, 1), toAyahId(18, 110))
  })()
  return { users, masjids: Object.keys(ids).length }
}

function insertMasjid(d: Database.Database, m: DemoMasjid, users: { imam: number; hafiz: number }, sandbox?: { user: number; of: number; slug: string }) {
  const directory = m.listing === 'directory'
  const id = Number(
    d
      .prepare(
        `INSERT INTO masjids (slug, name, city, address, timezone, taraweeh_time, rakaat, witr, ramadan_year, first_night_date, preset, snap,
          lat, lng, postcode, start_time, duration_min, sisters, sisters_note, wheelchair, parking, capacity, typical_attendance, attendance_basis,
          attendance_note, attendance_updated_at, listing, verification, verified_at, info_updated_at, schedule_updated_at, is_demo, sandbox_user, sandbox_of, website, source, source_ref)
         VALUES (?, ?, 'London', ?, ?, ?, ?, ?, 2027, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'demo', ?)`,
      )
      .run(
        sandbox?.slug ?? m.slug,
        m.name,
        [m.address, m.area].filter(Boolean).join(' · ') || m.area,
        TZ,
        directory ? '' : m.time ? `${fmt12(m.time)}, after Isha` : '',
        m.rakaat,
        m.witr,
        m.firstNight,
        m.preset,
        m.snap,
        m.lat,
        m.lng,
        m.postcode,
        directory ? '' : m.time,
        m.duration,
        m.sisters,
        m.sistersNote ?? '',
        m.wheelchair,
        m.parking,
        m.capacity,
        m.typical,
        m.basis,
        m.typical ? 'Simulated figure for the demo' : '',
        m.typical ? '2027-02-01' : null,
        directory ? 'directory' : 'participating',
        m.verification,
        m.verification === 'verified' ? '2027-01-20' : null,
        '2027-02-0' + (1 + (m.slug.length % 6)),
        directory ? null : '2027-02-20 23:10:00',
        sandbox?.user ?? null,
        sandbox?.of ?? null,
        m.website,
        m.osm || null,
      ).lastInsertRowid,
  )
  if (directory) return id
  d.prepare(`INSERT INTO masjid_members (masjid_id, user_id, role) VALUES (?, ?, 'admin'), (?, ?, 'imam')`).run(id, users.imam, id, users.hafiz)
  const { nights, log, notes } = plannedMonth(m)
  const ins = d.prepare('INSERT INTO nights (masjid_id, n, planned_end, actual_end, cancelled, imam_name, note, note_author, note_updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const r = resolve(nights)
  const today = nightOn(m.firstNight, DEMO_TODAY)
  for (const x of nights) {
    const imam = x.n % 2 ? DEMO_USERS.imam.name : DEMO_USERS.hafiz.name
    let note = notes[x.n] ?? null
    if (x.n === today && r[x.n - 1].end !== null)
      note = `Tonight we continue with ${formatRange(r[x.n - 1].start, r[x.n - 1].end!)}. Please arrive by ${fmt12(m.time)}. (Simulated demo note.)`
    ins.run(id, x.n, x.plannedEnd, x.actualEnd, x.cancelled ? 1 : 0, imam, note, note ? imam : null, note ? '2027-02-21 17:00:00' : null)
  }
  const ch = d.prepare('INSERT INTO changes (masjid_id, author, summary, public, created_at) VALUES (?, ?, ?, ?, ?)')
  ch.run(id, DEMO_USERS.imam.name, 'Created the masjid and published the Ramadan schedule', 0, '2027-02-01 12:00:00')
  log.forEach((s, i) => ch.run(id, i % 2 ? DEMO_USERS.hafiz.name : DEMO_USERS.imam.name, s, s.includes('khatm') ? 1 : 0, `2027-02-${String(8 + i).padStart(2, '0')} 23:00:00`))
  d.prepare('INSERT INTO announcements (masjid_id, body, author, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    m.osm
      ? `Demo only: ${m.name} is a real masjid (location from OpenStreetMap), but this Ramadan 2027 schedule, the imams and these notes are simulated for the Taraweeh Tracker demo. They are not published by the masjid.`
      : `Demo only: ${m.name} is not a real masjid. Its Ramadan 2027 schedule, imams and notes are simulated so you can try Taraweeh Tracker. Follow it like any other masjid.`,
    DEMO_USERS.imam.name,
    '2027-02-01 12:00:00',
  )
  return id
}

const fmt12 = (hhmm: string) => {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`
}

export const SANDBOX_TEMPLATE = 'demo-kings-cross-mosque'

/**
 * A throwaway demo guest (no longer offered in the UI; visitors follow Al Demo Masjid instead): a copy of the follower's history, plus imam rights over a private copy
 * of one masjid. Old guests are removed. Returns the guest's user id.
 */
export function createGuest(d: Database.Database = db()): { userId: number; sandboxSlug: string } {
  // Lazily create the demo if this deployment has none yet.
  if (!demoIsCurrent(d)) seedDemo(d)
  d.prepare(`DELETE FROM users WHERE is_demo = 1 AND email LIKE 'guest-%' AND created_at < datetime('now', '-2 days')`).run()
  d.prepare(`DELETE FROM masjids WHERE sandbox_user IS NOT NULL AND sandbox_user NOT IN (SELECT id FROM users)`).run()
  const tag = randomBytes(4).toString('hex')
  const follower = d.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_USERS.follower.email) as { id: number }
  const users = {
    imam: (d.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_USERS.imam.email) as { id: number }).id,
    hafiz: (d.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_USERS.hafiz.email) as { id: number }).id,
  }
  let result!: { userId: number; sandboxSlug: string }
  d.transaction(() => {
    const userId = addUser(d, `guest-${tag}@demo.test`, 'Guest', randomBytes(18).toString('base64url'))
    const template = DEMO_MASJIDS.find((m) => m.slug === SANDBOX_TEMPLATE)!
    const original = (d.prepare('SELECT id FROM masjids WHERE slug = ?').get(SANDBOX_TEMPLATE) as { id: number }).id
    const sandboxSlug = `${SANDBOX_TEMPLATE}-demo-${tag}`
    const copy = insertMasjid(d, template, users, { user: userId, of: original, slug: sandboxSlug })
    d.prepare(`INSERT INTO masjid_members (masjid_id, user_id, role) VALUES (?, ?, 'imam')`).run(copy, userId)
    // Demo location lives on the demo account only; genuine accounts start with no area at all.
    d.prepare('UPDATE users SET pref_area = ?, pref_lat = ?, pref_lng = ? WHERE id = ?').run(DEMO_AREA.name, DEMO_AREA.lat, DEMO_AREA.lng, userId)
    // Copy the follower's history, pointing at the private copy where it replaces a shared masjid.
    const rows = d.prepare('SELECT masjid_id, n, heard_end, heard_rakaat FROM attendance WHERE user_id = ?').all(follower.id) as {
      masjid_id: number
      n: number
      heard_end: number | null
      heard_rakaat: number | null
    }[]
    const att = d.prepare('INSERT INTO attendance (user_id, masjid_id, n, heard_end, heard_rakaat, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    for (const r of rows) att.run(userId, r.masjid_id === original ? copy : r.masjid_id, r.n, r.heard_end, r.heard_rakaat, DEMO_TODAY)
    d.prepare('INSERT INTO follows (user_id, masjid_id) SELECT ?, CASE WHEN masjid_id = ? THEN ? ELSE masjid_id END FROM follows WHERE user_id = ?').run(userId, original, copy, follower.id)
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) SELECT ?, start_ayah, end_ayah FROM reading_log WHERE user_id = ?').run(userId, follower.id)
    result = { userId, sandboxSlug }
  })()
  return result
}

/** The shared demo exists and is the current version (with Al Demo Masjid); older demo rows are replaced by seedDemo. */
function demoIsCurrent(d: Database.Database) {
  const has = d.prepare('SELECT 1 FROM masjids WHERE is_demo = 1 AND sandbox_user IS NULL AND slug = ?')
  return !!has.get(SANDBOX_TEMPLATE) && !!has.get(PUBLIC_DEMO_SLUG)
}

let ensured = false
/** With DEMO_MODE=1, create the demo on first use if this database has none (never touches real rows). */
export function ensureDemo(d: Database.Database = db()) {
  if (ensured || process.env.DEMO_MODE !== '1') return
  ensured = true
  if (!demoIsCurrent(d)) seedDemo(d)
}
