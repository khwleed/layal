import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { currentUser, isDemoUser, requireUser } from '../server/auth.server'
import { qfConfig, qfConfigured } from '../server/qf.server'
import { QuranIdError, canSyncProgress, connectionOf, disconnect, redirectUriFor, scopeLadder, syncProgress } from '../server/quranid.server'
import { userHeardEnds } from '../server/discover.server'

export type QuranIdStatus = {
  /** The server has Quran Foundation credentials, so the button can work. */
  configured: boolean
  env: 'production' | 'prelive'
  /** The exact callback URL to register in the Quran Foundation Developer Console. */
  redirectUri: string
  /** What the first sign-in attempt asks for (a narrower set is tried automatically if the first is refused). */
  requestedScope: string
  /** A throwaway demo guest: they can start Quran ID, but it makes a real account rather than linking to the demo. */
  isDemoGuest: boolean
  connected: boolean
  expired: boolean
  name: string
  scope: string
  canSync: boolean
  lastSyncAt: string | null
  lastSyncRef: string
}

export const getQuranIdStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<QuranIdStatus> => {
  const user = currentUser()
  const conn = user ? connectionOf(user.id) : undefined
  return {
    configured: qfConfigured(),
    env: qfConfig().env,
    redirectUri: redirectUriFor(getRequest()),
    requestedScope: scopeLadder()[0],
    isDemoGuest: !!user && isDemoUser(user.id),
    connected: !!conn && conn.status === 'active',
    expired: conn?.status === 'expired',
    name: conn?.display_name ?? '',
    scope: conn?.scope ?? '',
    canSync: !!conn && conn.status === 'active' && canSyncProgress(conn.scope),
    lastSyncAt: conn?.last_sync_at ?? null,
    lastSyncRef: conn?.last_sync_ref ?? '',
  }
})

/** "Save my progress to Quran ID now". */
export const syncQuranId = createServerFn({ method: 'POST' }).handler(async () => {
  const user = requireUser()
  try {
    return { ok: true as const, ref: (await syncProgress(user.id, userHeardEnds(user.id))).ref }
  } catch (e) {
    if (e instanceof QuranIdError) throw new Error(e.message)
    throw new Error('Could not reach Quran ID. Please try again.')
  }
})

export const disconnectQuranId = createServerFn({ method: 'POST' }).handler(async () => {
  const user = requireUser()
  await disconnect(user.id)
  return { ok: true }
})
