import Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let cookie: string | undefined
vi.mock('@tanstack/react-start/server', () => ({
  getCookie: () => cookie,
  setCookie: () => {},
  deleteCookie: () => {},
}))

const { migrate, openDb, setDbForTesting } = await import('../src/server/db.server')
const { seedDemo, createGuest, clearDemo } = await import('../src/server/demo.server')
const { requireRole, isSiteAdmin } = await import('../src/server/auth.server')
const { visibleMasjidRows, buildCard } = await import('../src/server/discover.server')
const { rowToInfo, findMasjid } = await import('../src/server/masjid.server')

const OLD_SCHEMA = `
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE masjids (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', timezone TEXT NOT NULL DEFAULT 'UTC', taraweeh_time TEXT NOT NULL DEFAULT '', rakaat INTEGER NOT NULL DEFAULT 20, witr INTEGER NOT NULL DEFAULT 3, ramadan_year INTEGER NOT NULL, first_night_date TEXT NOT NULL, preset TEXT NOT NULL, snap TEXT NOT NULL, start_ayah INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE attendance (user_id INTEGER NOT NULL, masjid_id INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, masjid_id, n));
`

function signIn(d: Database.Database, userId: number) {
  const token = `tok-${userId}`
  d.prepare('INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(createHash('sha256').update(token).digest('hex'), userId, Date.now() + 1e7)
  cookie = token
}

const follower = (d: Database.Database) => (d.prepare(`SELECT id FROM users WHERE email = 'aisha@demo.test'`).get() as { id: number }).id

let d: Database.Database
beforeEach(() => {
  d = openDb(':memory:')
  setDbForTesting(d)
  cookie = undefined
})
afterEach(() => setDbForTesting(undefined))

describe('migrations', () => {
  it('upgrades an existing database without losing data, and is idempotent', () => {
    const old = new Database(':memory:')
    old.exec(OLD_SCHEMA)
    old.prepare(`INSERT INTO masjids (slug, name, ramadan_year, first_night_date, preset, snap) VALUES ('real', 'Real Masjid', 2027, '2027-02-07', 'juz-30', 'juz')`).run()
    old.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('a@b.c', 'A', 'x')`).run()
    old.prepare(`INSERT INTO attendance VALUES (1, 1, 3)`).run()
    migrate(old)
    migrate(old)
    const m = old.prepare('SELECT * FROM masjids').get() as Record<string, unknown>
    expect(m.name).toBe('Real Masjid')
    expect(m.sisters).toBe('unknown')
    expect(m.verification).toBe('unverified')
    expect(m.listing).toBe('participating')
    expect(m.is_demo).toBe(0)
    expect(old.prepare('SELECT heard_end FROM attendance').get()).toEqual({ heard_end: null })
    expect(old.pragma('user_version', { simple: true })).toBe(3)
  })
})

describe('demo data safety', () => {
  it('only replaces demo rows', () => {
    d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('real@x.org', 'Real', 'x')`).run()
    d.prepare(`INSERT INTO masjids (slug, name, ramadan_year, first_night_date, preset, snap) VALUES ('real', 'Real', 2027, '2027-02-07', 'juz-30', 'juz')`).run()
    seedDemo(d)
    seedDemo(d)
    expect(d.prepare('SELECT COUNT(*) AS n FROM masjids WHERE is_demo = 1').get()).toEqual({ n: 14 }) // 13 simulated schedules on real masajid + Al Demo Masjid
    clearDemo(d)
    expect(d.prepare('SELECT slug FROM masjids').all()).toEqual([{ slug: 'real' }])
    expect(d.prepare('SELECT email FROM users').all()).toEqual([{ email: 'real@x.org' }])
  })

  it('refuses to seed in production unless explicitly allowed', () => {
    const env = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      expect(() => seedDemo(d)).toThrow(/production/)
    } finally {
      process.env.NODE_ENV = env
    }
  })

  it('gives each guest a private sandbox that replaces the shared masjid only for them', () => {
    seedDemo(d)
    const a = createGuest(d)
    const b = createGuest(d)
    const seenByA = visibleMasjidRows(a.userId).map((r) => r.slug)
    const seenByB = visibleMasjidRows(b.userId).map((r) => r.slug)
    const seenByPublic = visibleMasjidRows(follower(d)).map((r) => r.slug)
    expect(seenByA).toContain(a.sandboxSlug)
    expect(seenByA).not.toContain(b.sandboxSlug)
    expect(seenByA).not.toContain('demo-kings-cross-mosque')
    expect(seenByB).toContain(b.sandboxSlug)
    expect(seenByPublic).toContain('demo-kings-cross-mosque')
    expect(seenByPublic.some((s) => s.startsWith('demo-kings-cross-mosque-demo-'))).toBe(false)
    // A guest's attendance is copied onto their own sandbox, not the shared masjid.
    const furqan = d.prepare(`SELECT id FROM masjids WHERE slug = 'demo-kings-cross-mosque'`).get() as { id: number }
    expect(d.prepare('SELECT COUNT(*) AS n FROM attendance WHERE user_id = ? AND masjid_id = ?').get(a.userId, furqan.id)).toEqual({ n: 0 })
  })

  it('hides other guests’ sandboxes from direct links', () => {
    seedDemo(d)
    const a = createGuest(d)
    const b = createGuest(d)
    signIn(d, b.userId)
    expect(() => findMasjid(a.sandboxSlug)).toThrow(/not found/)
    signIn(d, a.userId)
    expect(findMasjid(a.sandboxSlug).sandbox).toBe(true)
  })
})

describe('permissions', () => {
  it('only lets admins and imams of a masjid manage it', () => {
    seedDemo(d)
    expect(() => findMasjid('demo-kings-cross-mosque')).toThrow(/not found/) // demo rows are only for demo sessions
    const furqan = d.prepare(`SELECT id FROM masjids WHERE slug = 'demo-kings-cross-mosque'`).get() as { id: number }
    expect(() => requireRole(furqan.id)).toThrow(/sign in/i)
    const follower = d.prepare(`SELECT id FROM users WHERE email = 'aisha@demo.test'`).get() as { id: number }
    signIn(d, follower.id)
    expect(() => requireRole(furqan.id, ['admin', 'imam'])).toThrow(/permission/)
    const hafiz = d.prepare(`SELECT id FROM users WHERE email = 'bilal@demo.test'`).get() as { id: number }
    signIn(d, hafiz.id)
    // Shared demo accounts are read-only everywhere except a private copy of their own.
    expect(() => requireRole(furqan.id, ['admin', 'imam'])).toThrow(/private copy/)
    const g = createGuest(d)
    signIn(d, g.userId)
    expect(() => requireRole(furqan.id, ['admin', 'imam'])).toThrow(/permission/) // guests can't touch the shared demo
    expect(requireRole(findMasjid(g.sandboxSlug).id, ['admin', 'imam']).role).toBe('imam')
  })
  it('grants reviewer rights only from the database role, never from an email address', () => {
    process.env.SITE_ADMIN_EMAILS = 'reviewer@example.org' // legacy setting must have no effect
    const id = Number(d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('reviewer@example.org', 'R', 'x')`).run().lastInsertRowid)
    expect(isSiteAdmin({ id, email: 'reviewer@example.org', name: 'R' })).toBe(false)
    d.prepare(`UPDATE users SET site_role = 'reviewer' WHERE id = ?`).run(id)
    expect(isSiteAdmin({ id, email: 'reviewer@example.org', name: 'R' })).toBe(true)
    d.prepare(`UPDATE users SET is_demo = 1 WHERE id = ?`).run(id)
    expect(isSiteAdmin({ id, email: 'reviewer@example.org', name: 'R' })).toBe(false) // demo accounts never review
    expect(isSiteAdmin(null)).toBe(false)
    delete process.env.SITE_ADMIN_EMAILS
  })
})

describe('demo is controlled by configuration', () => {
  it('hides every demo masjid when the demo is off in production, and shows them with DEMO_MODE=1', () => {
    d.prepare(`INSERT INTO masjids (slug, name, ramadan_year, first_night_date, preset, snap) VALUES ('real', 'Real', 2027, '2027-02-07', 'juz-30', 'juz')`).run()
    seedDemo(d)
    const env = process.env.NODE_ENV
    try {
      process.env.NODE_ENV = 'production'
      delete process.env.DEMO_MODE
      expect(visibleMasjidRows(undefined).map((r) => r.slug)).toEqual(['real'])
      expect(() => findMasjid('demo-kings-cross-mosque')).toThrow(/not found/)
      process.env.DEMO_MODE = '1'
      // Real visitors never see simulated schedules on real masajid; only the fictional Al Demo Masjid.
      expect(visibleMasjidRows(undefined).map((r) => r.slug)).toEqual(['real', 'al-demo-masjid'])
      expect(findMasjid('al-demo-masjid').name).toBe('Al Demo Masjid')
      expect(visibleMasjidRows(follower(d)).length).toBe(15)
    } finally {
      process.env.NODE_ENV = env
      delete process.env.DEMO_MODE
    }
  })

  it('never shows one guest’s private copy to anyone else', () => {
    seedDemo(d)
    const a = createGuest(d)
    const b = createGuest(d)
    const slugsFor = (id: number | undefined) => visibleMasjidRows(id).map((r) => r.slug)
    expect(slugsFor(a.userId)).toContain(a.sandboxSlug)
    expect(slugsFor(a.userId)).not.toContain(b.sandboxSlug)
    expect(slugsFor(undefined)).not.toContain(a.sandboxSlug)
    signIn(d, b.userId)
    expect(() => findMasjid(a.sandboxSlug)).toThrow(/not found/)
  })
})

describe('real London listings', () => {
  it('imports OpenStreetMap masajid with unknown Taraweeh details, and hides the plain listing behind its demo row in demo sessions', async () => {
    const { importDirectory } = await import('../src/server/directory.server')
    const rows = [
      { osm: 'node/478688703', name: "King's Cross Mosque and Islamic Centre", address: 'Cromer Street, London', postcode: 'WC1H 8DU', lat: 51.528205, lng: -0.121217, website: 'https://www.kingscrossmosque.org/' },
      { osm: 'way/1', name: 'Other Masjid', address: '', postcode: '', lat: 51.52, lng: -0.13, website: 'javascript:alert(1)' },
    ]
    seedDemo(d) // the demo may exist first: its rows must not stop the real listings being imported
    expect(importDirectory(d, rows)).toBe(2)
    expect(importDirectory(d, rows)).toBe(0) // idempotent, never overwrites
    const pub = visibleMasjidRows(undefined)
    expect(pub.map((r) => r.slug).sort()).toEqual(['al-demo-masjid', 'kings-cross-mosque-and-islamic-centre', 'other-masjid'])
    const other = pub.find((r) => r.slug === 'other-masjid')!
    expect(other.website).toBe('')
    const c = buildCard(rowToInfo(other), { lat: 51.5246, lng: -0.134 }, null)
    expect(c.listing).toBe('directory')
    expect(c.startTime).toBe('')
    expect(c.sisters).toBe('unknown')
    const demo = visibleMasjidRows(follower(d)).map((r) => r.slug)
    expect(demo).toContain('demo-kings-cross-mosque')
    expect(demo).not.toContain('kings-cross-mosque-and-islamic-centre')
    expect(demo).toContain('other-masjid')
  })
  it('replaces an older demo with the London one', async () => {
    const { ensureDemo } = await import('../src/server/demo.server')
    d.prepare(`INSERT INTO masjids (slug, name, ramadan_year, first_night_date, preset, snap, is_demo) VALUES ('al-furqan-community-masjid', 'Old', 2027, '2027-02-07', 'juz-30', 'juz', 1)`).run()
    process.env.DEMO_MODE = '1'
    try {
      ensureDemo(d)
    } finally {
      delete process.env.DEMO_MODE
    }
    expect(d.prepare(`SELECT COUNT(*) AS n FROM masjids WHERE slug = 'al-furqan-community-masjid'`).get()).toEqual({ n: 0 })
    expect(d.prepare(`SELECT city FROM masjids WHERE slug = 'demo-kings-cross-mosque'`).get()).toEqual({ city: 'London' })
  })
})

describe('discover cards', () => {
  it('shows directory listings with unknown details rather than invented ones', () => {
    seedDemo(d)
    const row = visibleMasjidRows(follower(d)).find((r) => r.slug === 'demo-holloway-mosque')!
    const c = buildCard(rowToInfo(row), { lat: 51.5246, lng: -0.134 }, null)
    expect(c.listing).toBe('directory')
    expect(c.tonight).toBeNull()
    expect(c.typicalAttendance).toBeNull()
    expect(c.startTime).toBe('')
    expect(c.sisters).toBe('unknown')
  })
  it('finds the night a portion is recited', () => {
    seedDemo(d)
    const row = visibleMasjidRows(follower(d)).find((r) => r.slug === 'demo-somers-town-islamic-centre')!
    const maryam = { start: 2251, end: 2348 }
    const c = buildCard(rowToInfo(row), null, maryam)
    expect(c.portionMatch).not.toBeNull()
    expect(c.portionMatch!.n).toBeGreaterThanOrEqual(c.todayNight)
  })
})

describe('personal preferences', () => {
  it('gives genuine accounts no area and keeps the demo area on demo accounts only', async () => {
    const { loadPrefs } = await import('../src/server/prefs.server')
    seedDemo(d)
    const real = Number(d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('real@x.org', 'Real', 'x')`).run().lastInsertRowid)
    expect(loadPrefs(real).lat).toBeNull()
    const g = createGuest(d)
    expect(loadPrefs(g.userId).area).toMatch(/UCL/)
  })
})

describe('last year’s published details', () => {
  it('attaches only what a masjid published, with its source, to the matching OpenStreetMap listing', async () => {
    const { importDirectory } = await import('../src/server/directory.server')
    importDirectory(d, [{ osm: 'way/81349520', name: 'London Islamic Cultural Society', address: '389 Wightman Road, London', postcode: 'N8 0NA', lat: 51.587303, lng: -0.10925, website: '' }])
    const info = rowToInfo(visibleMasjidRows(undefined)[0])
    expect(info.lastYear![0].source).toMatch(/^https:\/\/londonislamicculturalsociety\.org/)
    expect(info.startTime).toBe('') // last year's time is never presented as this year's
  })
})

describe('rakaat from last Ramadan', () => {
  it('puts a reported rakaat count on the card and map data, and never on the 2027 schedule', async () => {
    const { importDirectory } = await import('../src/server/directory.server')
    importDirectory(d, [{ osm: 'node/5712073478', name: 'Muslim World League - London Office', address: '46 Goodge Street, London', postcode: 'W1T 4LU', lat: 51.519462, lng: -0.135911, website: '' }])
    const info = rowToInfo(visibleMasjidRows(undefined)[0])
    const c = buildCard(info, null, null)
    expect(c.rakaatLastYear).toBe(10)
    expect(c.listing).toBe('directory')
    expect(c.tonight).toBeNull()
  })
})

describe('estimated rakaat', () => {
  it('labels an estimate separately and never estimates for a reported masjid or a demo row', async () => {
    const { importDirectory } = await import('../src/server/directory.server')
    importDirectory(d, [
      { osm: 'node/5712073478', name: 'MWL', address: '', postcode: '', lat: 51.5, lng: -0.1, website: '' },
      { osm: 'way/55856263', name: 'Finsbury Park Mosque', address: '', postcode: '', lat: 51.56, lng: -0.1, website: '' },
      { osm: 'way/126483845', name: 'Brick Lane Jamme Masjid', address: '', postcode: '', lat: 51.52, lng: -0.07, website: '' },
      { osm: 'way/34832137', name: 'Islamic Centre of England', address: '', postcode: '', lat: 51.53, lng: -0.18, website: '' },
    ])
    const cards = Object.fromEntries(visibleMasjidRows(undefined).map((r) => [r.name, buildCard(rowToInfo(r), null, null)]))
    expect(cards['MWL'].rakaatLastYear).toBe(10)
    expect(cards['MWL'].rakaatEstimate).toBeNull()
    expect(cards['Finsbury Park Mosque'].rakaatEstimate).toBe(8)
    expect(cards['Brick Lane Jamme Masjid'].rakaatEstimate).toBe(20)
    expect(cards['Islamic Centre of England'].rakaatEstimate).toBeNull()
  })
})

describe('pruning listings', () => {
  it('removes unclaimed listings dropped from the file, but keeps claimed ones and demo rows', async () => {
    const { importDirectory, pruneDirectory } = await import('../src/server/directory.server')
    const a = { osm: 'node/1', name: 'Kept Masjid', address: '', postcode: '', lat: 51.5, lng: -0.1, website: '' }
    const b = { osm: 'node/2', name: 'Small Prayer Room', address: '', postcode: '', lat: 51.5, lng: -0.1, website: '' }
    const c = { osm: 'node/3', name: 'Claimed Masjid', address: '', postcode: '', lat: 51.5, lng: -0.1, website: '' }
    importDirectory(d, [a, b, c])
    seedDemo(d)
    const user = Number(d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('admin@x.org', 'A', 'x')`).run().lastInsertRowid)
    const claimed = (d.prepare(`SELECT id FROM masjids WHERE source_ref = 'node/3'`).get() as { id: number }).id
    d.prepare(`INSERT INTO masjid_members (masjid_id, user_id, role) VALUES (?, ?, 'admin')`).run(claimed, user)
    expect(pruneDirectory(d, [a])).toBe(1)
    expect(pruneDirectory(d, [])).toBe(0) // a missing file never wipes listings
    const names = (d.prepare('SELECT name FROM masjids WHERE is_demo = 0').all() as { name: string }[]).map((r) => r.name).sort()
    expect(names).toEqual(['Claimed Masjid', 'Kept Masjid'])
    expect(d.prepare('SELECT COUNT(*) AS n FROM masjids WHERE is_demo = 1').get()).toEqual({ n: 14 }) // 13 simulated schedules on real masajid + Al Demo Masjid
  })
})
