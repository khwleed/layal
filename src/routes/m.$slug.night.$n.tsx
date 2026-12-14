import { Link, createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { getMasjidView, setAttendance } from '../fns/masjid.functions'
import { savePortion } from '../fns/me.functions'
import { formatDate } from '../lib/dates'
import { estimates, formatMinutes, quranComUrl } from '../lib/durations'
import { formatRange, formatRef, fromAyahId, surahs } from '../lib/quran'
import { buildNights } from '../lib/view'
import { NightSummary, juzLabel, pageLabel } from '../components/NightBits'
import { Reader } from '../components/quran/Reader'
import { LayalMark } from '../components/Brand'
import { downloadIcs } from '../lib/ics'
import { ArrowRightIcon, BookIcon, BookmarkIcon, CalendarIcon, ShareIcon, CheckCircleIcon, ChevronRightIcon, ClockIcon, ExternalIcon, HeadphonesIcon, XIcon } from '../components/icons'
import { Card, ErrorText, cx, useAction } from '../components/ui'
import { RecitationStatus } from '../components/RecitationStatus'

export const Route = createFileRoute('/m/$slug/night/$n')({
  loader: async ({ params }) => {
    const n = Number(params.n)
    if (!Number.isInteger(n) || n < 1 || n > 30) throw notFound()
    return { view: await getMasjidView({ data: { slug: params.slug } }), n }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `Night ${loaderData.n} · ${loaderData.view.masjid.name}` : 'Layal' }],
  }),
  component: NightPage,
})

function NightPage() {
  const { view, n } = Route.useLoaderData()
  const { masjid, viewer } = view
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const night = nights[n - 1]
  const next = nights.slice(n).find((x) => x.end !== null)
  const [tab, setTab] = useState<'prepare' | 'read'>('prepare')
  const has = night.end !== null && !night.cancelled
  const est = has ? estimates(night.start, night.end!) : null
  const plannedDiffers = night.actualEnd !== null && night.plannedEnd !== null && night.plannedEnd >= night.start && night.plannedEnd !== night.actualEnd
  const past = n < view.todayNight || (n === view.todayNight && night.actualEnd !== null)

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <nav className="flex items-center justify-between gap-2">
        <Link to="/m/$slug" params={{ slug: masjid.slug }} className="flex h-11 min-w-0 items-center gap-1 rounded-xl pr-3 text-sm font-medium text-brand">
          <ChevronRightIcon size={18} className="shrink-0 rotate-180" /> <span className="truncate">{masjid.name}</span>
        </Link>
        <div className="flex gap-2">
          <NightNav slug={masjid.slug} n={n - 1} disabled={n <= 1} label="Previous night" flip />
          <NightNav slug={masjid.slug} n={n + 1} disabled={n >= 30} label="Next night" />
        </div>
      </nav>

      <header className="hero-pattern mt-3 overflow-hidden rounded-3xl bg-hero p-5 text-hero-ink md:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-widest text-hero-soft uppercase">
          Night {n} · {formatDate(night.date, { weekday: 'long', day: 'numeric', month: 'long' })}
          {night.state === 'tonight' && <span className="rounded-full bg-gold px-2 py-0.5 text-on-gold">Tonight</span>}
        </div>
        {!has ? (
          <h1 className="mt-2 text-3xl font-bold">{night.cancelled ? 'No Taraweeh recitation this night' : 'Nothing is recited this night'}</h1>
        ) : (
          <>
            <h1 className="font-display mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl leading-tight md:text-5xl">
              <span>{formatRef(night.start)}</span>
              <ArrowRightIcon size={26} className="text-hero-soft" />
              <span>{formatRef(night.end!)}</span>
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <RecitationStatus night={night} onHero />
              <span className="text-hero-soft">
                {juzLabel(night.start, night.end!)} · {pageLabel(night.start, night.end!)} · {night.rakaat} rakaat{night.imamName ? ` · ${night.imamName}` : ''}
              </span>
            </div>
            {plannedDiffers && (
              <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-sm text-hero-soft">
                Planned to end at {formatRef(night.plannedEnd!)}; the masjid recorded that it actually stopped at{' '}
                <strong className="text-hero-ink">{formatRef(night.actualEnd!)}</strong> ({night.pages > night.plannedPages ? '+' : '−'}
                {Math.abs(night.pages - night.plannedPages).toFixed(1)} pages).
              </p>
            )}
          </>
        )}
      </header>

      {has && (
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1 lg:hidden" role="tablist" aria-label="View">
          {(['prepare', 'read'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cx('h-11 rounded-xl text-sm font-semibold', tab === t ? 'bg-surface text-stone-900 shadow-sm' : 'text-stone-500')}
            >
              {t === 'prepare' ? (past ? 'Overview' : 'Prepare') : 'Read & listen'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)] lg:items-start">
        <div className={cx('min-w-0 space-y-4 lg:sticky lg:top-6', has && tab !== 'prepare' && 'hidden lg:block')}>
          {has && est && (
            <Card>
              <h2 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">{past ? 'This night' : 'Before Taraweeh'}</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Stat icon={<BookIcon size={18} />} value={formatMinutes(est.readMin)} label="to read it yourself" />
                <Stat icon={<HeadphonesIcon size={18} />} value={formatMinutes(est.listenMin)} label="to listen to it" />
              </div>
              <p className="mt-2 text-xs text-stone-500">
                Estimates from the length ({est.pages.toFixed(1)} mushaf pages). <ClockIcon size={12} className="inline" /> Taraweeh here
                {masjid.taraweehTime ? ` starts ${masjid.taraweehTime}` : ' start time not provided'}
                {masjid.durationMin ? `, usually about ${formatMinutes(masjid.durationMin)}` : ''}.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setTab('read')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 lg:hidden"
                >
                  <BookIcon size={18} /> Read & listen
                </button>
                <a
                  href={quranComUrl(fromAyahId(night.start).surah, fromAyahId(night.start).ayah, fromAyahId(night.start).surah === fromAyahId(night.end!).surah ? fromAyahId(night.end!).ayah : undefined)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Open on Quran.com <ExternalIcon size={14} />
                </a>
              </div>
            </Card>
          )}

          {has && <AfterTaraweeh view={view} n={n} night={night} nextLabel={next ? `Night ${next.n}: ${formatRange(next.start, next.end!)}` : null} nextN={next?.n ?? null} />}

          <Card>
            <h2 className="mb-4 text-lg font-bold">What’s in this portion</h2>
            <NightSummary night={night} />
          </Card>
        </div>

        {has && (
          <div className={cx(tab !== 'read' && 'hidden lg:block')}>
            <Reader start={night.start} end={night.end!} signedIn={viewer.signedIn} label={`night ${n}`} />
          </div>
        )}
      </div>
    </div>
  )
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-stone-50 p-3">
      <div className="flex items-center gap-2 text-brand">{icon}</div>
      <div className="mt-1 text-xl font-bold">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
    </div>
  )
}

/** Private attendance (whole night or part of it), saving for later, and what comes next. */
function AfterTaraweeh({ view, n, night, nextLabel, nextN }: { view: ReturnType<typeof Route.useLoaderData>['view']; n: number; night: ReturnType<typeof buildNights>[number]; nextLabel: string | null; nextN: number | null }) {
  const { masjid, viewer } = view
  const router = useRouter()
  const { pending, error, run } = useAction()
  const attended = viewer.attended.includes(n)
  const partialEnd = viewer.partial[n]
  const [partialOpen, setPartialOpen] = useState(false)
  const [rakaat, setRakaat] = useState(Math.max(2, Math.floor(night.rakaat / 2)))
  const [mode, setMode] = useState<'rakaat' | 'verse'>('rakaat')
  const [lastVerse, setLastVerse] = useState<number>(night.end ? Math.floor((night.start + night.end) / 2) : night.start)
  const verseOptions = night.end ? Array.from({ length: night.end - night.start }, (_, i) => night.start + i) : []
  const exact = viewer.partialExact?.[n] ?? false
  const [saved, setSaved] = useState(false)
  const started = n <= view.todayNight

  const record = (attend: boolean, heardRakaat?: number, heardEndAyah?: number) =>
    run(async () => {
      await setAttendance({ data: { slug: masjid.slug, n, attended: attend, heardRakaat: heardRakaat ?? null, heardEndAyah: heardEndAyah ?? null } })
      setPartialOpen(false)
      await router.invalidate()
    })

  return (
    <Card>
      <h2 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">After Taraweeh</h2>
      {!viewer.signedIn ? (
        <p className="mt-2 text-sm text-stone-600">
          <Link to="/signup" search={{ redirect: `/m/${masjid.slug}/night/${n}` }} className="font-semibold text-brand underline">
            Create a free account
          </Link>{' '}
          to record the nights you pray. Your attendance is private and is never shown to the masjid or anyone else.
        </p>
      ) : !started ? (
        <p className="mt-2 text-sm text-stone-600">You can record this night once it begins.</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              disabled={pending}
              aria-pressed={attended && !partialEnd}
              onClick={() => record(!(attended && !partialEnd))}
              className={cx(
                'inline-flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-60',
                attended && !partialEnd ? 'bg-emerald-700 text-white' : 'bg-gold text-on-gold hover:brightness-105',
              )}
            >
              <CheckCircleIcon size={20} />
              {attended && !partialEnd ? 'I prayed the whole night ✓' : 'I prayed here'}
            </button>
            <button
              onClick={() => setPartialOpen(!partialOpen)}
              aria-expanded={partialOpen}
              className={cx('h-12 rounded-xl border px-4 text-sm font-semibold', partialEnd ? 'border-emerald-500 bg-emerald-50 text-brand-strong' : 'border-stone-200 text-stone-700 hover:bg-stone-50')}
            >
              {partialEnd ? `Part of it (to ${formatRef(partialEnd)}${exact ? '' : ', estimated'})` : 'Only part of it'}
            </button>
          </div>
          {partialOpen && (
            <div className="mt-3 rounded-xl bg-stone-50 p-3">
              <div role="radiogroup" aria-label="How do you know where you stopped?" className="mb-3 inline-flex rounded-lg border border-stone-200 p-0.5 text-sm">
                {(['rakaat', 'verse'] as const).map((k) => (
                  <button
                    key={k}
                    role="radio"
                    aria-checked={mode === k}
                    onClick={() => setMode(k)}
                    className={cx('h-9 rounded-md px-3 font-medium', mode === k ? 'bg-surface text-stone-900 shadow-sm' : 'text-stone-600')}
                  >
                    {k === 'rakaat' ? 'By rakaat' : 'Exact verse'}
                  </button>
                ))}
              </div>
              {mode === 'rakaat' ? (
                <>
                  <label className="text-sm font-medium" htmlFor="rk">
                    Rakaat I prayed: <strong>{rakaat}</strong> of {night.rakaat}
                  </label>
                  <input id="rk" type="range" min={2} max={Math.max(2, night.rakaat - 2)} step={2} value={rakaat} onChange={(e) => setRakaat(Number(e.target.value))} className="mt-2 w-full accent-emerald-600" />
                  <p className="mt-1 text-xs text-stone-500">We estimate where you left by dividing the night evenly across rakaat. It stays marked as estimated in your journey.</p>
                  <button disabled={pending} onClick={() => record(true, rakaat)} className="mt-2 h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
                    Save estimate
                  </button>
                </>
              ) : (
                <>
                  <label className="text-sm font-medium" htmlFor="lv">
                    The last verse I heard
                  </label>
                  <select id="lv" value={lastVerse} onChange={(e) => setLastVerse(Number(e.target.value))} className="mt-2 h-11 w-full rounded-xl border border-stone-200 bg-surface px-3 text-sm">
                    {verseOptions.map((id) => {
                      const { surah, ayah } = fromAyahId(id)
                      return (
                        <option key={id} value={id}>
                          {surahs[surah - 1].translit} {surah}:{ayah}
                        </option>
                      )
                    })}
                  </select>
                  <p className="mt-1 text-xs text-stone-500">If the masjid confirms tonight’s recitation, this counts as confirmed coverage up to your verse.</p>
                  <button disabled={pending} onClick={() => record(true, undefined, lastVerse)} className="mt-2 h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
                    Save
                  </button>
                </>
              )}
            </div>
          )}
          {attended && (
            <p className="mt-3 text-sm text-stone-600">
              Added to{' '}
              <Link to="/me" className="font-semibold text-brand underline">
                your Quran journey
              </Link>
              . Hearing it doesn’t mark it as personally read.
            </p>
          )}
          <ErrorText error={error} />
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-200 pt-4">
        {viewer.signedIn && (
          <button
            onClick={async () => {
              await savePortion({ data: { start: night.start, end: night.end!, label: `Night ${n} at ${masjid.name}` } })
              setSaved(true)
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            <BookmarkIcon size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save for later'}
          </button>
        )}
        <ShareNight
          masjidName={masjid.name}
          n={n}
          date={night.date}
          portion={formatRange(night.start, night.end!)}
          juz={juzLabel(night.start, night.end!)}
          rakaat={night.rakaat}
          isDemo={masjid.isDemo}
          text={`Night ${n} at ${masjid.name}: ${formatRange(night.start, night.end!)}`}
        />
        <button
          type="button"
          onClick={() =>
            downloadIcs(`layal-${masjid.slug}-night-${n}.ics`, [
              {
                uid: `layal-${masjid.slug}-n${n}`,
                title: `Taraweeh · ${masjid.name} (Night ${n})`,
                description: `Recitation: ${formatRange(night.start, night.end!)} (Layal)`,
                location: masjid.address || masjid.name,
                date: night.date,
                startTime: masjid.startTime,
                durationMin: masjid.durationMin,
              },
            ])
          }
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          <CalendarIcon size={15} /> Calendar
        </button>
        {nextN && (
          <Link to="/m/$slug/night/$n" params={{ slug: masjid.slug, n: String(nextN) }} className="inline-flex h-10 min-w-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-stone-50">
            <span className="truncate">Next: {nextLabel}</span> <ArrowRightIcon size={16} />
          </Link>
        )}
      </div>
    </Card>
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

/** Share tonight's portion with a Layal-branded nightly share card preview and copy/share actions. */
function ShareNight({
  masjidName,
  n,
  date,
  portion,
  juz,
  rakaat,
  isDemo,
  text,
}: {
  masjidName: string
  n: number
  date: string
  portion: string
  juz: string
  rakaat: number
  isDemo: boolean
  text: string
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const shareText = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: `Layal · Night ${n}`, text, url })
      else {
        await navigator.clipboard.writeText(`${text}\nRead along on Layal: ${url}`)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {}
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
      >
        <ShareIcon size={16} /> Share card
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share nightly Quran portion"
            className="w-full max-w-md rounded-3xl border border-stone-200 bg-surface p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg text-stone-900">Share tonight’s portion</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-stone-100">
                <XIcon size={18} />
              </button>
            </div>
            <div className="hero-pattern mt-4 overflow-hidden rounded-2xl border border-gold/30 bg-[#140d22] p-6 text-[#fbf7ee]">
              <div className="flex items-center justify-between text-xs text-[#e3c172]">
                <span className="inline-flex items-center gap-1.5 font-semibold tracking-wider uppercase">
                  <LayalMark size={16} /> Layal · ليالٍ
                </span>
                <span>Night {n} · {formatDate(date)}</span>
              </div>
              <div className="mt-4 text-sm text-[#cabde2]">{masjidName}</div>
              <div className="font-display mt-1 text-2xl leading-snug">{portion}</div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#cabde2]">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5">{juz}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5">{rakaat} rakaat</span>
                {isDemo && <span className="rounded-full border border-gold/50 px-2.5 py-0.5 text-[#e3c172]">Sample schedule</span>}
              </div>
              <div className="mt-5 border-t border-white/10 pt-3 text-[11px] text-[#a299b1]">Every night, closer to the Quran.</div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={shareText}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-bold text-on-gold hover:brightness-105"
              >
                <ShareIcon size={16} /> {copied ? 'Copied link & details' : 'Copy / Share'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
