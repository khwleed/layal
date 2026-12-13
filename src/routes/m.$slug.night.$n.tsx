import { Link, createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { getAyahs, getMasjidView, setAttendance } from '../fns/masjid.functions'
import { formatDate } from '../lib/dates'
import { formatRef, fromAyahId, surahs } from '../lib/quran'
import { buildNights } from '../lib/view'
import { NightSummary, juzLabel, pageLabel } from '../components/NightBits'
import { ArrowRightIcon, CheckCircleIcon, ChevronRightIcon } from '../components/icons'
import { Card, cx, useAction } from '../components/ui'

export const Route = createFileRoute('/m/$slug/night/$n')({
  loader: async ({ params }) => {
    const n = Number(params.n)
    if (!Number.isInteger(n) || n < 1 || n > 30) throw notFound()
    return { view: await getMasjidView({ data: { slug: params.slug } }), n }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `Night ${loaderData.n} · ${loaderData.view.masjid.name}` : 'Taraweeh Tracker' }],
  }),
  component: NightPage,
})

function NightPage() {
  const { view, n } = Route.useLoaderData()
  const { masjid, viewer } = view
  const router = useRouter()
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const night = nights[n - 1]
  const attended = viewer.attended.includes(n)
  const { pending, run } = useAction()
  const diff = night.actualEnd !== null && night.plannedPages > 0 ? night.pages - night.plannedPages : 0
  const [tab, setTab] = useState<'read' | 'summary'>('read')

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <nav className="flex items-center justify-between gap-2">
        <Link to="/m/$slug" params={{ slug: masjid.slug }} className="flex h-11 items-center gap-1 rounded-xl pr-3 text-sm font-medium text-brand">
          <ChevronRightIcon size={18} className="rotate-180" /> {masjid.name}
        </Link>
        <div className="flex gap-2">
          <NightNav slug={masjid.slug} n={n - 1} disabled={n <= 1} label="Previous night" flip />
          <NightNav slug={masjid.slug} n={n + 1} disabled={n >= 30} label="Next night" />
        </div>
      </nav>

      <header className="mt-3 rounded-3xl bg-hero p-5 text-hero-ink md:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-widest text-hero-soft uppercase">
          Night {n} · {formatDate(night.date, { weekday: 'short', day: 'numeric', month: 'short' })}
          {night.state === 'tonight' && <span className="rounded-full bg-gold px-2 py-0.5 text-on-gold">Tonight</span>}
        </div>
        {night.cancelled || night.end === null ? (
          <h1 className="mt-2 text-3xl font-bold">{night.cancelled ? 'Cancelled' : 'No recitation'}</h1>
        ) : (
          <>
            <h1 className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-bold leading-tight md:text-4xl">
              <span>{formatRef(night.start)}</span>
              <ArrowRightIcon size={24} className="text-hero-soft" />
              <span>{formatRef(night.end)}</span>
            </h1>
            <div className="mt-4 flex flex-wrap gap-2 text-sm font-medium">
              <span className="rounded-full bg-white/15 px-3 py-1">{juzLabel(night.start, night.end)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1">{pageLabel(night.start, night.end)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1">{night.rakaat} rakaat</span>
              {night.imamName && <span className="rounded-full bg-white/15 px-3 py-1">{night.imamName}</span>}
              {Math.abs(diff) >= 0.5 && (
                <span className={cx('rounded-full px-3 py-1 font-bold text-on-gold', diff > 0 ? 'bg-gold' : 'bg-sky-400')}>
                  {diff > 0 ? '+' : '−'}
                  {Math.abs(diff).toFixed(1)} pages vs plan
                </span>
              )}
            </div>
          </>
        )}
        {viewer.signedIn && n <= view.todayNight && night.end !== null && (
          <button
            className={cx(
              'mt-5 inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-60',
              attended ? 'bg-white/15 text-white' : 'bg-gold text-on-gold hover:brightness-105',
            )}
            disabled={pending}
            aria-pressed={attended}
            onClick={() =>
              run(async () => {
                await setAttendance({ data: { slug: masjid.slug, n, attended: !attended } })
                await router.invalidate()
              })
            }
          >
            <CheckCircleIcon size={20} />
            {attended ? 'Attended' : 'I was there'}
          </button>
        )}
      </header>

      {night.end !== null && (
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1 lg:hidden" role="tablist" aria-label="View">
          {(['read', 'summary'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cx('h-11 rounded-xl text-sm font-semibold', tab === t ? 'bg-surface text-stone-900 shadow-sm' : 'text-stone-500')}
            >
              {t === 'read' ? 'Read along' : 'Summary'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start">
        <Card className={cx('lg:sticky lg:top-6', night.end !== null && tab !== 'summary' && 'hidden lg:block')}>
          <h2 className="mb-4 text-lg font-bold">Summary</h2>
          <NightSummary night={night} />
        </Card>
        {night.end !== null && (
          <div className={cx(tab !== 'read' && 'hidden lg:block')}>
            <ReadAlong start={night.start} end={night.end} />
          </div>
        )}
      </div>
    </div>
  )
}

function NightNav({ slug, n, disabled, label, flip }: { slug: string; n: number; disabled: boolean; label: string; flip?: boolean }) {
  const cls = 'flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-surface text-stone-700'
  if (disabled)
    return (
      <span aria-hidden="true" className={cx(cls, 'opacity-40')}>
        <ChevronRightIcon size={18} className={flip ? 'rotate-180' : undefined} />
      </span>
    )
  return (
    <Link to="/m/$slug/night/$n" params={{ slug, n: String(n) }} aria-label={label} className={cx(cls, 'hover:border-emerald-500')}>
      <ChevronRightIcon size={18} className={flip ? 'rotate-180' : undefined} />
    </Link>
  )
}

type Lang = 'en' | 'ur' | 'none'

function ReadAlong({ start, end }: { start: number; end: number }) {
  const [lang, setLang] = useState<Lang>('en')
  const open = true
  const [verses, setVerses] = useState<{ id: number; text: string; translation: string }[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let live = true
    setVerses(null)
    getAyahs({ data: { start, end, lang: lang === 'ur' ? 'ur' : 'en' } })
      .then((v) => live && setVerses(v))
      .catch((e) => live && setError(String(e.message ?? e)))
    return () => {
      live = false
    }
  }, [open, start, end, lang])

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Read along</h2>
        {open && (
          <div className="flex gap-1 rounded-xl bg-stone-100 p-1 text-sm" role="group" aria-label="Translation">
            {(['en', 'ur', 'none'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={cx('h-9 rounded-lg px-3 font-medium', lang === l ? 'bg-emerald-700 text-white' : 'text-stone-600 hover:text-stone-900')}
              >
                {l === 'en' ? 'EN' : l === 'ur' ? 'اردو' : 'Arabic'}
              </button>
            ))}
          </div>
        )}
      </div>
      {error ? (
        <p className="mt-3 text-red-700">{error}</p>
      ) : !verses ? (
        <p className="mt-3 text-stone-500">Loading…</p>
      ) : (
        <div className="mt-4 space-y-5">
          {verses.map((v) => {
            const ref = fromAyahId(v.id)
            const s = surahs[ref.surah - 1]
            return (
              <div key={v.id}>
                {ref.ayah === 1 && (
                  <div className="mb-4 mt-6 rounded-lg bg-emerald-50 py-3 text-center">
                    <div className="arabic text-2xl text-brand-deep">{s.name}</div>
                    <div className="text-sm text-brand-strong">{s.n}. {s.translit} — {s.meaning}</div>
                  </div>
                )}
                <p className="arabic text-right text-2xl text-stone-900">
                  {v.text} <span className="mx-1 text-base text-brand">﴿{ref.ayah.toLocaleString('ar-EG')}﴾</span>
                </p>
                {lang !== 'none' && (
                  <p className={cx('mt-1 text-stone-700', lang === 'ur' && 'text-right')} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
                    <span className="mr-1 text-xs text-stone-400">{ref.surah}:{ref.ayah}</span> {v.translation}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
