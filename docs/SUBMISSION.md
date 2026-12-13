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

## Rubric self-assessment

| Criterion (weight) | Evidence | Self-score |
| --- | --- | --- |
| **Community impact** (30%) | Solves fragmented UK Taraweeh information. A QR entrance poster lets one masjid onboard its whole congregation without an app install. Printable schedule for elderly members. Privacy-first attendance. Sourced congregation figures, no ranking by merit, Unknown instead of guesses, claim/correction workflow and verification. Partial attendance for people who leave early (carers, shift workers). | Strong |
| **Use of Quran Foundation APIs** (25%) | Content API is the primary source for Arabic text, English/Urdu translations and verse audio, with server-side OAuth2, caching and validation, verified live on production (`docs/QF_EVIDENCE.md`, `/about` live check). Quran.com verse and reflection links. Gaps: tafsir is wired but blocked by scope; Quran ID and User APIs are not implemented. | Good; strong once tafsir scope is granted |
| **Product quality** (25%) | 131 tests including schedule continuity across every preset × adjustment, migrations, permissions and demo isolation. Additive migrations. Production build and server smoke-tested. Desktop and mobile, dark and light checked in a browser. Graceful handling of denied location, missing tiles, QF outages and missing credentials. | Strong |
| **Innovation** (20%) | Cross-masjid ayah-level coverage, so overlaps count once. Search masajid by Quran portion. Deterministic "verses you haven't heard" recommendations. The animated plan chart shows how one night ripples through the month. | Strong |

## Remaining blockers and limitations

1. **Tafsir scope.** Ask Quran Foundation to grant `content.tafsir.read` (and `content.resources.read`) to the production client. No code change is needed; the Tafsir button appears automatically once it works.
2. **Quran ID / User APIs** (bookmarks and reading progress sync) are not implemented. Bookmarks and reading are stored locally in the app, ready to sync.
3. **Map tiles** use CARTO's free basemap; production traffic needs a paid plan or self-hosted tiles.
4. **Hosting**: needs a Node 22 host with a persistent volume for SQLite, plus `QF_*` secrets and `DEMO_MODE=1` for the public demo.
5. **Demo data** is fictional and labelled throughout. Real masajid need the onboarding and verification flow.

## Highest-value next steps

1. Get the tafsir scope, then add Quran ID sign-in so bookmarks and reading sync with Quran.com.
2. Deploy (Fly.io or Railway with a volume) and record the demo against the live URL.
3. Add a "Tonight" push or WhatsApp-friendly daily card per masjid.
4. Hold a pilot with two or three real masajid for Ramadan 2027 using the verification flow.
