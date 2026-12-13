import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { currentUser, isSiteAdmin, requireUser } from '../server/auth.server'
import { db } from '../server/db.server'
import { findMasjid, logChange } from '../server/masjid.server'

/** Public: suggest a correction, claim a listing, or ask for a new one. Contact details are only visible to reviewers. */
export const submitInfoRequest = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      slug: z.string().max(80).optional(),
      kind: z.enum(['correction', 'claim', 'listing']),
      name: z.string().trim().min(2, 'Please enter your name').max(80),
      contact: z.string().trim().min(5, 'Please give an email or phone number').max(120),
      role: z.string().trim().max(80),
      message: z.string().trim().min(5, 'Please describe what should change').max(2000),
      website: z.string().max(0).optional(), // honeypot: must stay empty
    }),
  )
  .handler(async ({ data }) => {
    const masjidId = data.slug ? findMasjid(data.slug).id : null
    const user = currentUser()
    const recent = db().prepare(`SELECT COUNT(*) AS n FROM info_requests WHERE contact = ? AND created_at > datetime('now', '-1 hour')`).get(data.contact) as { n: number }
    if (recent.n >= 5) throw new Error('Thanks, we already have several requests from you. We’ll be in touch.')
    db()
      .prepare('INSERT INTO info_requests (masjid_id, kind, name, contact, role, message, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(masjidId, data.kind, data.name, data.contact, data.role, data.message, user?.id ?? null)
    return { ok: true }
  })

function requireSiteAdmin() {
  const user = requireUser()
  if (!isSiteAdmin(user)) throw new Error('Only reviewers can do that.')
  return user
}

export const getReviewQueue = createServerFn({ method: 'GET' }).handler(async () => {
  requireSiteAdmin()
  const requests = db()
    .prepare(
      `SELECT r.id, r.kind, r.name, r.contact, r.role, r.message, r.status, r.created_at AS createdAt, m.slug, m.name AS masjidName
       FROM info_requests r LEFT JOIN masjids m ON m.id = r.masjid_id ORDER BY r.status = 'open' DESC, r.id DESC LIMIT 200`,
    )
    .all() as { id: number; kind: string; name: string; contact: string; role: string; message: string; status: string; createdAt: string; slug: string | null; masjidName: string | null }[]
  const unverified = db()
    .prepare(`SELECT slug, name, verification, listing FROM masjids WHERE verification != 'verified' AND sandbox_user IS NULL ORDER BY verification = 'pending' DESC, name LIMIT 200`)
    .all() as { slug: string; name: string; verification: string; listing: string }[]
  return { requests, unverified }
})

export const resolveRequest = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.number().int(), status: z.enum(['resolved', 'rejected', 'open']) }))
  .handler(async ({ data }) => {
    requireSiteAdmin()
    db().prepare('UPDATE info_requests SET status = ? WHERE id = ?').run(data.status, data.id)
    return { ok: true }
  })

export const setVerification = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string(), verification: z.enum(['unverified', 'pending', 'verified']) }))
  .handler(async ({ data }) => {
    const user = requireSiteAdmin()
    const m = findMasjid(data.slug)
    db()
      .prepare(`UPDATE masjids SET verification = ?, verified_at = CASE WHEN ? = 'verified' THEN datetime('now') ELSE NULL END WHERE id = ?`)
      .run(data.verification, data.verification, m.id)
    logChange(m.id, user.name, `Profile marked ${data.verification} by a reviewer`)
    return { ok: true }
  })
