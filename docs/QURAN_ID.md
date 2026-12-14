# Quran ID (sign in with Quran Foundation)

Quran ID is the Quran Foundation account: the same one people use on Quran.com. Taraweeh Tracker uses it for one thing: **so a person's progress through the Quran can follow them**. It is optional. Nothing in the app is locked behind it.

- **Guests** (no account) can follow masajid, read and listen exactly as before.
- **Password accounts** still work. On Sign in and Sign up, Quran ID is the main button and email is the fallback behind "Use email instead". When Quran ID isn't configured on the server, those pages show the email form directly.
- **Quran ID** is offered once, as the last step of onboarding ("Maybe later" is always there). After that it stays available in **Settings** (the gear icon) and on **Sign in**.

## Where it appears

| Where | What the person sees |
|---|---|
| `/join` → after **Start following** | `/connect`: "Keep your progress with Quran ID", with **Continue with Quran ID** or **Maybe later** (goes to the masjid page). |
| `/signup` | **Continue with Quran ID** is the main button, like "Sign in with Google". Email and password sit behind "Sign up with email instead". Signing up with email still leads to the `/connect` step. |
| `/login` | **Sign in with Quran ID** is the main button. Email and password sit behind "Use email instead", as a fallback. |
| `/settings` (gear icon) | Appearance (Dark, Light, Match my device) and the Quran ID card. Not connected: the connect button. Connected: the last position saved (e.g. `1:7`), **Save my progress now** and **Disconnect**. |
| `/me` (My Quran) | The welcome message after a Quran ID sign-in, and a one-line link to Settings while Quran ID isn't connected. |

Each of these has a **How this works (OAuth2 + PKCE)** panel that explains the flow in plain language. Open it during the demo.

`/connect` passes straight on if Quran ID isn't configured on the server, or if the person is already connected, so it never gets in the way.

## How it's done

This is the OAuth 2.0 **Authorization Code flow with PKCE**, plus OpenID Connect. It follows the [Quran Foundation OAuth2 guide](https://api-docs.quran.foundation/docs/tutorials/oidc/getting-started-with-oauth2/) and the [User APIs quickstart](https://api-docs.quran.foundation/docs/tutorials/oidc/user-apis-quickstart/). Our client is a confidential "Backend/server app", so the client secret never leaves the server.

```
Browser                     Taraweeh Tracker server                      Quran ID (oauth2.quran.foundation)
   | -- GET /auth/quran-id/start ->|                                           |
   |                               | make state, nonce, PKCE verifier+challenge |
   |                               | store {verifier, nonce, returnTo} (DB)     |
   |<- 302 + httpOnly cookie(state)|                                           |
   | --------------------------- GET /oauth2/auth?…&code_challenge=…&state=… ->|
   |                                  (person signs in and consents on Quran ID's own page)
   |<------------------------------------- 302 /auth/quran-id/callback?code&state
   | -- GET /auth/quran-id/callback ->|                                        |
   |                               | take + delete pending row; state must match cookie
   |                               | error=access_denied -> back where they were, no error
   |                               | error=invalid_scope  -> retry with fewer scopes
   |                               | -- POST /oauth2/token (Basic auth, code, code_verifier) ->|
   |                               |<-------- access_token, refresh_token, id_token -----------|
   |                               | check id_token nonce, aud, exp; read sub  |
   |                               | link sub to account (or create one), encrypt tokens
   |<- 302 to returnTo + our session cookie                                    |
```

Later, when the person records reading or taps **I prayed here**, the server saves their latest position with `POST /auth/v1/reading-sessions {chapterNumber, verseNumber}`, sending the `x-auth-token` and `x-client-id` headers. It refreshes the token when it is about to expire, and once more after a 401. This runs in the background and never blocks what the person did.

### Code map

| File | Role |
|---|---|
| `src/server/quranid.server.ts` | The whole flow: PKCE, state, the callback checks, code exchange, ID-token checks, linking accounts, token encryption (AES-256-GCM), refresh, User API calls, progress sync, revoke. |
| `src/routes/auth.quran-id.start.ts` | Server route for step 1. Sets the `tt_qid` state cookie and redirects to Quran ID. |
| `src/routes/auth.quran-id.callback.ts` | Server route for step 3. Starts our session and redirects with `?quranid=connected/welcome/failed/conflict`. |
| `src/fns/quranid.functions.ts` | `getQuranIdStatus`, `syncQuranId` ("Save my progress now") and `disconnectQuranId`. |
| `src/components/QuranIdCard.tsx` | The button, the card, the notices and the "How this works" explainer. |
| `src/routes/connect.tsx` | The optional post-onboarding step. |
| `src/server/db.server.ts` | Two additive tables: `qf_connections` (one per user, keyed by Quran ID `sub`) and `qf_oauth_pending` (sign-ins in flight, 10-minute lifetime). |
| `tests/quranid.test.ts` | 15 tests, listed below. |

### Decisions worth knowing

- **Identity is the `sub` claim**, never the email, as Quran Foundation advises. A first-time Quran ID user gets an account with a placeholder email (`quran-id-…@quran-id.invalid`) and no usable password. Nobody can claim someone else's email address through Quran ID.
- **No silent merging.** If a signed-in person connects a Quran ID that is already linked to another account here, we refuse with a clear message.
- **Demo guests** are never linked to a real Quran ID. Connecting from the demo signs into a real account instead, and the throwaway sandbox stays as it is.
- **Scope ladder.** We first ask for `openid offline_access reading_session`. If Quran Foundation hasn't approved `reading_session` for our client, the authorization server answers `invalid_scope` and we automatically retry with `openid offline_access`. Sign-in still works, and the card says that saving progress needs the extra permission. Set `QF_USER_SCOPE` to force one exact set.
- **Failures go back to where the button was.** Cancel and errors return to the page the person clicked from (for example `/login`), never to the success destination: `/me` would bounce a signed-out visitor to `/login` and lose the message. If Quran Foundation refuses even `openid offline_access` (the app isn't approved for Quran ID yet), the page says so and opens the email form.
- **ID token checks.** The ID token comes directly from the token endpoint over TLS, in answer to our authenticated request. We check `nonce`, `aud` and `exp`. We don't check the JWT signature (OpenID Connect Core §3.1.3.7 allows TLS to stand in for it here).
- **Tokens at rest** are encrypted with a key derived from `SESSION_SECRET`, or from `QF_CLIENT_SECRET` if that isn't set. They are never logged, and never sent to the browser.
- **Disconnect** deletes the tokens here and revokes the refresh token at `/oauth2/revoke`. Signing out of Taraweeh Tracker doesn't sign anyone out of Quran.com.

## Setup (one-time, in the Quran Foundation Developer Console)

1. Open the app that already holds our `QF_CLIENT_ID` (a Backend/server app).
2. **Register the redirect URIs exactly**, including the scheme and with no trailing slash:
   - `https://taraweeh-tracker-production.up.railway.app/auth/quran-id/callback`
   - `http://localhost:3000/auth/quran-id/callback` (local)
   The exact value the server uses is also shown in the "How this works" panel.
3. Request the **User API scopes** `openid`, `offline_access` and `reading_session`. Production user scopes need Quran Foundation's approval (their docs say this is reviewed within 24 hours). Until `reading_session` is approved, sign-in works and progress sync is switched off automatically.
4. Optional environment variables:

| Variable | Purpose |
|---|---|
| `QF_REDIRECT_URI` | Force the callback URL. Default: worked out from the request (`x-forwarded-proto` and `x-forwarded-host`, as on Railway) plus `/auth/quran-id/callback`. |
| `QF_USER_SCOPE` | One exact scope set, with no fallback. |
| `SESSION_SECRET` | Key material for encrypting stored tokens. Default: derived from `QF_CLIENT_SECRET`. If you change it, existing connections will need to connect again. |

Quran ID uses the same `QF_ENV` as the content API. `production` uses `oauth2.quran.foundation`; `prelive` uses `prelive-oauth2.quran.foundation`. Pre-live accounts are separate from Quran.com accounts.

## Demo script (about 45 seconds; add it after step 7 of `docs/DEMO.md`)

| Do | Say / show |
|---|---|
| In a fresh window (not the guest demo, whose sandbox stays separate), open `/join`, pick a masjid and tap **Start following**. | Onboarding ends on an optional step: "Keep your progress with Quran ID". Point at **Maybe later**: nothing is locked behind it. |
| Open **How this works**. | Five plain steps: PKCE and state, Quran Foundation's own sign-in page, a server-side code exchange with the secret, `sub` as the identity, and the reading session. |
| Tap **Continue with Quran ID** and sign in on Quran Foundation's page. | It's their page, not ours: we never see the password. |
| You come back to the masjid page signed in. On **My Quran**, mark a portion as read (for example Al-Kahf). | It is saved to Quran ID automatically. Open **Settings** (gear icon): "Quran ID connected", "Last saved: 18:110". **Save my progress now** does the same on demand. |
| Optional: open Quran.com with the same account. | The reading session shows up as the latest position there. |

**Before the live demo:** check the redirect URI is registered for the domain you're presenting from, and do one real sign-in. If `reading_session` isn't approved yet, the card says so honestly. The sign-in part of the demo still works.

## Tests (`tests/quranid.test.ts`)

- The authorization URL uses response_type=code, S256 PKCE (the challenge is the SHA-256 of the stored verifier), state and nonce. The secret is never in the URL.
- Returning to a page only allows same-site paths (`//evil.com`, `https://…` and `/\…` are refused).
- The callback rejects a missing, mismatched or replayed state before it exchanges anything.
- `access_denied` (Cancel) quietly returns the person to where they started.
- `invalid_scope` retries with the narrower scope set, then fails with a generic message.
- An ID token with the wrong nonce is rejected, and no account is created.
- A first sign-in creates an account with no password and stores the tokens encrypted. A second sign-in finds the same account.
- Connecting links to the signed-in account and refuses a Quran ID that belongs to another account.
- Sync posts `{chapterNumber, verseNumber}` with `x-auth-token` and `x-client-id`. It falls back to the furthest ayah heard, and makes no call without the scope.
- On a 401, it refreshes once and stores the new refresh token. When a refresh is refused, the connection is marked expired.
- Disconnect revokes the refresh token. Encrypted tokens can't be read with a different secret.

**Verified live (14 Dec 2026, 00:55 London, production keys, local server on `http://localhost:3000`):** a real Quran ID sign-in created a password-less account, linked by `sub`. All three scopes were granted (`openid offline_access reading_session`), and the tokens were stored encrypted. Marking Al-Fatihah as read saved the reading session `1:7` to Quran Foundation without errors. Not yet tried on the Railway domain: that needs this branch deployed.
