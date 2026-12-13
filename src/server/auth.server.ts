import { createHash, randomBytes } from 'node:crypto'
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { db } from './db.server'
import { hashPassword, verifyPassword } from './password.server'

export { hashPassword, verifyPassword }

const COOKIE = 'tt_session'
const SESSION_DAYS = 60

export type User = { id: number; email: string; name: string }
export type Viewer = User & { manages: boolean; isDemo: boolean; siteAdmin: boolean }

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export function startSession(userId: number) {
  const token = randomBytes(32).toString('base64url')
  const expires = Date.now() + SESSION_DAYS * 86400_000
  db().prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, expires)
  setCookie(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
}

export function endSession() {
  const token = getCookie(COOKIE)
  if (token) db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token))
  deleteCookie(COOKIE, { path: '/' })
}

export function currentUser(): User | null {
  const token = getCookie(COOKIE)
  if (!token) return null
  const row = db()
    .prepare(
      `SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as (User & { expires_at: number }) | undefined
  if (!row || row.expires_at < Date.now()) return null
  return { id: row.id, email: row.email, name: row.name }
}

export function requireUser(): User {
  const user = currentUser()
  if (!user) throw new Error('Please sign in first.')
  return user
}

export type Role = 'admin' | 'imam'

export function roleIn(masjidId: number, userId: number): Role | null {
  const row = db().prepare('SELECT role FROM masjid_members WHERE masjid_id = ? AND user_id = ?').get(masjidId, userId) as
    | { role: Role }
    | undefined
  return row?.role ?? null
}

/** Throws unless the signed-in user has one of the given roles at the masjid. */
export function requireRole(masjidId: number, roles: Role[] = ['admin']): { user: User; role: Role } {
  const user = requireUser()
  const role = roleIn(masjidId, user.id)
  if (!role || !roles.includes(role)) throw new Error('You do not have permission to do that for this masjid.')
  // Demo accounts may only change their own private sandbox copy, never a shared or genuine listing.
  if (isDemoUser(user.id)) {
    const m = db().prepare('SELECT sandbox_user FROM masjids WHERE id = ?').get(masjidId) as { sandbox_user: number | null } | undefined
    if (m?.sandbox_user !== user.id) throw new Error('Demo accounts can only change their own private copy. Use “Explore the demo” to get one.')
  }
  return { user, role }
}

/**
 * Site reviewers (verification, correction requests). The role lives on the user row and is granted only from the
 * server console with `npm run grant:reviewer -- <email>`. Signup does not verify email ownership, so an email
 * allowlist would let anyone register a listed address and become a reviewer.
 */
export function isSiteAdmin(user: User | null): boolean {
  if (!user) return false
  const row = db().prepare('SELECT site_role, is_demo FROM users WHERE id = ?').get(user.id) as { site_role: string; is_demo: number } | undefined
  return !!row && row.site_role === 'reviewer' && !row.is_demo
}

export function isDemoUser(userId: number): boolean {
  return !!(db().prepare('SELECT is_demo FROM users WHERE id = ?').get(userId) as { is_demo: number } | undefined)?.is_demo
}

/** Demo is on only when DEMO_MODE=1, or outside production (local development and tests). */
export function demoEnabled(): boolean {
  return process.env.DEMO_MODE === '1' || process.env.NODE_ENV !== 'production'
}

export function viewerInfo(): Viewer | null {
  const u = currentUser()
  if (!u) return null
  const manages = !!db().prepare('SELECT 1 FROM masjid_members WHERE user_id = ? LIMIT 1').get(u.id)
  const isDemo = !!(db().prepare('SELECT is_demo FROM users WHERE id = ?').get(u.id) as { is_demo: number } | undefined)?.is_demo
  return { ...u, manages, isDemo, siteAdmin: isSiteAdmin(u) }
}
