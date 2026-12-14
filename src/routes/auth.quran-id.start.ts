import { createFileRoute } from '@tanstack/react-router'
import { setCookie } from '@tanstack/react-start/server'
import { currentUser, isDemoUser } from '../server/auth.server'
import { QID_COOKIE, beginAuthorization, redirectUriFor, safeReturnTo } from '../server/quranid.server'

/**
 * Step 1 of "Continue with Quran ID". A plain link (`<a href="/auth/quran-id/start?returnTo=/me">`), so it works
 * without JavaScript. Remembers state + PKCE server-side, then sends the browser to Quran ID's hosted sign-in.
 */
export const Route = createFileRoute('/auth/quran-id/start')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const url = new URL(request.url)
        const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
        const user = currentUser()
        // Throwaway demo guests are never linked to a real Quran ID; a real sign-in makes a real account instead.
        const userId = user && !isDemoUser(user.id) ? user.id : null
        try {
          const { url: authUrl, state } = beginAuthorization({
            redirectUri: redirectUriFor(request),
            returnTo,
            from: url.searchParams.get('from') ?? undefined,
            userId,
            scopeStep: Number(url.searchParams.get('step')) || 0,
          })
          setCookie(QID_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 })
          return new Response(null, { status: 302, headers: { Location: authUrl, 'Cache-Control': 'no-store' } })
        } catch (e) {
          console.warn('[quran-id] could not start sign-in:', e instanceof Error ? e.message : e)
          return new Response(null, { status: 302, headers: { Location: `${returnTo}${returnTo.includes('?') ? '&' : '?'}quranid=unavailable` } })
        }
      },
    },
  },
})
