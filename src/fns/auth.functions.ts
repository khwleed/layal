import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { currentUser, endSession, hashPassword, startSession, verifyPassword } from '../server/auth.server'
import { db } from '../server/db.server'

export const getViewer = createServerFn({ method: 'GET' }).handler(async () => currentUser())

export const signup = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1, 'Please enter your name').max(80),
      email: z.email('Please enter a valid email').max(200),
      password: z.string().min(8, 'Password must be at least 8 characters').max(200),
    }),
  )
  .handler(async ({ data }) => {
    const exists = db().prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)
    if (exists) throw new Error('An account with that email already exists. Try signing in.')
    const res = db()
      .prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
      .run(data.email, data.name, hashPassword(data.password))
    startSession(Number(res.lastInsertRowid))
    return { ok: true }
  })

export const login = createServerFn({ method: 'POST' })
  .validator(z.object({ email: z.string().trim(), password: z.string() }))
  .handler(async ({ data }) => {
    const row = db().prepare('SELECT id, password_hash FROM users WHERE email = ?').get(data.email) as
      | { id: number; password_hash: string }
      | undefined
    if (!row || !verifyPassword(data.password, row.password_hash)) throw new Error('Email or password is incorrect.')
    startSession(row.id)
    return { ok: true }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  endSession()
  return { ok: true }
})

/** "Explore the demo": a throwaway guest account with a private, writable copy of one simulated masjid. */
export const startDemo = createServerFn({ method: 'POST' }).handler(async () => {
  const { createGuest } = await import('../server/demo.server')
  const { userId, sandboxSlug } = createGuest()
  startSession(userId)
  return { sandboxSlug }
})
