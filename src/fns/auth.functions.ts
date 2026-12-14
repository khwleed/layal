import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getRequestHeader } from '@tanstack/react-start/server'
import { claimGuestFollows, demoEnabled, endSession, hashPassword, myFollowSlugs, startSession, verifyPassword, viewerInfo } from '../server/auth.server'
import { allowGuest } from '../server/ratelimit.server'
import { db } from '../server/db.server'

export const getViewer = createServerFn({ method: 'GET' }).handler(async () => viewerInfo())

/** The masajid the visitor follows (from their account, or the guest cookie), for the app's navigation. */
export const getNavInfo = createServerFn({ method: 'GET' }).handler(async () => ({ follows: myFollowSlugs() }))

export const signup = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1, 'Please enter your name').max(80),
      email: z.email('Please enter a valid email').max(200),
      password: z.string().min(8, 'Password must be at least 8 characters').max(200),
    }),
  )
  .handler(async ({ data }) => {
    if (/@demo\.test$/i.test(data.email)) throw new Error('That email domain is reserved for the demo. Please use your own email.')
    const exists = db().prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)
    if (exists) throw new Error('An account with that email already exists. Try signing in.')
    const res = db()
      .prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
      .run(data.email, data.name, hashPassword(data.password))
    startSession(Number(res.lastInsertRowid))
    claimGuestFollows(Number(res.lastInsertRowid))
    return { ok: true }
  })

export const login = createServerFn({ method: 'POST' })
  .validator(z.object({ email: z.string().trim(), password: z.string() }))
  .handler(async ({ data }) => {
    const row = db().prepare('SELECT id, password_hash, is_demo FROM users WHERE email = ?').get(data.email) as
      | { id: number; password_hash: string; is_demo: number }
      | undefined
    if (!row || !verifyPassword(data.password, row.password_hash)) throw new Error('Email or password is incorrect.')
    // The shared demo accounts have a published password. On a public deployment everyone would share (and could
    // overwrite) them, so they are for local development only; visitors get a private guest copy instead.
    if (row.is_demo && process.env.NODE_ENV === 'production') throw new Error('Preview accounts are not available here. Use “Explore Ramadan” for your own private preview.')
    startSession(row.id)
    claimGuestFollows(row.id)
    return { ok: true }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  endSession()
  return { ok: true }
})

/** "Explore the demo": a throwaway guest account with a private, writable copy of one simulated masjid. */
export const startDemo = createServerFn({ method: 'POST' }).handler(async () => {
  if (!demoEnabled()) throw new Error('The demo is not enabled on this server.')
  const ip = (getRequestHeader('x-forwarded-for') ?? '').split(',')[0].trim() || 'local'
  if (!allowGuest(ip)) throw new Error('Too many demo sessions from this network. Please try again in a little while.')
  const { createGuest } = await import('../server/demo.server')
  const { userId, sandboxSlug } = createGuest()
  startSession(userId)
  claimGuestFollows(userId)
  return { sandboxSlug }
})
