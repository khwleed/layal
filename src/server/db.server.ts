import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const DB_PATH = resolve(process.env.DATABASE_PATH ?? 'data/taraweeh.db')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS masjids (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  taraweeh_time TEXT NOT NULL DEFAULT '',
  rakaat INTEGER NOT NULL DEFAULT 20,
  witr INTEGER NOT NULL DEFAULT 3,
  ramadan_year INTEGER NOT NULL,
  first_night_date TEXT NOT NULL,          -- ISO date of the evening of the first Taraweeh
  preset TEXT NOT NULL,
  snap TEXT NOT NULL,
  start_ayah INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS masjid_members (
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'imam')),
  PRIMARY KEY (masjid_id, user_id)
);
CREATE TABLE IF NOT EXISTS nights (
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  planned_end INTEGER,
  actual_end INTEGER,
  cancelled INTEGER NOT NULL DEFAULT 0,
  rakaat INTEGER,                          -- override for this night
  imam_name TEXT,
  note TEXT,
  note_author TEXT,
  note_updated_at TEXT,
  PRIMARY KEY (masjid_id, n)
);
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY,
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS changes (
  id INTEGER PRIMARY KEY,
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  summary TEXT NOT NULL,
  public INTEGER NOT NULL DEFAULT 0,       -- shown to followers as a schedule update
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS follows (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, masjid_id)
);
CREATE TABLE IF NOT EXISTS attendance (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  masjid_id INTEGER NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  PRIMARY KEY (user_id, masjid_id, n)
);
`

// ---------------------------------------------------------------------------------------------
// Additive migrations. Each step only adds tables or nullable/defaulted columns, so it is safe to run
// against an existing database and idempotent (columns are added only when missing).
// ---------------------------------------------------------------------------------------------

const NEW_TABLES = `
CREATE TABLE IF NOT EXISTS reading_log (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_ayah INTEGER NOT NULL,
  end_ayah INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS saved_portions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_ayah INTEGER NOT NULL,
  end_ayah INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS info_requests (
  id INTEGER PRIMARY KEY,
  masjid_id INTEGER REFERENCES masjids(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('correction', 'claim', 'listing')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS qf_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
-- Quran ID (Quran Foundation OAuth2). One optional connection per user; "sub" is Quran Foundation's stable user id.
-- Tokens are stored encrypted (see src/server/quranid.server.ts), never in plain text.
CREATE TABLE IF NOT EXISTS qf_connections (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sub TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',      -- active | expired (refresh failed: sign in with Quran ID again)
  last_sync_at TEXT,
  last_sync_ref TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- A sign-in in flight. Keyed by the hash of the OAuth "state"; the browser holds the matching state in a cookie.
CREATE TABLE IF NOT EXISTS qf_oauth_pending (
  state_hash TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  return_to TEXT NOT NULL DEFAULT '/',
  user_id INTEGER,                              -- set when an already signed-in person is connecting Quran ID
  scope_step INTEGER NOT NULL DEFAULT 0,        -- index into the scope ladder (see quranid.server.ts)
  created_at INTEGER NOT NULL
);
`

/** Columns added to existing tables, as [table, column, definition]. */
const NEW_COLUMNS: [string, string, string][] = [
  ['masjids', 'lat', 'REAL'],
  ['masjids', 'lng', 'REAL'],
  ['masjids', 'postcode', "TEXT NOT NULL DEFAULT ''"],
  ['masjids', 'start_time', "TEXT NOT NULL DEFAULT ''"], // HH:MM, 24h, for sorting and filtering
  ['masjids', 'duration_min', 'INTEGER'], // typical length of Taraweeh + witr, from the masjid
  ['masjids', 'sisters', "TEXT NOT NULL DEFAULT 'unknown'"], // yes | no | unknown
  ['masjids', 'sisters_note', "TEXT NOT NULL DEFAULT ''"],
  ['masjids', 'wheelchair', "TEXT NOT NULL DEFAULT 'unknown'"],
  ['masjids', 'parking', "TEXT NOT NULL DEFAULT 'unknown'"],
  ['masjids', 'capacity', 'INTEGER'],
  ['masjids', 'typical_attendance', 'INTEGER'],
  ['masjids', 'attendance_basis', "TEXT NOT NULL DEFAULT ''"], // masjid-estimate | headcount | historical
  ['masjids', 'attendance_note', "TEXT NOT NULL DEFAULT ''"],
  ['masjids', 'attendance_updated_at', 'TEXT'],
  ['masjids', 'website', "TEXT NOT NULL DEFAULT ''"],
  ['masjids', 'affiliation', "TEXT NOT NULL DEFAULT ''"], // only as provided by the institution
  ['masjids', 'listing', "TEXT NOT NULL DEFAULT 'participating'"], // participating | directory
  ['masjids', 'verification', "TEXT NOT NULL DEFAULT 'unverified'"], // unverified | pending | verified
  ['masjids', 'verified_at', 'TEXT'],
  ['masjids', 'info_updated_at', 'TEXT'],
  ['masjids', 'schedule_updated_at', 'TEXT'],
  ['masjids', 'is_demo', 'INTEGER NOT NULL DEFAULT 0'],
  ['masjids', 'sandbox_user', 'INTEGER'], // set for a private demo copy owned by one guest
  ['masjids', 'sandbox_of', 'INTEGER'], // the shared demo masjid this private copy replaces
  ['users', 'is_demo', 'INTEGER NOT NULL DEFAULT 0'],
  ['attendance', 'heard_end', 'INTEGER'], // partial attendance: last ayah heard (null = whole night)
  ['attendance', 'heard_rakaat', 'INTEGER'],
  ['attendance', 'created_at', 'TEXT'],
  // Reviewer privileges are granted only from the server console (scripts/grant-reviewer.ts), never by email allowlist.
  ['users', 'site_role', "TEXT NOT NULL DEFAULT ''"], // '' | reviewer
  // The range a night was expected to cover when someone recorded attending it before the masjid confirmed it.
  // Later re-plans then cannot silently rewrite that person's history; a masjid confirmation still takes precedence.
  ['attendance', 'snap_start', 'INTEGER'],
  ['attendance', 'snap_end', 'INTEGER'],
  ['attendance', 'heard_exact', 'INTEGER NOT NULL DEFAULT 0'], // 1 when the person chose their exact last verse
  // Personal area and practical preferences (private; location rounded to ~1 km).
  ['users', 'pref_area', "TEXT NOT NULL DEFAULT ''"],
  ['users', 'pref_lat', 'REAL'],
  ['users', 'pref_lng', 'REAL'],
  ['users', 'pref_radius_km', 'REAL'],
  ['users', 'pref_rakaat', "TEXT NOT NULL DEFAULT 'any'"], // any | 8 | 20
  ['users', 'pref_sisters', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'pref_wheelchair', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'pref_max_minutes', 'INTEGER'],
  // Where a listing came from: 'osm' rows are real masajid imported from OpenStreetMap as unclaimed listings.
  ['masjids', 'source', "TEXT NOT NULL DEFAULT ''"],
  ['masjids', 'source_ref', 'TEXT'],
  // Quran ID: the page the sign-in button was on, so Cancel or a failure goes back there (not to a page that needs sign-in).
  ['qf_oauth_pending', 'from_path', "TEXT NOT NULL DEFAULT ''"],
]

export function migrate(d: Database.Database) {
  d.exec(SCHEMA)
  d.exec(NEW_TABLES)
  for (const [table, column, def] of NEW_COLUMNS) {
    const cols = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!cols.some((c) => c.name === column)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`)
  }
  d.exec(`CREATE INDEX IF NOT EXISTS masjids_geo ON masjids (lat, lng)`)
  d.pragma('user_version = 3')
}

export function openDb(path: string): Database.Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const d = new Database(path)
  if (path !== ':memory:') d.pragma('journal_mode = WAL')
  d.pragma('foreign_keys = ON')
  migrate(d)
  return d
}

let instance: Database.Database | undefined

export function db(): Database.Database {
  if (!instance) instance = openDb(DB_PATH)
  return instance
}

/** For tests: swap in another database (e.g. in-memory). */
export function setDbForTesting(d: Database.Database | undefined) {
  instance = d
}

export const DB_FILE = DB_PATH
