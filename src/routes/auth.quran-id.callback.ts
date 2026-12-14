import { createFileRoute } from '@tanstack/react-router'
import { deleteCookie, getCookie } from '@tanstack/react-start/server'
import { claimGuestFollows, currentUser, isDemoUser, startSession } from '../server/auth.server'
import { QID_COOKIE, completeAuthorization } from '../server/quranid.server'

const go = (to: string) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } })
const withFlag = (to: string, flag: string) => `${to}${to.includes('?') ? '&' : '?'}quranid=${flag}`

/**
 * Step 3: Quran ID sends the browser back here with `?code&state` (or `?error`). All the checking lives in
 * completeAuthorization(); this handler only owns the cookies and the redirect.
 */
export const Route = createFileRoute('/auth/quran-id/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const cookieState = getCookie(QID_COOKIE)
        deleteCookie(QID_COOKIE, { path: '/' })
        const user = currentUser()
        const result = await completeAuthorization({
          query: new URL(request.url).searchParams,
          cookieState,
          currentUserId: user && !isDemoUser(user.id) ? user.id : null,
        })
        switch (result.kind) {
          case 'ok':
            startSession(result.userId)
            claimGuestFollows(result.userId)
            return go(withFlag(result.returnTo, result.created ? 'welcome' : 'connected'))
          case 'cancelled':
            return go(result.from) // pressing Cancel is a normal choice, not an error
          case 'retry':
            return go(`/auth/quran-id/start?${new URLSearchParams({ returnTo: result.returnTo, from: result.from, step: String(result.scopeStep) })}`)
          case 'conflict':
            return go(withFlag(result.from, 'conflict'))
          case 'failed':
            return go(withFlag(result.from, result.reason ?? 'failed'))
          case 'invalid-state':
            return new Response('This sign-in link has expired or was not started from this browser. Please go back and try again.', {
              status: 403,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
        }
      },
    },
  },
})
