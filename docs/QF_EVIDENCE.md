# Quran Foundation integration: live evidence

Output of `node --env-file=.env.local --import tsx scripts/qf-smoke.ts`, run on 13 Dec 2026 at 20:14 UTC against
**production** (`apis.quran.foundation`) using the app's own server client (`src/server/qf.server.ts`).
No credentials are included.

```json
{
  "env": "production",
  "configured": true,
  "ping": { "ok": true, "chapters": 114 },
  "maryam_1_5_en": {
    "keys": ["19:1", "19:2", "19:3", "19:4", "19:5"],
    "translation": "Saheeh International",
    "firstArabic": "كٓهيعٓصٓ",
    "firstTranslation": "Kāf, Hā, Yā, ʿAyn, Ṣād.",
    "audio": "https://verses.quran.com/Alafasy/mp3/019001.mp3"
  },
  "boundary_1_6_to_2_3_ur": {
    "keys": ["1:6", "1:7", "2:1", "2:2", "2:3"],
    "translation": "Tafheem e Qur'an - Syed Abu Ali Maududi",
    "hasText": true
  },
  "last_ayat_113_1_to_114_6": { "count": 11, "last": "114:6" },
  "tafsir_2_255": { "error": "Quran Foundation API returned 403" },
  "scope": "content.quran.read content.audio.read",
  "cache": { "entries": 4, "lastFetchedAt": "2026-12-13T20:14:13.008Z" }
}
```

What this shows:

- OAuth2 client-credentials token obtained server-side; scope negotiated automatically (`content` refused, `content.quran.read content.audio.read` granted).
- Verified Uthmani text, English (Saheeh International) and Urdu (Maududi) translations with footnote markup stripped, and Mishari al-Afasy verse audio.
- Global ayah ids map correctly to verse keys across a surah boundary (1:7 → 2:1) and at the very end of the mushaf (114:6).
- *Superseded below:* at this first run tafsir returned 403 because the client requested the singular `content.tafsir.read`, which does not exist. The correct, granted scope is `content.tafsirs.read` (see "Tafsir scope").

## In-browser check (13 Dec 2026, production keys, local dev server)

- `/m/masjid-an-noor/night/15 (now /m/demo-shahjalal-euston/night/15)` rendered Taha 20:90 onwards in Uthmani script from Quran Foundation with Saheeh International below each verse, plus Listen (recitation id 7) and Quran.com links.
- `/about` reported "Live (production)", `/chapters` returned 114 chapters, and responses were cached.
- Tafsir is not offered while the granted scope lacks tafsir.

## Tafsir scope (13 Dec 2026, production)

- Scope names are plural. `content.quran.read content.audio.read content.tafsirs.read content.translations.read` is granted; `content.resources.read` and `content` are refused (400 invalid_scope).
- `/tafsirs/169/by_ayah/1:1` returned 200, "Ibn Kathir (Abridged)". `/tafsirs/160/by_ayah/1:1` returned 200, Urdu Ibn Kathir.
- `/resources/tafsirs` returned 200 (25 tafsirs); `/resources/translations` returned 200 (147) with `content.translations.read`.
- The app requests that scope set first, strips tafsir HTML to plain paragraphs, and pages long commentary.
