# Taraweeh Tracker

**Where should I pray Taraweeh tonight, and what will I hear?**

Taraweeh Tracker connects a masjid's Ramadan recitation plan to each worshipper's personal Quran journey. People find nearby masajid on a map, see exactly what each will recite tonight, prepare with verified Quran Foundation content, record the nights they pray, and watch one unified picture of the Quran they've heard, across every masjid they attend. Masajid publish a schedule in minutes, confirm each night in one tap, and the rest of Ramadan re-plans itself so no ayah is skipped or repeated.

Built for the LaunchGood BuildGood hackathon (Quran track).

## What's in it

| Area | Highlights |
| --- | --- |
| **Home and Discover** (`/`) | For someone who follows a masjid: a Tonight panel (where, when, tonight's portion, planned or confirmed, verses new to them, the imam's latest schedule notice, journey progress) with **Prepare for tonight**. For first-time visitors: **Follow your masjid**, where the fictional **Al Demo Masjid** (simulated schedule, labelled) can be followed like any other. Then the Leaflet map synced with the result list, geolocation (with permission, rounded, never stored), postcode/town search via postcodes.io, search by Quran portion ("Maryam", "Juz 16", "2:255"), filters (rakaat, sisters' space, step-free, parking, start time, length, congregation size from the masjid's own figures, distance, verified, khatm by 27, new to me), sorts (nearest, earliest start, shortest, earliest khatm, most new to me), compare up to 3. Distances are labelled straight-line |
| **Tonight's Quran** (`/m/:slug/night/:n`) | Planned vs confirmed vs estimated status, reading/listening estimates, Quran Foundation Arabic + English/Urdu translation, tafsir (Ibn Kathir in English and Urdu), reciter choice, one persistent audio player (verse highlight, previous/next, progress) with continuous play, surah index, focus mode, adjustable Arabic size, Quran.com and reflection links, private full or partial attendance (partial by rakaat, marked estimated, or by exact last verse), bookmarks saved in this app |
| **My Quran** (`/me`) | Cross-masjid interval union (overlaps count once): confirmed heard, estimated heard, personally read, upcoming and missing. Whole-mushaf ribbon, a radial 30-juz atlas (each wedge's bands are its real confirmed / estimated / read / upcoming / missing shares; newly heard juz glow once) with an accessible grid view and surah drill-down, actions on any gap (find masajid reciting it, read, listen, save, mark read), recommendations filtered by the person's own saved area, travel radius, rakaat, sisters' space, step-free access and maximum length before ranking by unheard verses |
| **Planner** | Plan the next four nights across your masajid: each choice shows new verses vs repeats, using the same coverage engine; "Suggest the most new Quran" picks greedily. Saved only on the device. |
| **Schedule engine** | Existing adjustment strategies (keep khatm night, shift, absorb, new khatm, none) now visualised: animated before/after plan chart, ±page/±ruku quick adjust, one-tap "Followed the plan" with undo, a one-sentence consequence (stopping verse, new nightly average, khatm kept or moved), public schedule notices |
| **Trust** | Verified / pending / unverified profiles, unclaimed directory listings showing "Unknown" rather than guesses, correction and claim requests, reviewer queue (`/review`, role granted only from the server console), sourced congregation figures, last-updated timestamps, QR entrance poster, printable schedule |
| **Demo** | Simulated Taraweeh schedules on 13 real central London masajid near UCL (OpenStreetMap), on a fixed date (21 Feb 2027, night 15), plus the fictional **Al Demo Masjid**, visible to everyone and followed through the normal flow. Enabled only by `DEMO_MODE=1` in production; shared demo logins are disabled there |

## Quran Foundation integration

`src/server/qf.server.ts` implements the Content API v4 on the server:

- OAuth2 client credentials, token reuse until expiry and refresh on 401, automatic scope negotiation, `User-Agent` header (required by QF's edge).
- `verses/by_range` (falling back to `verses/by_chapter` paging), with `text_uthmani`, inline translations (`translation_fields=resource_name`) and ayah audio; tafsir by ayah; reciter names from `/resources/recitations`.
- Granted production scopes: `content.quran.read content.audio.read content.tafsirs.read content.translations.read` (the plural names matter). `content.resources.read` is not granted, and the client never requests it in the same token.
- **Quran ID (optional):** sign in with a Quran Foundation account (OAuth2 Authorization Code + PKCE, OpenID Connect), offered as the last step of onboarding, on Sign in, and in Settings (gear icon), which also holds the Dark / Light / Match my device theme. Your latest reading position is saved to Quran ID as a reading session. Nothing requires it. It needs the redirect URI registered in the Developer Console; progress sync needs the `reading_session` scope approved, and sign-in works without it. Bookmarks stay in this app and are labelled that way. See `docs/QURAN_ID.md`.
- Every response is validated against the requested global ayah ids so verses can never drift; translation footnote markup and tafsir HTML are reduced to plain text.
- SQLite cache (`qf_cache`), so content read once keeps working through short outages.
- If QF is not configured or unreachable, the reader shows **only** Arabic text from the bundled offline copy and says so; translations are never served from the fallback.

Live evidence from production is in [docs/QF_EVIDENCE.md](docs/QF_EVIDENCE.md). Run it yourself with:

```bash
node --env-file=.env.local --import tsx scripts/qf-smoke.ts
```

The `/about` page also performs a live check and shows the connection status, last successful call and cache size.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `QF_CLIENT_ID`, `QF_CLIENT_SECRET` | yes, for Quran content | Quran Foundation API client (from https://dev-console.quran.foundation/). Server only. |
| `QF_ENV` | no | `production` or `prelive` (default). Prelive only holds a sample of surahs 1 and 2. |
| `QF_SCOPE` | no | Force a scope; otherwise negotiated, widest first (`content.quran.read content.audio.read content.tafsirs.read content.translations.read`, then narrower sets). |
| `QF_REDIRECT_URI`, `QF_USER_SCOPE`, `SESSION_SECRET` | no | Quran ID: callback URL override, exact user scope set, token-encryption key. See `docs/QURAN_ID.md`. |
| `QF_TRANSLATION_EN`, `QF_TRANSLATION_UR`, `QF_TAFSIR_EN`, `QF_TAFSIR_UR`, `QF_RECITATION` | no | Resource ids (defaults 20, 97, 169, 160, 7). |
| `DATABASE_PATH` | no | SQLite file (default `data/taraweeh.db`). Must be on a persistent volume in production. |
| `DEMO_MODE` | no | `1` creates the simulated demo on first use, including the public Al Demo Masjid. Only `is_demo` rows are ever written. |
| `ALLOW_DEMO_SEED` | no | `1` lets `npm run seed:demo` run with `NODE_ENV=production`. |
| `PORT` | no | Default 3000. |

Put local values in `.env.local` (git-ignored) and start with `node --env-file=.env.local …`, or set them in your host's secret manager. Never commit credentials.

## Running it

Requires Node 22+.

```bash
npm install
npm run seed:demo                              # optional: adds the simulated demo (non-destructive)
node --env-file=.env.local node_modules/.bin/vite dev   # http://localhost:3000
```

Production:

```bash
npm run build
DATABASE_PATH=/data/taraweeh.db DEMO_MODE=1 node --env-file=.env.local node_modules/.bin/srvx --prod -s ../client dist/server/server.js
# or: npm start, with the variables set in the environment
```

Deploy anywhere that runs Node 22 with a persistent disk for SQLite. A `Dockerfile` is included (database at `/data/taraweeh.db`).

**Railway (free plan works):** create a service from this repo (or `railway up` from a checkout), add a volume mounted at `/data`, set `QF_CLIENT_ID`, `QF_CLIENT_SECRET`, `QF_ENV=production`, `DEMO_MODE=1`, `DATABASE_PATH=/data/taraweeh.db`, and generate a domain. Serve over HTTPS; session cookies are `Secure` in production.

Reviewers (verification and correction queue at `/review`) are granted from the server console: `npx tsx scripts/grant-reviewer.ts someone@example.org` (`--revoke` to remove). Signup doesn't verify email ownership, so reviewer rights are never derived from an email address.

Schema changes are additive and run automatically on start (`migrate()` in `src/server/db.server.ts`): new tables and defaulted columns only, so existing data is preserved.

## Tests

```bash
npm test           # 147 tests
npm run typecheck
npm run build
```

Covered: Quran range conversion at surah boundaries and the first/last ayat, QF auth/caching/scope fallback/incomplete ranges (mocked HTTP), cross-masjid interval union, confirmed vs estimated coverage, cancelled and partially attended nights, portion matching and recommendations, schedule continuity for every preset × adjustment × over/under-read, geographic filtering, migrations on an old schema, demo isolation and production guard, and role permissions; plus regression tests for reviewer privileges, sandbox visibility in every listing, demo-off configuration, demo accounts' read-only access, guest rate limiting, attendance validation (before Ramadan, future, cancelled and unplanned nights), exact stopping verses, history snapshots when a masjid re-plans, and practical preferences.

## Demo script (under 4 minutes)

See [docs/DEMO.md](docs/DEMO.md) for the rehearsable sequence with timings.

## How it's built

- [TanStack Start](https://tanstack.com/start) (React 19, file routes in `src/routes`, server functions in `src/fns`), Tailwind CSS 4, SQLite via `better-sqlite3`.
- `src/lib/schedule.ts`: plan generation and adjustment. A schedule stores only where each night ends (planned and actual), so each night starts where the previous one really stopped.
- `src/lib/coverage.ts`: per-ayah bitmask coverage, interval union, partial attendance, recommendations.
- `src/server/qf.server.ts`: Quran Foundation client. `src/server/demo.server.ts`: simulated demo and guest sandboxes.
- Map: Leaflet. Set `MAPBOX_TOKEN` (a public `pk.` token, URL-restricted) to use Mapbox tiles styled for the theme (`MAPBOX_STYLE_DARK` / `MAPBOX_STYLE_LIGHT` override the styles). Without it, OpenStreetMap standard tiles are used, recoloured in CSS for the dark theme; for real traffic on OSM tiles, follow the OSM tile usage policy.

## Data sources and attribution

- Quran text, translations, tafsir and recitation: [Quran Foundation Content API](https://api-docs.quran.foundation/).
- Offline Arabic fallback only: [quran-json](https://github.com/risan/quran-json) (Noble Qur'an Encyclopedia, CC BY-SA 4.0).
- Juz, page, ruku and hizb divisions (Madani mushaf): [quran-meta](https://github.com/quran-center/quran-meta), MIT.
- Surah overviews and "key passages" are reading aids written by the team, labelled as such in the app. They have not been reviewed by scholars.
- Map data © OpenStreetMap contributors; tiles © Mapbox when `MAPBOX_TOKEN` is set, otherwise OpenStreetMap; postcode lookup by postcodes.io.
