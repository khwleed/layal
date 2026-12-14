// Quran Foundation Content API v4 client (server only).
//
// Auth: OAuth2 client credentials against the Quran Foundation auth server. The access token (1 hour) is kept in
// memory and refreshed shortly before it expires, or once after a 401. Credentials come only from environment
// variables and never reach the browser. Responses are cached in SQLite (Quran content does not change), so a page
// that has been read once keeps working if the API is briefly unavailable.
//
// Docs: https://api-docs.quran.foundation/docs/quickstart/
import { db } from './db.server'
import { TOTAL_AYAHS, fromAyahId, surahs, toAyahId } from '../lib/quran'

export type QfEnv = 'prelive' | 'production'

export function qfConfig() {
  const env: QfEnv = process.env.QF_ENV === 'production' ? 'production' : 'prelive'
  return {
    env,
    // trim(): pasted keys often carry invisible characters (e.g. U+2028 from a web page) that make the client "unknown".
    clientId: (process.env.QF_CLIENT_ID ?? '').trim(),
    clientSecret: (process.env.QF_CLIENT_SECRET ?? '').trim(),
    scope: process.env.QF_SCOPE ?? '',
    authBase: process.env.QF_AUTH_URL ?? (env === 'production' ? 'https://oauth2.quran.foundation' : 'https://prelive-oauth2.quran.foundation'),
    apiBase: process.env.QF_API_URL ?? (env === 'production' ? 'https://apis.quran.foundation' : 'https://apis-prelive.quran.foundation'),
    audioBase: process.env.QF_AUDIO_URL ?? 'https://verses.quran.com/',
  }
}

export const qfConfigured = () => {
  const c = qfConfig()
  return !!(c.clientId && c.clientSecret)
}

/** Translations offered in the reader. Names shown to users come from the API response, not from this list. */
export const TRANSLATIONS = {
  en: Number(process.env.QF_TRANSLATION_EN ?? 20), // Saheeh International
  'en-2': Number(process.env.QF_TRANSLATION_EN_2 ?? 85), // M.A.S. Abdel Haleem
  ur: Number(process.env.QF_TRANSLATION_UR ?? 97), // Tafheem-ul-Quran (Maududi)
} as const
export type TranslationKey = keyof typeof TRANSLATIONS
export const TAFSIRS = {
  en: Number(process.env.QF_TAFSIR_EN ?? 169), // Ibn Kathir (abridged), English
  ur: Number(process.env.QF_TAFSIR_UR ?? 160), // Ibn Kathir, Urdu
} as const
export const RECITATION_ID = Number(process.env.QF_RECITATION ?? 7) // Mishari Rashid al-Afasy
/** Reciters offered in the reader. Names always come from the API's own resource list, never from here. */
export const RECITATION_CHOICES = [7, 2, 1, 6, 9, 3, 4, 5, 10]

// ---------------------------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------------------------

type Fetch = typeof fetch
let fetchImpl: Fetch = (...a) => fetch(...a)
/** For tests. */
export function setQfFetch(f: Fetch | undefined) {
  fetchImpl = f ?? ((...a) => fetch(...a))
  token = null
  workingScope = null
}

/** The same (test-replaceable) fetch, for the Quran ID client in quranid.server.ts. */
export const qfFetch: Fetch = (...a) => fetchImpl(...a)
export const QF_USER_AGENT = 'taraweeh-tracker/1.0 (+https://github.com/khwleed/taraweeh-tracker)'

let token: { value: string; expiresAt: number } | null = null
export const status = { lastSuccessAt: null as string | null, lastError: null as string | null, requests: 0, scope: null as string | null }

export class QfError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message)
  }
}

// Quran Foundation's edge rejects requests without a recognisable User-Agent.
const USER_AGENT = 'taraweeh-tracker/1.0 (+https://github.com/khwleed/taraweeh-tracker)'

/** Scopes to try, broadest first. Clients are granted different scope sets, so we fall back on invalid_scope. */
const SCOPE_CANDIDATES = ['content', 'content.quran.read content.audio.read content.tafsirs.read content.translations.read', 'content.quran.read content.audio.read content.tafsirs.read', 'content.quran.read content.audio.read content.translation.read content.tafsir.read content.resources.read', 'content.quran.read content.audio.read', 'content.quran.read']
let workingScope: string | null = null

async function requestToken(scope: string): Promise<Response> {
  const c = qfConfig()
  return fetchImpl(`${c.authBase}/oauth2/token`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      Authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope }).toString(),
    signal: AbortSignal.timeout(10_000),
  })
}

async function getToken(force = false): Promise<string> {
  if (!qfConfigured()) throw new QfError('Quran Foundation API credentials are not configured (QF_CLIENT_ID, QF_CLIENT_SECRET).')
  if (!force && token && token.expiresAt > Date.now() + 60_000) return token.value
  const c = qfConfig()
  const candidates = c.scope ? [c.scope] : workingScope ? [workingScope] : SCOPE_CANDIDATES
  let res!: Response
  for (const scope of candidates) {
    res = await requestToken(scope)
    if (res.ok) {
      workingScope = scope
      status.scope = scope
      break
    }
    if (res.status !== 400) break // only invalid_scope is worth retrying with a narrower scope
  }
  if (!res.ok) throw new QfError(`Quran Foundation token request failed (${res.status})`, res.status)
  const body = (await res.json()) as { access_token: string; expires_in?: number }
  if (!body.access_token) throw new QfError('Quran Foundation token response had no access_token')
  token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 }
  return token.value
}

const CACHE_TTL = 30 * 86400_000

function cacheGet(key: string): unknown | undefined {
  try {
    const row = db().prepare('SELECT body, fetched_at FROM qf_cache WHERE key = ?').get(key) as { body: string; fetched_at: number } | undefined
    if (row && Date.now() - row.fetched_at < CACHE_TTL) return JSON.parse(row.body)
  } catch {}
  return undefined
}
function cachePut(key: string, value: unknown) {
  try {
    db().prepare('INSERT OR REPLACE INTO qf_cache (key, body, fetched_at) VALUES (?, ?, ?)').run(key, JSON.stringify(value), Date.now())
  } catch {}
}

/** GET a Content API path (relative to /content/api/v4), with caching, auth and one retry on 401. */
export async function qfGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const c = qfConfig()
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v))
  const url = `${c.apiBase}/content/api/v4${path}${qs.size ? `?${qs}` : ''}`
  const cacheKey = `${c.env}:${path}?${qs}`
  const hit = cacheGet(cacheKey)
  if (hit !== undefined) return hit as T
  for (let attempt = 0; attempt < 2; attempt++) {
    const t = await getToken(attempt > 0)
    status.requests++
    let res: Response
    try {
      res = await fetchImpl(url, { headers: { 'x-auth-token': t, 'x-client-id': c.clientId, Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(12_000) })
    } catch (e) {
      status.lastError = `Network error: ${(e as Error).message}`
      throw new QfError('Could not reach the Quran Foundation API')
    }
    if (res.status === 401 && attempt === 0) continue
    if (!res.ok) {
      status.lastError = `${res.status} for ${path}`
      throw new QfError(`Quran Foundation API returned ${res.status}`, res.status)
    }
    const body = (await res.json()) as T
    status.lastSuccessAt = new Date().toISOString()
    status.lastError = null
    cachePut(cacheKey, body)
    return body
  }
  throw new QfError('Quran Foundation API authorisation failed')
}

// ---------------------------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------------------------

type ApiVerse = {
  verse_key: string
  text_uthmani?: string
  page_number?: number
  juz_number?: number
  audio?: { url?: string } | null
  translations?: { resource_id: number; resource_name?: string; text: string }[]
}
type ApiVerses = { verses: ApiVerse[]; pagination?: { next_page: number | null } }

export type Verse = {
  id: number // global ayah id, 1..6236
  key: string // "2:255"
  arabic: string
  translation: string | null
  audioUrl: string | null
  page: number | null
}

export type Passage = {
  source: 'quran-foundation'
  env: QfEnv
  verses: Verse[]
  translationName: string | null
  translationId: number | null
  recitationId: number
}

export const keyOf = (id: number) => {
  const r = fromAyahId(id)
  return `${r.surah}:${r.ayah}`
}
export function idOfKey(key: string): number {
  const [s, a] = key.split(':').map(Number)
  return toAyahId(s, a)
}

/** Strip footnote markers and any markup from translation text. */
export function cleanTranslation(html: string): string {
  return decodeEntities(html.replace(/<sup[^>]*>.*?<\/sup>/gi, '').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

function decodeEntities(s: string) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
}

/** Tafsir HTML → plain paragraphs (no markup is passed to the browser). */
export function tafsirParagraphs(html: string): string[] {
  return decodeEntities(
    html
      .replace(/<\/(p|h\d|div|li)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
}

export function audioUrl(raw: string | undefined | null): string | null {
  if (!raw) return null
  if (/^https?:\/\//.test(raw)) return raw
  if (raw.startsWith('//')) return `https:${raw}`
  return qfConfig().audioBase.replace(/\/?$/, '/') + raw.replace(/^\//, '')
}

/**
 * Verses start..end (global ids, inclusive, at most 50) with Uthmani text, one translation and ayah audio.
 * The returned verse keys are checked against the requested range, so ids can never drift.
 */
export async function versesInRange(start: number, end: number, translationId: number | null, recitationId: number = RECITATION_ID): Promise<Passage> {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > TOTAL_AYAHS || end < start) throw new QfError('Invalid range')
  if (end - start >= 50) throw new QfError('At most 50 verses per request')
  const params = {
    fields: 'text_uthmani,page_number,juz_number',
    translations: translationId ?? undefined,
    translation_fields: translationId ? 'resource_name,language_name' : undefined,
    audio: recitationId,
    per_page: 50,
  }
  let verses: ApiVerse[]
  try {
    const res = await qfGet<ApiVerses>('/verses/by_range', { ...params, from: keyOf(start), to: keyOf(end) })
    verses = res.verses
  } catch (e) {
    if (!(e instanceof QfError) || e.status !== 404) throw e
    verses = await byChapter(start, end, params)
  }
  const out: Verse[] = verses
    .map((v) => {
      const t = v.translations?.find((x) => translationId === null || x.resource_id === translationId) ?? v.translations?.[0]
      return {
        id: idOfKey(v.verse_key),
        key: v.verse_key,
        arabic: v.text_uthmani ?? '',
        translation: t ? cleanTranslation(t.text) : null,
        audioUrl: audioUrl(v.audio?.url),
        page: v.page_number ?? null,
      }
    })
    .filter((v) => v.id >= start && v.id <= end)
    .sort((a, b) => a.id - b.id)
  if (out.length !== end - start + 1 || out.some((v, i) => v.id !== start + i || !v.arabic))
    throw new QfError(`Quran Foundation returned an incomplete range (${out.length} of ${end - start + 1} verses)`)
  const name = verses.find((v) => v.translations?.length)?.translations?.[0]?.resource_name ?? null
  return { source: 'quran-foundation', env: qfConfig().env, verses: out, translationName: name, translationId, recitationId }
}

/** Fallback for deployments where /verses/by_range is unavailable: page through /verses/by_chapter. */
async function byChapter(start: number, end: number, params: Record<string, string | number | undefined>): Promise<ApiVerse[]> {
  const out: ApiVerse[] = []
  const a = fromAyahId(start)
  const b = fromAyahId(end)
  for (let s = a.surah; s <= b.surah; s++) {
    const first = s === a.surah ? a.ayah : 1
    const last = s === b.surah ? b.ayah : surahs[s - 1].ayahs
    for (let page = Math.floor((first - 1) / 50) + 1; (page - 1) * 50 < last; page++) {
      const res = await qfGet<ApiVerses>(`/verses/by_chapter/${s}`, { ...params, page })
      out.push(...res.verses)
    }
  }
  return out
}

export type Tafsir = { key: string; tafsirId: number; name: string | null; paragraphs: string[]; source: 'quran-foundation' }

export async function tafsirFor(id: number, tafsirId: number): Promise<Tafsir> {
  const key = keyOf(id)
  const res = await qfGet<{ tafsir: { text: string; resource_name?: string; translated_name?: { name: string } } }>(`/tafsirs/${tafsirId}/by_ayah/${key}`)
  return {
    key,
    tafsirId,
    name: res.tafsir?.resource_name ?? res.tafsir?.translated_name?.name ?? null,
    paragraphs: tafsirParagraphs(res.tafsir?.text ?? ''),
    source: 'quran-foundation',
  }
}

/** A cheap live call used by the status page: the list of chapters. */
export async function ping(): Promise<{ ok: boolean; chapters?: number; error?: string }> {
  try {
    const r = await qfGet<{ chapters: unknown[] }>('/chapters')
    return { ok: true, chapters: r.chapters.length }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

export function cacheStats() {
  try {
    const r = db().prepare('SELECT COUNT(*) AS n, MAX(fetched_at) AS last FROM qf_cache').get() as { n: number; last: number | null }
    return { entries: r.n, lastFetchedAt: r.last ? new Date(r.last).toISOString() : null }
  } catch {
    return { entries: 0, lastFetchedAt: null }
  }
}
