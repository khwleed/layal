import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, setDbForTesting } from '../src/server/db.server'
import { setQfFetch } from '../src/server/qf.server'
import {
  beginAuthorization,
  completeAuthorization,
  connectionOf,
  disconnect,
  pkcePair,
  safeReturnTo,
  seal,
  syncProgress,
  unseal,
} from '../src/server/quranid.server'
import { createHash } from 'node:crypto'
import type Database from 'better-sqlite3'

const REDIRECT = 'http://localhost:3000/auth/quran-id/callback'
type Call = { url: URL; init?: RequestInit }

const jwt = (claims: Record<string, unknown>) =>
  ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.')

/** A fake Quran Foundation: token endpoint, reading sessions and revoke. */
function fakeQf(opts: { nonce?: () => string; tokenStatus?: number; apiStatus?: number[]; scope?: string } = {}) {
  const calls: Call[] = []
  const apiStatus = [...(opts.apiStatus ?? [])]
  setQfFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ url, init })
    if (url.pathname === '/oauth2/token') {
      if (opts.tokenStatus) return new Response('{"error":"invalid_grant"}', { status: opts.tokenStatus })
      const form = new URLSearchParams(String(init?.body))
      const n = calls.filter((c) => c.url.pathname === '/oauth2/token').length
      return Response.json({
        access_token: `access-${n}`,
        refresh_token: `refresh-${n}`,
        expires_in: 3600,
        scope: opts.scope ?? 'openid offline_access reading_session',
        ...(form.get('grant_type') === 'authorization_code'
          ? { id_token: jwt({ sub: 'qf-user-1', aud: ['client-1'], nonce: opts.nonce?.(), exp: Date.now() / 1000 + 600, first_name: 'Aisha', last_name: 'K' }) }
          : {}),
      })
    }
    if (url.pathname === '/oauth2/revoke') return new Response(null, { status: 200 })
    return new Response('{}', { status: apiStatus.shift() ?? 200 })
  }) as typeof fetch)
  return calls
}

let d: Database.Database
beforeEach(() => {
  process.env.QF_CLIENT_ID = 'client-1'
  process.env.QF_CLIENT_SECRET = 'secret-1'
  process.env.QF_ENV = 'prelive' // tests never depend on a developer's .env.local
  delete process.env.QF_USER_SCOPE
  d = openDb(':memory:')
  setDbForTesting(d)
})
afterEach(() => {
  setQfFetch(undefined)
  setDbForTesting(undefined)
})

/** Start a sign-in and return what the callback needs, plus the nonce Quran ID would put in the ID token. */
function start(userId: number | null = null, returnTo = '/me') {
  const { url, state } = beginAuthorization({ redirectUri: REDIRECT, returnTo, userId })
  const u = new URL(url)
  return { state, nonce: u.searchParams.get('nonce')!, url: u }
}
const cb = (q: Record<string, string>, cookieState: string | undefined, currentUserId: number | null = null) =>
  completeAuthorization({ query: new URLSearchParams(q), cookieState, currentUserId })

describe('Quran ID: authorization request', () => {
  it('uses Authorization Code + PKCE (S256) with state and nonce, and stores no secrets in the URL', () => {
    const { url, state } = start()
    expect(url.origin + url.pathname).toBe('https://prelive-oauth2.quran.foundation/oauth2/auth')
    const q = url.searchParams
    expect(q.get('response_type')).toBe('code')
    expect(q.get('client_id')).toBe('client-1')
    expect(q.get('redirect_uri')).toBe(REDIRECT)
    expect(q.get('scope')).toBe('openid offline_access reading_session')
    expect(q.get('state')).toBe(state)
    expect(q.get('code_challenge_method')).toBe('S256')
    expect(url.toString()).not.toContain('secret-1')
    // The verifier is kept server-side, and the challenge is its SHA-256.
    const row = d.prepare('SELECT code_verifier FROM qf_oauth_pending').get() as { code_verifier: string }
    expect(createHash('sha256').update(row.code_verifier).digest('base64url')).toBe(q.get('code_challenge'))
  })

  it('makes valid PKCE pairs and refuses open redirects', () => {
    const { verifier, challenge } = pkcePair()
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'))
    expect(safeReturnTo('/me')).toBe('/me')
    expect(safeReturnTo('/m/x?quranid=welcome#top')).toBe('/m/x?quranid=welcome#top')
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', '/\x00/evil.com', '/.//evil.com', '/a/..//evil.com', '/%2e//evil.com', '', undefined]) expect(safeReturnTo(bad)).toBe('/')
  })
})

describe('Quran ID: callback', () => {
  it('rejects a missing, mismatched or replayed state before anything else', async () => {
    const calls = fakeQf()
    const { state } = start()
    expect((await cb({ code: 'c', state }, undefined)).kind).toBe('invalid-state')
    const s2 = start().state
    expect((await cb({ code: 'c', state: 'not-the-state' }, s2)).kind).toBe('invalid-state')
    // The pending request was consumed by that attempt, so the real state cannot be replayed.
    expect((await cb({ code: 'c', state: s2 }, s2)).kind).toBe('invalid-state')
    expect(calls.length).toBe(0) // no code was ever exchanged
  })

  it('treats Cancel (access_denied) as a quiet return, not an error', async () => {
    fakeQf()
    const { state } = start(null, '/m/some-masjid')
    expect(await cb({ error: 'access_denied', error_description: 'The resource owner denied the request', state }, state)).toEqual({ kind: 'cancelled', from: '/m/some-masjid' })
  })

  it('retries with a narrower scope on invalid_scope, then gives a generic failure', async () => {
    fakeQf()
    const { state } = start()
    const r = await cb({ error: 'invalid_scope', state }, state)
    expect(r).toMatchObject({ kind: 'retry', scopeStep: 1 })
    const second = beginAuthorization({ redirectUri: REDIRECT, returnTo: '/me', userId: null, scopeStep: 1 })
    expect(new URL(second.url).searchParams.get('scope')).toBe('openid offline_access')
    // Even the narrowest set refused: the app isn't approved for Quran ID yet, and the person is told so.
    expect(await cb({ error: 'invalid_scope', state: second.state }, second.state)).toEqual({ kind: 'failed', from: '/me', reason: 'not-approved' })
  })

  it('sends Cancel and failures back to the page the button was on, not to a page that needs sign-in', async () => {
    fakeQf()
    let s = beginAuthorization({ redirectUri: REDIRECT, returnTo: '/me', from: '/login?redirect=%2Fme', userId: null })
    expect(await cb({ error: 'access_denied', state: s.state }, s.state)).toEqual({ kind: 'cancelled', from: '/login?redirect=%2Fme' })
    s = beginAuthorization({ redirectUri: REDIRECT, returnTo: '/me', from: '/login', userId: null })
    expect(await cb({ error: 'server_error', state: s.state }, s.state)).toEqual({ kind: 'failed', from: '/login' })
    // An unsafe "from" falls back to the success destination.
    s = beginAuthorization({ redirectUri: REDIRECT, returnTo: '/me', from: '//evil.com', userId: null })
    expect(await cb({ error: 'server_error', state: s.state }, s.state)).toEqual({ kind: 'failed', from: '/me' })
  })

  it('rejects an ID token whose nonce does not match', async () => {
    fakeQf({ nonce: () => 'wrong-nonce' })
    const { state } = start()
    expect((await cb({ code: 'c', state }, state)).kind).toBe('failed')
    expect(d.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 })
  })

  it('creates a password-less account on first sign-in, then signs the same person in again', async () => {
    let nonce = ''
    const calls = fakeQf({ nonce: () => nonce })
    let s = start()
    nonce = s.nonce
    const first = await cb({ code: 'code-1', state: s.state }, s.state)
    expect(first).toMatchObject({ kind: 'ok', created: true, returnTo: '/me' })
    if (first.kind !== 'ok') throw new Error()
    // Confidential client: the exchange used HTTP Basic + the PKCE verifier.
    const ex = calls.find((c) => c.url.pathname === '/oauth2/token')!
    expect(String((ex.init!.headers as Record<string, string>).Authorization)).toMatch(/^Basic /)
    expect(new URLSearchParams(String(ex.init!.body)).get('code_verifier')).toBeTruthy()
    const user = d.prepare('SELECT name, email, password_hash FROM users WHERE id = ?').get(first.userId) as Record<string, string>
    expect(user.name).toBe('Aisha K')
    expect(user.email).toMatch(/@quran-id\.invalid$/)
    expect(user.password_hash.startsWith('scrypt$')).toBe(false)
    // Tokens are encrypted at rest.
    const conn = connectionOf(first.userId)!
    expect(conn.access_token).not.toContain('access-')
    expect(unseal(conn.access_token)).toBe('access-1')

    s = start()
    nonce = s.nonce
    expect(await cb({ code: 'code-2', state: s.state }, s.state)).toMatchObject({ kind: 'ok', created: false, userId: first.userId })
  })

  it('links to the signed-in account, and refuses to move a Quran ID that belongs to someone else', async () => {
    let nonce = ''
    fakeQf({ nonce: () => nonce })
    const a = Number(d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('a@x.org', 'A', 'x')`).run().lastInsertRowid)
    const b = Number(d.prepare(`INSERT INTO users (email, name, password_hash) VALUES ('b@x.org', 'B', 'x')`).run().lastInsertRowid)
    let s = start(a)
    nonce = s.nonce
    expect(await cb({ code: 'c', state: s.state }, s.state, a)).toMatchObject({ kind: 'ok', userId: a, created: false })
    s = start(b)
    nonce = s.nonce
    expect((await cb({ code: 'c', state: s.state }, s.state, b)).kind).toBe('conflict')
    expect(connectionOf(b)).toBeUndefined()
  })
})

describe('Quran ID: progress sync', () => {
  async function connected(scope?: string) {
    let nonce = ''
    const calls = fakeQf({ nonce: () => nonce, scope })
    const s = start()
    nonce = s.nonce
    const r = await cb({ code: 'c', state: s.state }, s.state)
    if (r.kind !== 'ok') throw new Error(r.kind)
    return { userId: r.userId, calls }
  }

  it('saves the latest reading position as a reading session (surah:ayah)', async () => {
    const { userId, calls } = await connected()
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, 1, 7)').run(userId) // Al-Fatihah 1-7
    expect(await syncProgress(userId)).toEqual({ ref: '1:7' })
    const post = calls.find((c) => c.url.pathname === '/auth/v1/reading-sessions')!
    expect(post.init!.method).toBe('POST')
    expect(JSON.parse(String(post.init!.body))).toEqual({ chapterNumber: 1, verseNumber: 7 })
    const h = post.init!.headers as Record<string, string>
    expect(h['x-auth-token']).toBe('access-1')
    expect(h['x-client-id']).toBe('client-1')
    expect(connectionOf(userId)!.last_sync_ref).toBe('1:7')
  })

  it('falls back to the furthest ayah heard, and needs something to sync', async () => {
    const { userId } = await connected()
    await expect(syncProgress(userId)).rejects.toThrow(/Nothing to sync/)
    expect(await syncProgress(userId, [8, 255 + 7])).toEqual({ ref: '2:255' })
  })

  it('does not call the API without a connection or without the reading_session scope', async () => {
    await expect(syncProgress(999)).rejects.toThrow(/not connected/)
    const { userId, calls } = await connected('openid offline_access')
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, 1, 7)').run(userId)
    await expect(syncProgress(userId)).rejects.toThrow(/permission/)
    expect(calls.some((c) => c.url.pathname.startsWith('/auth/v1'))).toBe(false)
  })

  it('refreshes once on 401 and stores the rotated refresh token', async () => {
    const { userId, calls } = await connected()
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, 1, 7)').run(userId)
    fakeQfKeepCalls(calls, [401, 200])
    await syncProgress(userId)
    const conn = connectionOf(userId)!
    expect(unseal(conn.refresh_token)).toBe('refresh-R') // the rotated token replaced the old one
    expect(unseal(conn.access_token)).toBe('access-R')
    const posts = calls.filter((c) => c.url.pathname === '/auth/v1/reading-sessions')
    expect((posts[1].init!.headers as Record<string, string>)['x-auth-token']).toBe('access-R')
    expect(calls.filter((c) => c.url.pathname === '/auth/v1/reading-sessions').length).toBe(2)
  })

  it('marks the connection expired when the token is expired and refresh is refused', async () => {
    const { userId } = await connected()
    d.prepare('UPDATE qf_connections SET expires_at = 0 WHERE user_id = ?').run(userId)
    d.prepare('INSERT INTO reading_log (user_id, start_ayah, end_ayah) VALUES (?, 1, 7)').run(userId)
    fakeQf({ tokenStatus: 400 })
    await expect(syncProgress(userId)).rejects.toThrow(/expired/)
    expect(connectionOf(userId)!.status).toBe('expired')
  })

  it('disconnect deletes the tokens here and revokes the refresh token', async () => {
    const { userId, calls } = await connected()
    await disconnect(userId)
    expect(connectionOf(userId)).toBeUndefined()
    const revoke = calls.find((c) => c.url.pathname === '/oauth2/revoke')!
    expect(new URLSearchParams(String(revoke.init!.body)).get('token')).toBe('refresh-1')
  })
})

describe('Quran ID: token encryption', () => {
  it('round-trips and cannot be read with another secret', () => {
    const s = seal('hello')
    expect(unseal(s)).toBe('hello')
    process.env.QF_CLIENT_SECRET = 'another'
    expect(() => unseal(s)).toThrow()
  })
})

/** Swap in a fake that answers the API with the given statuses but keeps recording into the same call list. */
function fakeQfKeepCalls(calls: Call[], statuses: number[]) {
  const s = [...statuses]
  setQfFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ url, init })
    if (url.pathname === '/oauth2/token') return Response.json({ access_token: 'access-R', refresh_token: 'refresh-R', expires_in: 3600 })
    return new Response('{}', { status: s.shift() ?? 200 })
  }) as typeof fetch)
}

describe('safe redirects for ?redirect= and ?next=', () => {
  it('only ever allows same-site paths, including after the browser normalises them', async () => {
    const { safePath } = await import('../src/lib/safepath')
    expect(safePath('/m/x?quranid=welcome', '/me')).toBe('/m/x?quranid=welcome')
    for (const bad of ['/\\evil.com', '//evil.com', '/.//evil.com', '/\t/evil.com', 'https://evil.com', 'javascript:alert(1)', undefined])
      expect(safePath(bad, '/me')).toBe('/me')
  })
})
