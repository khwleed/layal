import { createFileRoute } from '@tanstack/react-router'
import { getQuranStatus } from '../fns/quran.functions'

export const Route = createFileRoute('/about')({
  loader: () => getQuranStatus({ data: { live: true } }),
  head: () => ({ meta: [{ title: 'About — Layal' }] }),
  component: About,
})

function About() {
  const s = Route.useLoaderData()
  return (
    <div className="mx-auto max-w-2xl space-y-10 px-4 py-10 md:px-8 md:py-14">
      <header>
        <p className="text-xs font-medium text-gold">Layal · ليالٍ</p>
        <h1 className="font-display mt-2 text-3xl tracking-tight text-stone-900 md:text-4xl">
          Every night, closer to the Quran.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-stone-500">
          Layal brings together what each masjid recites in Taraweeh with your own journey through the Quran — so you can find where to pray, prepare before Isha, and see every night add up into one 30-juz atlas.
        </p>
      </header>

      <section className="space-y-3 border-t border-stone-200/60 pt-8">
        <h2 className="text-base font-medium text-stone-900">Quran content</h2>
        <p className="text-sm leading-relaxed text-stone-600">
          Arabic text, translations, tafsir and verse-by-verse recitation come from the{' '}
          <a href="https://api-docs.quran.foundation/" target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
            Quran Foundation Content API
          </a>
          , requested on our server so credentials never reach your browser. We never write or alter Quran text, translations or tafsir.
        </p>
        <p className="text-sm leading-relaxed text-stone-600">
          Every verse links to{' '}
          <a href="https://quran.com" target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
            Quran.com
          </a>{' '}
          and{' '}
          <a href="https://quranreflect.com" target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
            QuranReflect
          </a>{' '}
          for deeper study. Bookmarks and personal reading recorded here stay in your Layal account; bookmarks are not synced with Quran.com. If you choose to connect Quran ID (optional), your latest reading position is also saved to it as a Quran Foundation reading session.
        </p>
        <p className="text-sm leading-relaxed text-stone-500">
          Short surah overviews in nightly summaries are reading aids written by the Layal team and are not scholarly tafsir. Imam notes are written by each masjid.
        </p>
      </section>

      <section className="space-y-3 border-t border-stone-200/60 pt-8">
        <h2 className="text-base font-medium text-stone-900">Masajid, schedules &amp; data provenance</h2>
        <ul className="space-y-2 text-sm leading-relaxed text-stone-600">
          <li>Each masjid publishes its own timetable and records where recitation stopped. Nights are marked Confirmed only after the masjid records them.</li>
          <li>Unclaimed listings show only known directory facts; unknown details remain “Unknown” and estimates are labelled as estimates.</li>
          <li>Masajid are ordered by practical criteria such as distance, start time or length — never ranked by merit.</li>
          <li>
            The interactive Ramadan workspace runs on a fixed evening (21 February 2027, Night 15) with illustrative schedules on London masajid near UCL, each in a private per-visitor sandbox.
          </li>
        </ul>
        <p className="text-xs text-stone-500">
          Mushaf page, juz and ruku divisions follow the Madani mushaf (quran-meta, MIT). Map data and London masjid listings © OpenStreetMap contributors (ODbL). Postcode lookup via postcodes.io.
        </p>
      </section>

      <section className="space-y-3 border-t border-stone-200/60 pt-8">
        <h2 className="text-base font-medium text-stone-900">Privacy</h2>
        <ul className="space-y-2 text-sm leading-relaxed text-stone-600">
          <li>Browser geolocation on Discover is used only to measure distances and is not stored on our server. If you save an area preference in My Quran, only a rounded (~1 km) area is saved to your account.</li>
          <li>Nights you attend, personal reading and bookmarks remain private to your account. Masajid cannot see individual attendance.</li>
          <li>Hearing a portion in Taraweeh and reading it yourself are tracked separately so neither overwrites the other.</li>
        </ul>
      </section>

      <details className="rounded-2xl bg-surface p-4 text-xs text-stone-500">
        <summary className="cursor-pointer font-medium text-stone-700 select-none">
          Technical &amp; API diagnostics
        </summary>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-stone-400">Quran Foundation API</dt>
          <dd className="font-medium text-stone-800">
            {!s.configured ? 'Not configured on this server' : s.live?.ok ? `Live (${s.env})` : `Configured (${s.env}), last check failed`}
          </dd>
          {s.live?.ok && (
            <>
              <dt className="text-stone-400">Live check</dt>
              <dd>/chapters returned {s.live.chapters} chapters</dd>
            </>
          )}
          {s.live && !s.live.ok && (
            <>
              <dt className="text-stone-400">Error</dt>
              <dd>{s.live.error}</dd>
            </>
          )}
          <dt className="text-stone-400">Last successful call</dt>
          <dd>{s.lastSuccessAt ?? '—'}</dd>
          <dt className="text-stone-400">Cached responses</dt>
          <dd>
            {s.cache.entries}
            {s.cache.lastFetchedAt ? `, newest ${s.cache.lastFetchedAt}` : ''}
          </dd>
          <dt className="text-stone-400">Resource IDs</dt>
          <dd>
            Translations {Object.values(s.translations).join(', ')} · tafsir {Object.values(s.tafsirs).join(', ')} · recitation {s.recitation}
          </dd>
        </dl>
      </details>
    </div>
  )
}
