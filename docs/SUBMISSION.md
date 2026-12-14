# BuildGood submission notes

## One-line pitch

Taraweeh Tracker connects a congregation's Quran journey to each person's Quran journey: find where to pray tonight by what will be recited, prepare with verified Quran Foundation content, and see one continuous picture of the Quran you've heard across every masjid, while imams keep the whole month's plan correct in one tap.

## Audit findings (before this work)

All ten preliminary findings were confirmed. We also found:

- `quran-json` ships translations without redistribution rights (npm deprecation notice), so it should not serve translations at all.
- The seed script deleted the whole database file.
- Unrecorded past nights were presented as done, so planned and confirmed recitation looked the same.
- Attendance could be recorded for future nights (server-side check added).
- Handwritten surah overviews and key passages carried no disclaimer.
- There was no way to correct or claim a listing, and no notion of unknown information.

## Second audit (finalist round) and fixes

| Finding | Fix | Regression test |
| --- | --- | --- |
| Reviewer rights came from `SITE_ADMIN_EMAILS`, but signup doesn't verify email ownership | Role stored on the user row, granted only from the server console; demo accounts can never review | `server.test.ts` "grants reviewer rights only from the database role" |
| `searchMasjids` bypassed sandbox visibility | One `canSee` rule used by Discover, search and every slug lookup | "never shows one guest's private copy to anyone else" |
| Demo always on; shared demo accounts writable by anyone with the published password | Demo only with `DEMO_MODE=1` in production (rows hidden otherwise); shared demo logins refused in production; demo users can only write their own sandbox, can't create listings or add team members; `@demo.test` signups refused; guest sessions rate-limited per network and overall | "hides every demo masjid when the demo is off", permissions test, rate-limit test |
| My Quran used hard-coded Birmingham for recommendations | Saved area (rounded to ~1 km, private), travel radius, rakaat, sisters' space, step-free and maximum length; demo area lives only on demo accounts | "practical preferences", "gives genuine accounts no area" |
| Partial attendance by rakaat looked exact | Optional exact last verse; rakaat stays "estimated"; exact + masjid-confirmed counts as confirmed | "attendance validation", "exact stopping verse" |
| Attendance accepted cancelled, unplanned and pre-Ramadan nights | Server rejects them with a clear message | "rejects nights before Ramadan, future, cancelled…" |
| Later re-plans rewrote personal history | Unconfirmed nights snapshot their expected range when recorded; only the masjid's own confirmation replaces it | "personal history stability" |
| Tafsir scope contradictions across docs | All docs now state the granted plural scopes | n/a |

## Rubric self-assessment

| Criterion (weight) | Evidence | Self-score |
| --- | --- | --- |
| **Community impact** (30%) | Solves fragmented UK Taraweeh information. A QR entrance poster lets one masjid onboard its whole congregation without an app install. Printable schedule for elderly members. Privacy-first attendance. Sourced congregation figures, no ranking by merit, Unknown instead of guesses, claim/correction workflow and verification. Partial attendance for people who leave early (carers, shift workers). | Strong |
| **Use of Quran Foundation APIs** (25%) | Content API is the primary source for Arabic text, English/Urdu translations, tafsir (Ibn Kathir EN/UR), verse audio with reciter choice named by the API, with server-side OAuth2, scope negotiation, caching and validation, verified live on production (`docs/QF_EVIDENCE.md`, `/about` live check). Quran.com verse and QuranReflect links. Quran ID sign-in (Authorization Code + PKCE, OIDC) is optional and offered after onboarding. It saves the latest reading position as a User API reading session (`docs/QURAN_ID.md`, 15 tests). Bookmarks stay in-app and are labelled that way. | Strong |
| **Product quality** (25%) | 146 tests, including regression tests for every audit finding above, including schedule continuity across every preset × adjustment, migrations, permissions and demo isolation. Additive migrations. Production build and server smoke-tested. Desktop and mobile, dark and light checked in a browser. Graceful handling of denied location, missing tiles, QF outages and missing credentials. | Strong |
| **Innovation** (20%) | Cross-masjid ayah-level coverage, so overlaps count once, drawn as a radial juz rosette from the real bitmask. Search masajid by Quran portion. Deterministic "verses you haven't heard" recommendations. The animated plan chart shows how one night ripples through the month. | Strong |

## Remaining blockers and limitations

1. **Tafsir scope.** Resolved on 13 Dec: `content.tafsirs.read` and `content.translations.read` are granted and requested by the app.
2. **Quran ID / User APIs**: sign-in and reading-position sync are approved by Quran Foundation and verified live with production keys on a local server (see `docs/QURAN_ID.md`). Bookmarks are not synced.
3. **Map tiles** come from OpenStreetMap's standard tile server (CARTO's free basemaps now need an API key on public domains). That suits a demo under OSM's usage policy; real traffic needs a tile provider or self-hosted tiles.
4. **Hosting**: Railway (free plan) with a `/data` volume via the included Dockerfile, plus `QF_*` secrets and `DEMO_MODE=1`. Free services sleep when idle, so the first visit can take a few seconds.
5. **Demo data**: visitors try the app by following **Al Demo Masjid**, a fictional masjid with a simulated, labelled 2027 schedule. The 62 real listings show unknown times and facilities until a masjid claims its listing. The imam re-plan flow is not demoable on the live site, because visitors don't manage the shared demo masjid.

## Highest-value next steps

1. Sync bookmarks with Quran.com too (`bookmark` scope), now that Quran ID sign-in exists.
2. A lightweight multi-night planner using the same coverage engine.
3. Add a "Tonight" push or WhatsApp-friendly daily card per masjid.
4. Hold a pilot with two or three real masajid for Ramadan 2027 using the verification flow.
