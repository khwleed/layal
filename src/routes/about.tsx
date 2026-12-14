import { createFileRoute } from '@tanstack/react-router'
import { getQuranStatus } from '../fns/quran.functions'
import { Card } from '../components/ui'

export const Route = createFileRoute('/about')({
  loader: () => getQuranStatus({ data: { live: true } }),
  head: () => ({ meta: [{ title: 'About Layal · Layal' }] }),
  component: About,
})

function About() {
  const s = Route.useLoaderData()
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:px-8 md:py-10">
      <div>
        <div className="text-xs font-semibold tracking-widest text-gold-ink uppercase dark:text-gold">Layal · ليالٍ</div>
        <h1 className="font-display mt-1 text-3xl">About Layal &amp; our data</h1>
        <p className="mt-1 text-sm text-stone-500">Every masjid’s Taraweeh. One Quran journey.</p>
      </div>

      <Card>
        <h2 className="text-lg font-semibold">Quran content</h2>
        <p className="mt-2 text-sm text-stone-700">
          Arabic text, translations, tafsir and verse-by-verse recitation come from the{' '}
          <a href="https://api-docs.quran.foundation/" className="text-brand underline">Quran Foundation Content API</a>, requested on our server so that
          credentials never reach your browser. Content is cached after the first request. If Quran Foundation cannot be reached, the reader shows only the
          Arabic text from an offline copy and says so on the page. We never write or alter Quran text, translations or tafsir.
        </p>
        <p className="mt-2 text-sm text-stone-700">
          Layal is a doorway into the wider Quran Foundation ecosystem rather than a replacement for it: every verse links to{' '}
          <a href="https://quran.com" className="text-brand underline">Quran.com</a> for deeper study and to its reflections page, where{' '}
          <a href="https://quranreflect.com" className="text-brand underline">QuranReflect</a> posts from the community appear. What we add is the
          congregational side: which portion each masjid recites, and how those nights add up for you. Bookmarks and reading you record here are saved in
          your Layal account only; they are not synced with a Quran.com account (Quran ID sign-in is not connected yet).
        </p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-stone-50 p-4 text-sm">
          <dt className="text-stone-500">Connection</dt>
          <dd className="font-semibold">{!s.configured ? 'Not configured on this server' : s.live?.ok ? `Live (${s.env})` : `Configured (${s.env}), but the last check failed`}</dd>
          {s.live?.ok && (
            <>
              <dt className="text-stone-500">Live check</dt>
              <dd>/chapters returned {s.live.chapters} chapters just now</dd>
            </>
          )}
          {s.live && !s.live.ok && (
            <>
              <dt className="text-stone-500">Error</dt>
              <dd>{s.live.error}</dd>
            </>
          )}
          <dt className="text-stone-500">Last successful call</dt>
          <dd>{s.lastSuccessAt ?? '—'}</dd>
          <dt className="text-stone-500">Cached responses</dt>
          <dd>{s.cache.entries}{s.cache.lastFetchedAt ? `, newest ${s.cache.lastFetchedAt}` : ''}</dd>
          <dt className="text-stone-500">Resources</dt>
          <dd>Translations {Object.values(s.translations).join(', ')} · tafsir {Object.values(s.tafsirs).join(', ')} · recitation {s.recitation}</dd>
        </dl>
        <p className="mt-3 text-sm text-stone-700">
          The short surah overviews and “key passages” in nightly summaries were written by the Layal team as reading aids. They have not been
          reviewed by scholars and are not tafsir. Imam notes are written by each masjid.
        </p>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Masajid and schedules</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-stone-700">
          <li>Each masjid publishes its own timetable and records what was actually recited. Nights are marked <strong>Confirmed</strong> only after the masjid records them; otherwise they are <strong>Planned</strong> or <strong>Estimated</strong>.</li>
          <li><strong>Verified</strong> means the Layal team reviewed the profile with the masjid’s committee. Unclaimed listings show only what is known, and unknown details stay “Unknown”.</li>
          <li>Affiliation is shown only as the institution itself describes it. We never infer it from names, people or places.</li>
          <li>Congregation figures are the masjid’s own: capacity, typical attendance or a reported headcount, each labelled. App check-ins are never presented as attendance numbers.</li>
          <li>Masajid are listed by distance or time. We never rank masajid by merit.</li>
        </ul>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Your privacy</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-stone-700">
          <li>Your location is used only in your browser to measure distances. It is rounded and never stored on our server.</li>
          <li>Nights you attend, portions you read and bookmarks are private to your account. Masajid cannot see who attended.</li>
          <li>Hearing a portion in Taraweeh and reading it yourself are kept separate; neither overwrites the other.</li>
        </ul>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Ramadan preview &amp; sample schedules</h2>
        <p className="mt-2 text-sm text-stone-700">
          The Ramadan preview uses real masajid near UCL in central London. Their names, addresses and locations come from OpenStreetMap. Cards marked{' '}
          <strong>Sample schedule</strong> carry simulated Ramadan 2027 timetables, nightly portions, imams and notes so you can explore the full Layal experience before masajid publish their Ramadan 2027 plans; facilities and congregation size remain unknown. The preview runs on a fixed evening (21 February 2027, night 15) and gives each visitor a private sandbox so changes never affect anyone else.
        </p>
        <p className="mt-2 text-xs text-stone-500">Map data, tiles and the London masjid listings © OpenStreetMap contributors (ODbL). Postcode lookup by postcodes.io.</p>
      </Card>
    </div>
  )
}
