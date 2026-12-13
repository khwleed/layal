import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { TOTAL_AYAHS } from '../lib/quran'
import { fallbackArabic } from '../server/quran-text.server'
import {
  RECITATION_ID,
  TAFSIRS,
  TRANSLATIONS,
  cacheStats,
  keyOf,
  ping,
  qfGet,
  qfConfig,
  qfConfigured,
  status,
  QfError,
  tafsirFor,
  versesInRange,
} from '../server/qf.server'

const ayah = z.number().int().min(1).max(TOTAL_AYAHS)

export type ReaderVerse = { id: number; key: string; arabic: string; translation: string | null; audioUrl: string | null }
export type ReaderChunk = {
  source: 'quran-foundation' | 'fallback'
  verses: ReaderVerse[]
  translationName: string | null
  /** Why Quran Foundation content isn't shown, when source is 'fallback'. */
  notice: string | null
  env: string | null
  recitationName: string | null
  /** False once Quran Foundation has refused tafsir for this app (missing scope), so the button can be hidden. */
  tafsirAvailable: boolean
}

let tafsirBlocked = false

/** Tafsir is offered only when the granted token scope can include it (or before any token is known). */
export function scopeAllowsTafsir(scope: string | null): boolean {
  if (!scope) return true
  const parts = scope.split(/\s+/)
  return parts.includes('content') || parts.includes('content.tafsir.read') || parts.includes('content.tafsirs.read')
}

/** Up to 50 verses for the reader: Quran Foundation first, labelled offline Arabic fallback otherwise. */
export const getQuranChunk = createServerFn({ method: 'GET' })
  .validator(z.object({ start: ayah, end: ayah, translation: z.enum(['en', 'en-2', 'ur', 'none']) }))
  .handler(async ({ data }): Promise<ReaderChunk> => {
    const end = Math.min(data.end, data.start + 49)
    if (end < data.start) throw new Error('Invalid range')
    const trId = data.translation === 'none' ? null : TRANSLATIONS[data.translation]
    if (qfConfigured()) {
      try {
        const p = await versesInRange(data.start, end, trId)
        return { source: 'quran-foundation', verses: p.verses, translationName: p.translationName, notice: null, env: p.env, recitationName: await recitationName(), tafsirAvailable: !tafsirBlocked && scopeAllowsTafsir(status.scope) }
      } catch (e) {
        console.error('[quran-foundation]', (e as Error).message)
        return fallback(data.start, end, 'Quran Foundation could not be reached just now, so only the Arabic text is shown from an offline copy.')
      }
    }
    return fallback(data.start, end, 'Quran Foundation is not connected on this server yet, so only the Arabic text is shown from an offline copy.')
  })

function fallback(start: number, end: number, notice: string): ReaderChunk {
  return {
    source: 'fallback',
    verses: fallbackArabic(start, end).map((v) => ({ id: v.id, key: keyOf(v.id), arabic: v.text, translation: null, audioUrl: null })),
    translationName: null,
    notice,
    env: null,
    recitationName: null,
    tafsirAvailable: false,
  }
}

/** The configured reciter's name, from the API's own resource list (never hard-coded). */
async function recitationName(): Promise<string | null> {
  try {
    const r = await qfGet<{ recitations: { id: number; reciter_name: string; style?: string | null }[] }>('/resources/recitations')
    const x = r.recitations.find((x) => x.id === RECITATION_ID)
    return x ? `${x.reciter_name}${x.style ? ` (${x.style})` : ''}` : null
  } catch {
    return null
  }
}

export const getTafsir = createServerFn({ method: 'GET' })
  .validator(z.object({ id: ayah, lang: z.enum(['en', 'ur']) }))
  .handler(async ({ data }) => {
    if (!qfConfigured()) return { ok: false as const, error: 'Tafsir needs the Quran Foundation connection, which is not configured on this server yet.' }
    try {
      return { ok: true as const, tafsir: await tafsirFor(data.id, TAFSIRS[data.lang]) }
    } catch (e) {
      if (e instanceof QfError && e.status === 403) {
        tafsirBlocked = true
        return { ok: false as const, error: 'Tafsir isn’t enabled for this app’s Quran Foundation access yet.' }
      }
      return { ok: false as const, error: `Could not load tafsir: ${(e as Error).message}` }
    }
  })

/** Public integration status, for the "About the Quran data" page. Never includes credentials. */
export const getQuranStatus = createServerFn({ method: 'GET' })
  .validator(z.object({ live: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const c = qfConfig()
    const configured = qfConfigured()
    const live = configured && data.live ? await ping() : null
    return {
      configured,
      env: c.env,
      apiBase: c.apiBase,
      translations: TRANSLATIONS,
      tafsirs: TAFSIRS,
      recitation: RECITATION_ID,
      lastSuccessAt: status.lastSuccessAt,
      lastError: status.lastError,
      requestsSinceStart: status.requests,
      scope: status.scope,
      cache: cacheStats(),
      live,
    }
  })
