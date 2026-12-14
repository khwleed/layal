# Taraweeh Tracker: handover for coding agents (Codex, Claude, etc.)

Last updated 14 Dec 2026 London time. This file explains how the project works, what state it is in, and the rules to follow. Read it before you change anything.

## What it is

Taraweeh Tracker is a web app for Ramadan. It shows which part of the Quran each masjid recites at Taraweeh each night. Each person can follow their own journey through the Quran across every masjid they pray at, and imams can publish and re-plan their nightly portions. It is our submission to the **LaunchGood BuildGood Quran track**. The deadline is **13 Dec 2026, 11:59pm EST**, which is **04:59 on 14 Dec, London time**.

- Repo: `khwleed/taraweeh-tracker`. Work branch: `claude/project-thread-4ljuiy` (PR #2 has been merged into `main`). **Every push to `main` deploys to production** (see Deployment).
- Live site: https://taraweeh-tracker-production.up.railway.app
- Other docs: `README.md` (features and setup), `docs/DEMO.md` (a 9-step judge demo built around following Al Demo Masjid, about 3:30), `docs/SUBMISSION.md` (rubric, audit table, limitations), `docs/QF_EVIDENCE.md` (proof of the Quran Foundation API integration), `docs/PLAN.md`.

## Stack

- **Framework:** TanStack Start (React 19, file routes in `src/routes`, server functions via `createServerFn().validator(zod).handler(...)` in `src/fns`).
- **Styling:** Tailwind 4 (`src/styles.css`, dark and light themes).
- **Database:** SQLite through better-sqlite3 (`src/server/db.server.ts`).
- **Map:** Leaflet. With `MAPBOX_TOKEN` set it uses Mapbox raster tiles (`dark-v11` tinted navy in CSS in dark mode, `light-v11` in light mode, to suit the Layal palette); without it, OpenStreetMap tiles recoloured in CSS. The token reaches the browser through `getNavInfo` (root route context) and must be a public `pk.` token; an `sk.` token is ignored. CARTO tiles need an API key on public domains, so we don't use them.
- **Tests:** vitest (`tests/`, 170 passing). Run `npx tsc --noEmit` too.
- **Import rule:** only server code may import `*.server.ts` modules. Client-reachable code must go through `src/fns/*.functions.ts`. The build enforces this.

## Commands

```
npm install
npm run dev            # http://localhost:3000
npm test               # vitest
npm run typecheck      # tsc --noEmit
npm run build && npm start
npm run seed:demo      # (re)create the demo rows only
npm run grant:reviewer -- someone@example.org   # give a real account the reviewer role
npm run fetch:london   # regenerate listings/london-masajid.json from Overpass (see below)
```

## Environment variables

| Var | Purpose |
|---|---|
| `QF_CLIENT_ID`, `QF_CLIENT_SECRET` | Quran Foundation OAuth2 client credentials. Server only. **Never commit or print them.** Locally they live in `.env.local` (gitignored by `*.local`). |
| `QF_ENV` | `production` or `prelive` |
| `QF_SCOPE` | Optional override. The default asks for `content.quran.read content.audio.read content.tafsirs.read content.translations.read`. The scope names are **plural**. `content.resources.read` and `content` are refused. |
| `DATABASE_PATH` | SQLite file. On Railway: `/data/taraweeh.db` (persistent volume). |
| `DEMO_MODE=1` | Enables the demo in production, including the public **Al Demo Masjid**. |
| `QF_REDIRECT_URI`, `QF_USER_SCOPE`, `SESSION_SECRET` | Optional, for Quran ID. See `docs/QURAN_ID.md`. |
| `DIRECTORY_FILE` | Optional override for the listings JSON. Default: `listings/london-masajid.json`. |
| `MAPBOX_TOKEN` | Optional. A Mapbox **public** token (`pk.…`) for the map tiles. It is sent to the browser, so restrict it to the site's URLs in the Mapbox account. Without it the map uses OpenStreetMap tiles. Read at runtime, so no rebuild is needed. |
| `MAPBOX_STYLE_DARK`, `MAPBOX_STYLE_LIGHT` | Optional `owner/styleId` overrides, e.g. a custom Layal style from Mapbox Studio. Defaults: `mapbox/dark-v11` (tinted navy in CSS; custom styles are not tinted), `mapbox/light-v11`. |

## Architecture map

- `src/server/db.server.ts`: the schema plus additive migrations. New columns go in `NEW_COLUMNS` and are checked with `PRAGMA table_info`. `user_version` is 3. **Never drop or rewrite columns. Only add.**
- `src/server/auth.server.ts`: sessions (cookie), `requireRole`, `isSiteAdmin` (the DB `site_role='reviewer'`, never for demo users), `isDemoUser`, `demoEnabled()`.
- `src/server/masjid.server.ts`: `canSee()` is the single visibility rule. While the demo is on, the fictional **Al Demo Masjid** (`al-demo-masjid`, `PUBLIC_DEMO_SLUG` in `src/lib/demo.ts`) is visible to everyone; other demo rows are visible only to demo users, and private sandboxes only to their guest. `rowToInfo` also attaches `lastYear` and `rakaatEstimate`.
- `src/server/discover.server.ts`: `visibleMasjidRows` and `buildCard`, which drive the Discover list, map and cards. In a demo session, a demo row hides the plain OSM listing of the same masjid (matched on `source_ref`).
- `src/server/directory.server.ts`: imports the real masajid from `listings/london-masajid.json` on first request (`ensureDirectory`). It inserts only new rows and never overwrites. `pruneDirectory` removes unclaimed OSM rows that are no longer in the file. It never touches claimed masajid, masajid with members, demo rows, or anything at all when the file is empty.
- `src/server/demo.server.ts`: the demo, fixed at **21 Feb 2027, night 15**. It runs simulated Taraweeh schedules on the **13 real masajid nearest UCL**, using slugs `demo-*`, `is_demo=1`, `source='demo'` and `source_ref`=the OSM id. It also creates **Al Demo Masjid**, a fictional masjid (no OSM id) that every visitor sees and follows through the normal `/join` flow; there is no separate "Explore the demo" entry any more. `createGuest` (a throwaway guest with a private copy of `demo-kings-cross-mosque`) is still in the code and tests but no longer reachable from the UI. An older demo is replaced automatically (`demoIsCurrent`).
- `src/server/qf.server.ts`: the Quran Foundation Content API v4 client. It handles OAuth2 client_credentials with token caching and scope negotiation, and sends a User-Agent (Cloudflare blocks requests without one). It covers verses, audio (recitations, `RECITATION_CHOICES`), translations 20 (EN) and 97 (UR), and tafsir 169 (EN) and 160 (UR).
- `src/server/quranid.server.ts`: **Quran ID** (optional sign-in with a Quran Foundation account: OAuth2 Authorization Code + PKCE, OIDC). Server routes `src/routes/auth.quran-id.{start,callback}.ts`, the post-onboarding step `src/routes/connect.tsx`, and the card `src/components/QuranIdCard.tsx` (shown on `/settings`, which also holds the theme picker; the old light/dark button is gone from the app shell). Tokens are encrypted in `qf_connections`. It saves the latest position via `POST /auth/v1/reading-sessions`. Full write-up: `docs/QURAN_ID.md`. **Never make Quran ID required.**
- `src/lib/coverage.ts`: the per-ayah coverage bitmask (heard confirmed, heard estimated, read, upcoming), plus `recommend` and `evaluatePlan`.
- `src/lib/schedule.ts`: the presets, `generatePlan`, `resolve` and `adjust`. When an imam records "stopped elsewhere", this re-plans and can keep the khatm night.
- `src/lib/attendance.ts`: validates "I prayed here" and snapshots the planned range for unconfirmed nights.
- `src/lib/lastyear.ts`: the **Ramadan 2026 facts** for real listings (keyed by OSM id), each with a source. It also holds the **rakaat estimates** (`ESTIMATED_8`, default 20, `NO_ESTIMATE`) and the Amaliah sisters'-space list.
- `src/lib/prefs.ts`: personal preferences (area rounded to about 1 km, radius, rakaat 8/10/20, sisters, step-free, maximum length).
- **UI:**
  - `src/routes/index.tsx` (Discover, filters and sorts)
  - `src/components/home/TonightPanel.tsx`
  - `src/components/RadialAtlas.tsx` (the Quran rosette)
  - `src/components/Planner.tsx`
  - `src/components/quran/Reader.tsx` (reader, audio player, tafsir)
  - `src/components/admin/RecordNight.tsx` (the imam re-plan flow)

## Real London data (current state)

- **Listings:** `listings/london-masajid.json` holds **62 masajid within 8 km of UCL**, from OpenStreetMap (© OpenStreetMap contributors, ODbL, credited in the footer and on About). The list is curated by hand:
  - Removed: small prayer rooms, musallas, non-public sites, duplicates, Shia centres (they don't hold Taraweeh) and Markazi Mosque (Christian St).
  - Yusuf, the project owner, asked for only Sunni masajid. **Remove further masajid only by name, from the owners.** Don't infer a masjid's affiliation from its name or community.
- **Unclaimed listings** show "Unclaimed listing". Times and facilities are "Unknown".
- **Rakaat:**
  - A reported count shows as a plain number. Muslim World League is 10, reported by a worshipper (it follows the Haramain practice).
  - Every other count is an **estimate**, shown as `~20` or `~8` on the map and "About N (estimate)" on cards and pages.
  - The rakaat filter (8/10/20) matches the reported count first, then the estimate.
- **Last Ramadan (2026) box:** shown on the masjid page with source links:
  - Al-Nehar: khatm Taraweeh.
  - London Central Mosque: sisters' section.
  - East London Mosque: start date.
  - London Islamic Cultural Society: times.
  - The 10 masajid on Amaliah's women's-Taraweeh list.
- **Adding a fact:** add an entry to `LAST_YEAR` in `src/lib/lastyear.ts` with `source`, or with `source: ''` if a worshipper reported it. To add a rakaat count, set `rakaat`.
- **Removing a masjid:** delete it from the JSON. `pruneDirectory` removes it from existing databases on the next start.
- **Fallback origin:** Discover falls back to central London (`DEFAULT_AREA`) and asks once for the browser's location. Only a demo session (a demo account) is pinned to "UCL, Bloomsbury"; Al Demo Masjid alone doesn't change the origin.

## The demo (current state)

- **No separate demo mode in the UI.** The "Explore the demo" buttons and the `startDemo` server function were removed. The demo is the normal app: on **Follow your masjid** (`/join`), a visitor picks **Al Demo Masjid** and follows it like any other masjid.
- **Al Demo Masjid** (`al-demo-masjid`, `PUBLIC_DEMO_SLUG` in `src/lib/demo.ts`, `PUBLIC_DEMO_MASJID` in `src/server/demo.server.ts`):
  - It is fictional: no OSM id and no real address.
  - Its 20-rakaat, juz-a-night schedule is simulated on the fixed demo date (night 15). Two nights were recorded off-plan, so the re-plan history shows.
  - Visitors can follow it, read along, and, with a free account, record attendance and see My Quran.
  - Nobody outside the demo imam accounts can manage it. Shared demo accounts are read-only.
- **Created by `ensureDemo`** (needs `DEMO_MODE=1`), which runs from Discover, `searchMasjids` (`/join`) and `getMasjidView`. `demoIsCurrent` requires both `demo-kings-cross-mosque` and `al-demo-masjid`, so a database without Al Demo Masjid gets one reseed of `is_demo` rows.
- **Not reachable any more:** the imam "Stopped elsewhere" re-plan, which a visitor could only try on a private guest copy. `createGuest` and the sandbox rules (`sandbox_user`, `sandbox_of`) are still in the code and tests, but no UI calls them. Either remove them or bring back a way for imams to try the flow (e.g. a private copy of Al Demo Masjid).
- **Known bug:** `/compare` shows an unclaimed listing's rakaat as "0 + 0 witr" instead of Unknown. `docs/DEMO.md` leaves Compare out until this is fixed.

## Deployment (Railway)

- **Project:** `loyal-renewal`, environment `production`, service `taraweeh-tracker`, free plan, with a volume at `/data`.
- **Build:** the Dockerfile (node 22). `listings/` is copied into the image.
- **How to deploy:** the GitHub repo is connected to Railway, and **every push to `main` deploys automatically**. Pushing any other branch does not change the live site. Nothing has to be run by hand.
- **So before pushing to `main`:** run `npm test`, `npm run typecheck` and `npm run build`. A broken `main` is a broken live site.
- **Fallback only (if the GitHub connection breaks):** deploy from a local clone with the Railway CLI, e.g. `git fetch origin main && git reset --hard origin/main && railway up --detach`.
- **Railway variables:** `QF_CLIENT_ID`, `QF_CLIENT_SECRET`, `QF_ENV=production`, `DEMO_MODE=1`, `DATABASE_PATH=/data/taraweeh.db`. Quran ID uses the same keys; its callback `https://taraweeh-tracker-production.up.railway.app/auth/quran-id/callback` is registered in the QF Developer Console (plus `http://localhost:3000/auth/quran-id/callback` for local testing).
- **Local folders on Yusuf's Mac:**
  - `~/Pythonprojects/taraweeh-tracker` is a collaborator's working copy on the purple-theme branch, with uncommitted work. **Never touch it.**
  - `~/Pythonprojects/taraweeh-tracker-main` holds the `.env.local` keys. **Don't modify it and don't print the keys.**
  - `taraweeh-tracker-buildgood` was used for testing and the old manual deploys.

## Rules from the team (keep following these)

- Never expose the QF client secret to the browser or commit credentials. All QF calls are server-side.
- Don't fabricate Quran text, translations, tafsir or religious interpretation. All of it comes from the QF API.
- Don't fabricate congregation numbers, timetables, facilities, affiliations or endorsements for real masajid:
  - Unknown stays "Unknown".
  - Estimates must be labelled as estimates.
  - Last year's facts must show their source.
- Demo data must stay labelled as simulated ("Demo schedule" badge, notes, announcement and About page). The only demo row normal visitors may see is the fictional **Al Demo Masjid**. Simulated schedules on *real* masajid (`demo-*` rows) must stay invisible to them.
- Don't expose individual attendance, names or live locations publicly. Don't rank masajid by spiritual merit.
- Never run destructive seeds against production data. Demo seeding only replaces `is_demo=1` rows.
- Use logical git commits. Don't force-push, and don't overwrite a collaborator's work.
- Never claim something works unless you've tested it.

## Known limits and what could come next

- **Quran ID:** sign-in and reading-position sync are approved (`openid offline_access reading_session`) and verified live locally. The redirect URIs for Railway and localhost:3000 are registered. Bookmarks are not synced yet (`bookmark` scope).
- **Self-declared manhaj field (offered, not built):** an optional aqeedah/manhaj field that a masjid fills in when it claims its listing, plus a filter. Unclaimed masajid would show "not stated".
- **Real rakaat counts:** replace the estimates by collecting real counts. The "Suggest a correction" flow exists at `/m/$slug/correct` and needs reviewer approval at `/review`.
- **Slugs:** slugs for names containing " - " get triple dashes (e.g. `muslim-world-league---london-office`). This only affects URLs. If you change `slugify`, don't change existing slugs.
- **Listings refresh:** `npm run fetch:london` re-pulls the listings from Overpass and **would undo the manual curation**. Re-apply the removals (see the git history of `listings/london-masajid.json`) before you commit a refresh.
- **Network:** the cloud agent containers could not reach `*.quran.foundation`, `*.railway.app` or Overpass. Live checks were done from the Mac.
