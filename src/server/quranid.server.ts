// Quran ID: sign in with a Quran Foundation account (OAuth 2.0 Authorization Code + PKCE, OpenID Connect).
//
// Why it exists: so a worshipper's progress through the Quran can follow them to Quran.com and other Quran Foundation
// apps. It is OPTIONAL. Nothing in Taraweeh Tracker requires it; guests and password accounts work exactly as before.
//
// Shape of the flow (a confidential "Backend/server" app, so the client secret stays on this server):
//   1. GET /auth/quran-id/start      -> beginAuthorization(): make state + nonce + PKCE, remember them, redirect to Quran ID
//   2. (the person signs in and consents on Quran ID's own hosted pages)
//   3. GET /auth/quran-id/callback   -> completeAuthorization(): check state, exchange the code, read the ID token,
//                                       link or create the account, start our own session cookie
//   4. later: syncProgress() calls the User API with the stored (encrypted) token, refreshing it when needed
//
// Keep Content API tokens (client_credentials, qf.server.ts) and user tokens (here) apart: they are different grants.
// Docs: https://api-docs.quran.foundation/docs/tutorials/oidc/getting-started-with-oauth2/
//       https://api-docs.quran.foundation/docs/tutorials/oidc/user-apis-quickstart/
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { db } from './db.server'
import { QF_USER_AGENT, qfConfig, qfConfigured, qfFetch } from './qf.server'
import { fromAyahId } from '../lib/quran'

export const QID_COOKIE = 'tt_qid'
export const CALLBACK_PATH = '/auth/quran-id/callback'
const PENDING_TTL_MS = 10 * 60_000

/**
 * Scopes to ask for, most useful first. `reading_session` lets us save the person's latest reading position to their
 * Quran ID. Production User API scopes need Quran Foundation's approval, so if the authorization server answers
 * `invalid_scope` we automatically retry with the next, narrower set instead of showing an error. Override with
 * QF_USER_SCOPE (a single exact set, no fallback).
 */
export function scopeLadder(): string[] {
  const forced = process.env.QF_USER_SCOPE?.trim()
  if (forced) return [forced]
  return ['openid offline_access reading_session', 'openid offline_access']
}

export const canSyncProgress = (scope: string) => scope.split(/\s+/).some((s) => s === 'reading_session' || s === 'reading_session.create')

export const sha256hex = (s: string) => createHash('sha256').update(s).digest('hex')
const b64url = (b: Buffer) => b.toString('base64url')

export function pkcePair() {
  const verifier = b64url(randomBytes(32))
  return { verifier, challenge: b64url(createHash('sha256').update(verifier).digest()) }
}

/** Only same-site relative paths, so the callback can never be turned into an open redirect. */
export function safeReturnTo(r: string | null | undefined, fallback = '/'): string {
  // Browsers drop tabs and newlines inside URLs, so "/\t/evil.com" would become "//evil.com": refuse all control characters.
  if (!r || /[\x00-\x1f\x7f\\]/.test(r) || !r.startsWith('/') || r.startsWith('//')) return fallback
  const u = new URL(r, 'http://same-origin.invalid')
  if (u.origin !== 'http://same-origin.invalid') return fallback
  // Check the normalised result too: "/.//evil.com" and "/a/..//evil.com" both come out as "//evil.com".
  const out = u.pathname + u.search + u.hash
  if (!out.startsWith('/') || out.startsWith('//') || out.startsWith('/\\')) return fallback
  return out
}

// ---------------------------------------------------------------------------------------------
// Token encryption at rest (AES-256-GCM). The key is derived from a server secret; without it the stored tokens are useless.
// ---------------------------------------------------------------------------------------------

function key(): Buffer {
  const secret = process.env.SESSION_SECRET || qfConfig().clientSecret
  if (!secret) throw new Error('Quran ID needs QF_CLIENT_SECRET (or SESSION_SECRET) to protect stored tokens.')
  return createHash('sha256').update('taraweeh-quran-id-v1:' + secret).digest()
}

export function seal(plain: string): string {
  if (!plain) return ''
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', b64url(iv), b64url(c.getAuthTag()), b64url(ct)].join('.')
}

export function unseal(sealed: string): string {
  if (!sealed) return ''
  const [v, iv, tag, ct] = sealed.split('.')
  if (v !== 'v1') throw new Error('Unknown token format')
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'))
  d.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8')
}

// ---------------------------------------------------------------------------------------------
// Step 1: start
// ---------------------------------------------------------------------------------------------

/** The redirect URI registered in the Quran Foundation Developer Console. It must match exactly. */
export function redirectUriFor(req: Request): string {
  if (process.env.QF_REDIRECT_URI) return process.env.QF_REDIRECT_URI
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0].trim()
  const host = req.headers.get('x-forwarded-host')?.split(',')[0].trim() || req.headers.get('host')
  const origin = host ? `${proto || new URL(req.url).protocol.replace(':', '')}://${host}` : new URL(req.url).origin
  return origin + CALLBACK_PATH
}

export function beginAuthorization(opts: {
  redirectUri: string
  /** Where to go after a successful sign-in. */
  returnTo: string
  /** The page the button was on: where Cancel and failures go back to. Defaults to returnTo. */
  from?: string
  userId: number | null
  scopeStep?: number
}) {
  if (!qfConfigured()) throw new Error('Quran ID is not configured on this server (QF_CLIENT_ID, QF_CLIENT_SECRET).')
  const c = qfConfig()
  const ladder = scopeLadder()
  const step = Math.min(opts.scopeStep ?? 0, ladder.length - 1)
  const state = b64url(randomBytes(24))
  const nonce = b64url(randomBytes(16))
  const { verifier, challenge } = pkcePair()
  const d = db()
  d.prepare('DELETE FROM qf_oauth_pending WHERE created_at < ?').run(Date.now() - PENDING_TTL_MS)
  d.prepare(
    'INSERT INTO qf_oauth_pending (state_hash, code_verifier, nonce, redirect_uri, return_to, from_path, user_id, scope_step, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(sha256hex(state), verifier, nonce, opts.redirectUri, safeReturnTo(opts.returnTo), safeReturnTo(opts.from, safeReturnTo(opts.returnTo)), opts.userId, step, Date.now())
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: c.clientId,
    redirect_uri: opts.redirectUri,
    scope: ladder[step],
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  })
  return { url: `${c.authBase}/oauth2/auth?${q}`, state }
}

// ---------------------------------------------------------------------------------------------
// Step 3: callback
// ---------------------------------------------------------------------------------------------

export type CallbackResult =
  | { kind: 'ok'; userId: number; created: boolean; returnTo: string; scope: string }
  // `from` is the page the button was on. Cancel and failures go back there, so a message is never lost on a page that
  // first bounces signed-out visitors to /login.
  | { kind: 'cancelled'; from: string } // the person pressed Cancel: back where they were, no error shown
  | { kind: 'retry'; returnTo: string; from: string; scopeStep: number } // invalid_scope: try a narrower set
  | { kind: 'conflict'; from: string } // that Quran ID already belongs to a different account here
  | { kind: 'failed'; from: string; reason?: 'not-approved' } // generic "didn't work"; not-approved = Quran Foundation hasn't allowed sign-in for this app yet
  | { kind: 'invalid-state' } // CSRF / expired / replayed

type Pending = {
  state_hash: string
  code_verifier: string
  nonce: string
  redirect_uri: string
  return_to: string
  from_path: string
  user_id: number | null
  scope_step: number
  created_at: number
}

type TokenResponse = { access_token?: string; refresh_token?: string; id_token?: string; expires_in?: number; scope?: string }

const log = (msg: string, extra?: Record<string, unknown>) => console.warn('[quran-id]', msg, extra ?? '') // never log tokens, codes or verifiers

function sameState(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/**
 * Handle the redirect back from Quran ID. Order matters (per the Quran Foundation guide): take the pending request out
 * of storage FIRST so every outcome consumes it, then verify state, then look at `error`, and only then exchange a code.
 */
export async function completeAuthorization(p: {
  query: URLSearchParams
  cookieState: string | undefined
  /** The signed-in, non-demo person connecting Quran ID, if any. */
  currentUserId: number | null
}): Promise<CallbackResult> {
  const returned = p.query.get('state')
  let pending: Pending | undefined
  if (p.cookieState) {
    pending = db().prepare('SELECT * FROM qf_oauth_pending WHERE state_hash = ?').get(sha256hex(p.cookieState)) as Pending | undefined
    db().prepare('DELETE FROM qf_oauth_pending WHERE state_hash = ?').run(sha256hex(p.cookieState))
  }
  if (!pending || !returned || !p.cookieState || !sameState(returned, p.cookieState) || Date.now() - pending.created_at > PENDING_TTL_MS) {
    return { kind: 'invalid-state' }
  }
  const returnTo = safeReturnTo(pending.return_to)
  const from = safeReturnTo(pending.from_path, returnTo)

  const error = p.query.get('error')
  if (error) {
    log('authorization ended with an error', { error, description: p.query.get('error_description') })
    if (error === 'access_denied') return { kind: 'cancelled', from }
    if (error === 'invalid_scope' && pending.scope_step + 1 < scopeLadder().length) {
      return { kind: 'retry', returnTo, from, scopeStep: pending.scope_step + 1 }
    }
    if (error === 'invalid_scope') return { kind: 'failed', from, reason: 'not-approved' }
    return { kind: 'failed', from }
  }
  const code = p.query.get('code')
  if (!code) return { kind: 'failed', from }

  let tokens: TokenResponse
  try {
    tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: pending.redirect_uri, code_verifier: pending.code_verifier })
  } catch (e) {
    log('token exchange failed', { status: (e as { status?: number }).status })
    return { kind: 'failed', from }
  }
  const claims = tokens.id_token ? decodeIdToken(tokens.id_token) : null
  if (!tokens.access_token || !claims || !validClaims(claims, pending.nonce)) {
    log('token response or ID token was not acceptable')
    return { kind: 'failed', from }
  }

  const linked = link({ claims, tokens, linkTo: pending.user_id ?? p.currentUserId })
  if (!linked) return { kind: 'conflict', from }
  return { kind: 'ok', ...linked, returnTo }
}

type Claims = { sub: string; nonce?: string; aud?: string | string[]; exp?: number; email?: string; first_name?: string; last_name?: string; name?: string }

/**
 * The ID token comes straight from the token endpoint over TLS, in response to our authenticated request, so the
 * signature adds nothing here (OpenID Connect Core 3.1.3.7 allows TLS to stand in for it). We still check the claims
 * that bind it to THIS sign-in: nonce, audience and expiry.
 */
export function decodeIdToken(jwt: string): Claims | null {
  try {
    return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')) as Claims
  } catch {
    return null
  }
}

export function validClaims(c: Claims, nonce: string): boolean {
  if (!c.sub || typeof c.sub !== 'string') return false
  if (c.nonce !== nonce) return false
  const aud = Array.isArray(c.aud) ? c.aud : c.aud ? [c.aud] : []
  if (!aud.includes(qfConfig().clientId)) return false
  if (c.exp && c.exp * 1000 < Date.now()) return false
  return true
}

function link(p: { claims: Claims; tokens: TokenResponse; linkTo: number | null }): { userId: number; created: boolean; scope: string } | null {
  const { claims, tokens } = p
  const d = db()
  const name = [claims.first_name, claims.last_name].filter(Boolean).join(' ').trim() || claims.name?.trim() || ''
  const scope = tokens.scope ?? ''
  const fields = {
    access: seal(tokens.access_token!),
    refresh: seal(tokens.refresh_token ?? ''),
    expires: Date.now() + (tokens.expires_in ?? 3600) * 1000,
  }
  const existing = d.prepare('SELECT user_id FROM qf_connections WHERE sub = ?').get(claims.sub) as { user_id: number } | undefined
  // This Quran ID is already connected to someone else here: do not silently merge or steal it.
  if (existing && p.linkTo && existing.user_id !== p.linkTo) return null

  let userId = existing?.user_id ?? p.linkTo
  let created = false
  if (!userId) {
    // A first visit with Quran ID: make an account with no password. The email is a placeholder (never the real one),
    // so nobody can claim an address through Quran ID and the account cannot be signed into with a password.
    const res = d
      .prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
      .run(`quran-id-${sha256hex(claims.sub).slice(0, 24)}@quran-id.invalid`, name || 'Quran ID reader', 'none$' + randomBytes(16).toString('hex'))
    userId = Number(res.lastInsertRowid)
    created = true
  }
  // A person who is connecting keeps the connection if they already had one with the same Quran ID (a re-consent).
  d.prepare(
    `INSERT INTO qf_connections (user_id, sub, display_name, email, scope, access_token, refresh_token, expires_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')
     ON CONFLICT(user_id) DO UPDATE SET sub = excluded.sub, display_name = excluded.display_name, email = excluded.email, scope = excluded.scope,
       access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, status = 'active'`,
  ).run(userId, claims.sub, name, claims.email ?? '', scope, fields.access, fields.refresh, fields.expires)
  return { userId, created, scope }
}

// ---------------------------------------------------------------------------------------------
// Token endpoint (exchange + refresh) and revocation. Confidential client: HTTP Basic with the client secret.
// ---------------------------------------------------------------------------------------------

async function tokenRequest(form: Record<string, string>): Promise<TokenResponse> {
  const c = qfConfig()
  const res = await qfFetch(`${c.authBase}/oauth2/token`, {
    method: 'POST',
    headers: {
      'User-Agent': QF_USER_AGENT,
      Authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw Object.assign(new Error(`Quran ID token request failed (${res.status})`), { status: res.status })
  return (await res.json()) as TokenResponse
}

export type Connection = {
  user_id: number
  sub: string
  display_name: string
  email: string
  scope: string
  access_token: string
  refresh_token: string
  expires_at: number
  status: string
  last_sync_at: string | null
  last_sync_ref: string
}

export const connectionOf = (userId: number) =>
  db().prepare('SELECT * FROM qf_connections WHERE user_id = ?').get(userId) as Connection | undefined

const refreshing = new Map<number, Promise<string>>()

/** A valid access token for the user, refreshing it first when it is about to expire. One refresh at a time per user. */
async function accessTokenFor(userId: number, force = false): Promise<string> {
  const conn = connectionOf(userId)
  if (!conn || conn.status !== 'active') throw new QuranIdError('not-connected', 'Quran ID is not connected.')
  if (!force && conn.expires_at > Date.now() + 60_000) return unseal(conn.access_token)
  const inflight = refreshing.get(userId)
  if (inflight) return inflight
  const job = (async () => {
    try {
      const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: unseal(conn.refresh_token) })
      if (!t.access_token) throw new Error('no access_token')
      // Each refresh returns a NEW refresh token; the old one stops working, so store it straight away.
      db()
        .prepare('UPDATE qf_connections SET access_token = ?, refresh_token = ?, expires_at = ? WHERE user_id = ?')
        .run(seal(t.access_token), seal(t.refresh_token ?? unseal(conn.refresh_token)), Date.now() + (t.expires_in ?? 3600) * 1000, userId)
      return t.access_token
    } catch (e) {
      const status = (e as { status?: number }).status
      if (status === 400 || status === 401) db().prepare("UPDATE qf_connections SET status = 'expired' WHERE user_id = ?").run(userId)
      throw new QuranIdError('expired', 'Your Quran ID session has expired. Please connect again.')
    } finally {
      refreshing.delete(userId)
    }
  })()
  refreshing.set(userId, job)
  return job
}

export class QuranIdError extends Error {
  constructor(
    public code: 'not-connected' | 'expired' | 'no-scope' | 'api',
    message: string,
  ) {
    super(message)
  }
}

/** Call a Quran Foundation User API (https://…/auth/v1…) as the signed-in person. Refreshes once on 401. */
export async function userApi(userId: number, method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
  const c = qfConfig()
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await accessTokenFor(userId, attempt > 0)
    const res = await qfFetch(`${c.apiBase}/auth/v1${path}`, {
      method,
      headers: {
        'User-Agent': QF_USER_AGENT,
        'x-auth-token': token,
        'x-client-id': c.clientId,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    })
    if (res.status === 401 && attempt === 0) continue
    if (res.status === 401) {
      db().prepare("UPDATE qf_connections SET status = 'expired' WHERE user_id = ?").run(userId)
      throw new QuranIdError('expired', 'Your Quran ID session has expired. Please connect again.')
    }
    if (res.status === 403) throw new QuranIdError('no-scope', 'Quran ID did not grant permission for that.')
    if (!res.ok) throw new QuranIdError('api', `Quran Foundation returned ${res.status}.`)
    return res.json().catch(() => ({}))
  }
  throw new QuranIdError('api', 'Quran Foundation request failed.')
}

// ---------------------------------------------------------------------------------------------
// Progress: save the person's latest position as a Quran Foundation "reading session" (surah + ayah).
// ---------------------------------------------------------------------------------------------

/** Where the person has got to: the end of their latest self-recorded reading, else the furthest ayah they have heard. */
export function latestPosition(userId: number, heardEnds: number[] = []): number | null {
  const r = db().prepare('SELECT end_ayah FROM reading_log WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId) as { end_ayah: number } | undefined
  if (r) return r.end_ayah
  return heardEnds.length ? Math.max(...heardEnds) : null
}

export async function syncProgress(userId: number, heardEnds: number[] = []): Promise<{ ref: string }> {
  const conn = connectionOf(userId)
  if (!conn || conn.status !== 'active') throw new QuranIdError('not-connected', 'Quran ID is not connected.')
  if (!canSyncProgress(conn.scope)) throw new QuranIdError('no-scope', 'This Quran ID connection was not granted permission to save reading progress.')
  const pos = latestPosition(userId, heardEnds)
  if (pos === null) throw new QuranIdError('api', 'Nothing to sync yet. Record some reading or a night you prayed first.')
  const { surah, ayah } = fromAyahId(pos)
  await userApi(userId, 'POST', '/reading-sessions', { chapterNumber: surah, verseNumber: ayah })
  const ref = `${surah}:${ayah}`
  db().prepare("UPDATE qf_connections SET last_sync_at = datetime('now'), last_sync_ref = ? WHERE user_id = ?").run(ref, userId)
  return { ref }
}

/** Fire-and-forget after the person records something. Never throws, never blocks the action they took. */
export function syncInBackground(userId: number, heardEnds?: () => number[]) {
  const conn = connectionOf(userId)
  if (!conn || conn.status !== 'active' || !canSyncProgress(conn.scope)) return
  syncProgress(userId, heardEnds?.()).catch((e) => log('background sync skipped', { reason: e instanceof QuranIdError ? e.code : 'error' }))
}

/** Forget the connection here and ask Quran ID to stop honouring the refresh token. Signing out of Quran.com itself is not our call. */
export async function disconnect(userId: number) {
  const conn = connectionOf(userId)
  if (!conn) return
  db().prepare('DELETE FROM qf_connections WHERE user_id = ?').run(userId)
  try {
    const c = qfConfig()
    const token = unseal(conn.refresh_token) || unseal(conn.access_token)
    await qfFetch(`${c.authBase}/oauth2/revoke`, {
      method: 'POST',
      headers: {
        'User-Agent': QF_USER_AGENT,
        Authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(8_000),
    })
  } catch {
    // Best effort: the local connection is already gone.
  }
}
