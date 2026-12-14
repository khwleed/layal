import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '../server/auth.server'
import { db } from '../server/db.server'
import { TOTAL_AYAHS } from '../lib/quran'
import { roundCoord } from '../lib/prefs'
import { storePrefs } from '../server/prefs.server'
import { syncInBackground } from '../server/quranid.server'

/** Save the person's area and practical preferences. Coordinates are rounded to about 1 km before storing. */
export const savePrefs = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      area: z.string().trim().max(80),
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
      radiusKm: z.number().min(0.5).max(200).nullable(),
      rakaat: z.enum(['any', '8', '10', '20']),
      sisters: z.boolean(),
      wheelchair: z.boolean(),
      maxMinutes: z.number().int().min(20).max(240).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const user = requireUser()
    const hasLoc = data.lat !== null && data.lng !== null
    storePrefs(user.id, { ...data, lat: hasLoc ? roundCoord(data.lat!) : null, lng: hasLoc ? roundCoord(data.lng!) : null, area: hasLoc ? data.area : '' })
    return { ok: true }
  })

const range = z
  .object({ start: z.number().int().min(1).max(TOTAL_AYAHS), end: z.number().int().min(1).max(TOTAL_AYAHS) })
  .refine((r) => r.end >= r.start, 'The end must come after the start')

/** Personal reading, kept separate from Taraweeh attendance. */
export const addReading = createServerFn({ method: 'POST' })
  .validator(range)
  .handler(async ({ data }) => {
    const user = requireUser()
    db().prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, ?, ?)').run(user.id, data.start, data.end)
    syncInBackground(user.id) // if they connected Quran ID, save their new position there too
    return { ok: true }
  })

export const deleteReading = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.number().int() }))
  .handler(async ({ data }) => {
    const user = requireUser()
    db().prepare('DELETE FROM reading_log WHERE id = ? AND user_id = ?').run(data.id, user.id)
    return { ok: true }
  })

export const savePortion = createServerFn({ method: 'POST' })
  .validator(z.object({ start: z.number().int().min(1).max(TOTAL_AYAHS), end: z.number().int().min(1).max(TOTAL_AYAHS), label: z.string().trim().max(120) }))
  .handler(async ({ data }) => {
    const user = requireUser()
    if (data.end < data.start) throw new Error('Invalid range')
    const exists = db().prepare('SELECT 1 FROM saved_portions WHERE user_id = ? AND start_ayah = ? AND end_ayah = ?').get(user.id, data.start, data.end)
    if (!exists) db().prepare('INSERT INTO saved_portions (user_id, start_ayah, end_ayah, label) VALUES (?, ?, ?, ?)').run(user.id, data.start, data.end, data.label)
    return { ok: true }
  })

export const deleteSaved = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.number().int() }))
  .handler(async ({ data }) => {
    const user = requireUser()
    db().prepare('DELETE FROM saved_portions WHERE id = ? AND user_id = ?').run(data.id, user.id)
    return { ok: true }
  })
