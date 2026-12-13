# Taraweeh Tracker

**Where should I pray Taraweeh tonight, and what will I hear?**

Taraweeh Tracker connects a masjid's Ramadan recitation plan to each worshipper's personal Quran journey. People find nearby masajid on a map, see exactly what each will recite tonight, prepare with verified Quran Foundation content, record the nights they pray, and watch one unified picture of the Quran they've heard, across every masjid they attend. Masajid publish a schedule in minutes, confirm each night in one tap, and the rest of Ramadan re-plans itself so no ayah is skipped or repeated.

Built for the LaunchGood BuildGood hackathon (Quran track).

## What's in it

| Area | Highlights |
| --- | --- |
| **Discover** (`/`) | Leaflet map synced with the result list, geolocation (with permission, rounded, never stored), postcode/town search via postcodes.io, search by Quran portion ("Maryam", "Juz 16", "2:255"), filters (rakaat, sisters' space, step-free, parking, start time, distance, verified, khatm by 27, new to me), compare up to 3 |
| **Tonight's Quran** (`/m/:slug/night/:n`) | Planned vs confirmed vs estimated status, reading/listening estimates, Quran Foundation Arabic + English/Urdu translation, verse audio with continuous play, surah index, focus mode, adjustable Arabic size, Quran.com and reflection links, private full or partial attendance, save for later |
| **My Quran** (`/me`) | Cross-masjid interval union (overlaps count once): confirmed heard, estimated heard, personally read, upcoming and missing. Whole-mushaf ribbon, 30-juz atlas with surah drill-down, actions on any gap (find masajid reciting it, read, listen, save, mark read), deterministic recommendations ("Tonight's recitation includes 45 verses you haven't heard yet") |
| **Schedule engine** | Existing adjustment strategies (keep khatm night, shift, absorb, new khatm, none) now visualised: animated before/after plan chart, ±page/±ruku quick adjust, one-tap "Followed the plan" with undo, public schedule notices |
| **Trust** | Verified / pending / unverified profiles, unclaimed directory listings showing "Unknown" rather than guesses, correction and claim requests, reviewer queue (`/review`, `SITE_ADMIN_EMAILS`), sourced congregation figures, last-updated timestamps, QR entrance poster, printable schedule |
| **Demo** | 13 fictional Birmingham masajid on a fixed date (21 Feb 2027, night 15), one-click guest demo with a private writable copy of a masjid |

## Quran Foundation integration

`src/server/qf.server.ts` implements the Content API v4 on the server:

- OAuth2 client credentials, token reuse until expiry and refresh on 401, automatic scope negotiation, `User-Agent` header (required by QF's edge).
- `verses/by_range` (falling back to `verses/by_chapter` paging), with `text_uthmani`, inline translations (`translation_fields=resource_name`) and ayah audio; tafsir by ayah; recitation names from `/resources/recitations`.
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
| `QF_SCOPE` | no | Force a scope; otherwise negotiated (`content` → `content.quran.read content.audio.read …`). Tafsir needs `content.tafsirs.read`. |
| `QF_TRANSLATION_EN`, `QF_TRANSLATION_UR`, `QF_TAFSIR_EN`, `QF_TAFSIR_UR`, `QF_RECITATION` | no | Resource ids (defaults 20, 97, 169, 160, 7). |
| `DATABASE_PATH` | no | SQLite file (default `data/taraweeh.db`). Must be on a persistent volume in production. |
| `DEMO_MODE` | no | `1` creates the simulated demo on first use and enables the guest demo. Only `is_demo` rows are ever written. |
| `ALLOW_DEMO_SEED` | no | `1` lets `npm run seed:demo` run with `NODE_ENV=production`. |
| `SITE_ADMIN_EMAILS` | no | Comma-separated reviewer emails for `/review` (verification and correction requests). |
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

Deploy anywhere that runs Node 22 with a persistent disk for SQLite (Fly.io volume, Railway volume, Render disk, a VPS). `better-sqlite3` is a native module, so allow its install script (`npm ci` on the target platform). Serve over HTTPS; session cookies are `Secure` in production.

Schema changes are additive and run automatically on start (`migrate()` in `src/server/db.server.ts`): new tables and defaulted columns only, so existing data is preserved.

## Tests

```bash
npm test           # 131 tests
npm run typecheck
npm run build
```

Covered: Quran range conversion at surah boundaries and the first/last ayat, QF auth/caching/scope fallback/incomplete ranges (mocked HTTP), cross-masjid interval union, confirmed vs estimated coverage, cancelled and partially attended nights, portion matching and recommendations, schedule continuity for every preset × adjustment × over/under-read, geographic filtering, migrations on an old schema, demo isolation and production guard, and role permissions.

## Demo script (about 3 minutes)

1. **Discover.** Open `/`. Point out the simulated Birmingham banner, the map and list moving together, and a card's tonight range, pace, khatm night and sourced congregation. Type **Maryam**: the list narrows to masajid reciting Surah Maryam from tonight, with the night they reach it.
2. **Explore the demo.** Click **Start the demo**. You land on **My Quran**: 14 nights at 5 masajid, with overlapping nights counted once. Point out confirmed (solid) vs estimated (hatched) vs read yourself (gold). Tap **Juz 10** (missing), then a gap: see which nearby masjid recites it tonight, then Read or Listen.
3. **Recommendation.** "Tonight, near Birmingham" explains each match in verses: "Tonight's recitation includes 302 verses you haven't heard yet."
4. **Tonight's Quran.** Open a recommended masjid's night. Read & listen: Quran Foundation Arabic, Saheeh International / Urdu, al-Afasy audio playing verse by verse, focus mode. Show the "Quran Foundation" attribution and `/about` live status.
5. **Attend.** Tap **I prayed here** (or **Only part of it**, 8 of 20 rakaat). Back on **My Quran**, the new portion appears without double counting.
6. **The imam.** Go to **Masjid management → Al-Furqan Community Masjid** (your private copy). Tap **Stopped elsewhere**, then **+1 page** three times. The plan chart animates: the previous plan shows as a ghost, later nights shrink, and the khatm stays on its night. Save.
7. **The congregation sees it.** Open the masjid's public page: the schedule update notice, the redrawn plan and tomorrow's new range are there immediately.
8. **Trust & adoption.** Show Practical information (Unknown where unknown), the QR entrance poster, the printable schedule, and **Claim this masjid** on an unclaimed listing.

## How it's built

- [TanStack Start](https://tanstack.com/start) (React 19, file routes in `src/routes`, server functions in `src/fns`), Tailwind CSS 4, SQLite via `better-sqlite3`.
- `src/lib/schedule.ts`: plan generation and adjustment. A schedule stores only where each night ends (planned and actual), so each night starts where the previous one really stopped.
- `src/lib/coverage.ts`: per-ayah bitmask coverage, interval union, partial attendance, recommendations.
- `src/server/qf.server.ts`: Quran Foundation client. `src/server/demo.server.ts`: simulated demo and guest sandboxes.
- Map: Leaflet with CARTO basemap tiles (© OpenStreetMap contributors, © CARTO). For heavy production traffic, use a tile plan or self-hosted tiles.

## Data sources and attribution

- Quran text, translations, tafsir and recitation: [Quran Foundation Content API](https://api-docs.quran.foundation/).
- Offline Arabic fallback only: [quran-json](https://github.com/risan/quran-json) (Noble Qur'an Encyclopedia, CC BY-SA 4.0).
- Juz, page, ruku and hizb divisions (Madani mushaf): [quran-meta](https://github.com/quran-center/quran-meta), MIT.
- Surah overviews and "key passages" are reading aids written by the team, labelled as such in the app. They have not been reviewed by scholars.
- Map data © OpenStreetMap contributors; tiles © CARTO; postcode lookup by postcodes.io.
