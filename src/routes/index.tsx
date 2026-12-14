import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { startDemo } from '../fns/auth.functions'
import { LayalWordmark } from '../components/Brand'
import { ThemeToggle } from '../components/ThemeToggle'
import {
  ArrowRightIcon,
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  HeadphonesIcon,
  MapPinIcon,
  MasjidIcon,
  SparkIcon,
} from '../components/icons'
import { cx } from '../components/ui'

export const Route = createFileRoute('/')({
  component: Landing,
})

function Landing() {
  const { viewer, follows } = Route.useRouteContext()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const launchRamadan = async () => {
    setBusy(true)
    setErr(null)
    try {
      await startDemo()
      await router.invalidate()
      await router.navigate({ to: '/discover' })
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-page text-stone-900">
      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-8">
        <LayalWordmark to="/" />
        <div className="flex items-center gap-1.5">
          <Link to="/discover" className="hidden h-10 items-center rounded-xl px-3.5 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 sm:inline-flex">
            Discover
          </Link>
          <Link to="/about" className="hidden h-10 items-center rounded-xl px-3.5 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 sm:inline-flex">
            About
          </Link>
          <ThemeToggle />
          {viewer || follows.length ? (
            <Link
              to={viewer ? '/me' : '/my-masjid'}
              className="ml-1 inline-flex h-10 items-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              Open Layal
            </Link>
          ) : (
            <Link
              to="/login"
              className="ml-1 inline-flex h-10 items-center rounded-xl border border-stone-200 bg-surface px-4 text-sm font-semibold text-stone-800 transition hover:bg-stone-100"
            >
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[540px] bg-[radial-gradient(ellipse_at_top_right,rgba(134,106,215,0.18),transparent_58%),radial-gradient(ellipse_at_top_left,rgba(222,185,100,0.09),transparent_50%)]" />
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-8 md:grid-cols-[1.08fr_0.92fr] md:px-8 md:pb-24 md:pt-14">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-gold-soft/45 px-3 py-1 text-xs font-semibold text-gold-ink">
                <SparkIcon size={13} className="text-gold" /> Every masjid’s Taraweeh. One Quran journey.
              </div>
              <h1 className="font-display mt-5 text-4xl leading-[1.06] font-semibold tracking-tight text-stone-900 sm:text-6xl">
                Every night, closer to the Quran.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600 sm:text-lg">
                Discover where to pray, prepare for tonight’s recitation and follow your Quran journey throughout Ramadan.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                {viewer ? (
                  <Link
                    to="/me"
                    className="inline-flex h-13 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-gold px-6 text-base font-bold text-on-gold shadow-lg shadow-black/15 transition hover:brightness-105"
                  >
                    Continue your journey <ArrowRightIcon size={18} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={launchRamadan}
                    className="inline-flex h-13 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-gold px-6 text-base font-bold text-on-gold shadow-lg shadow-black/15 transition hover:brightness-105 disabled:opacity-60"
                  >
                    {busy ? 'Opening Ramadan preview…' : 'Explore Ramadan'} <ArrowRightIcon size={18} />
                  </button>
                )}
                <Link
                  to="/discover"
                  className="inline-flex h-13 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-stone-300 bg-surface px-6 text-base font-semibold text-stone-900 transition hover:border-stone-400 hover:bg-stone-100"
                >
                  <MapPinIcon size={18} className="text-brand" /> Find your masjid
                </Link>
              </div>

              {err && <p className="mt-3 text-sm text-amber-700">{err}</p>}

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-500">
                <span>62 London masajid listed</span>
                <span aria-hidden="true">·</span>
                <span>No sign-up needed to explore</span>
                <span aria-hidden="true">·</span>
                <Link to="/setup" className="font-semibold text-brand underline-offset-4 hover:underline">
                  For imams &amp; committees: publish your schedule →
                </Link>
              </div>
            </div>

            {/* Interactive Product Preview */}
            <InteractivePreview />
          </div>
        </section>

        {/* Three connected pillars */}
        <section className="border-t border-stone-200 bg-surface/60">
          <div className="mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-20">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold tracking-widest text-gold-ink uppercase dark:text-gold">How Layal works</div>
              <h2 className="font-display mt-2 text-3xl tracking-tight text-stone-900">
                From choosing a masjid to completing the Quran
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              <Pillar
                icon={<MapPinIcon size={20} />}
                title="Discover by masjid or surah"
                body="Compare nearby masajid by start time, rakaat, khatm night, sisters’ facilities, or search which masjid is reciting Surah Al-Kahf or Juz 16 tonight."
              />
              <Pillar
                icon={<HeadphonesIcon size={20} />}
                title="Prepare before Maghrib"
                body="Read tonight’s exact portion in Uthmani Arabic with English or Urdu translation, verse-by-verse recitation audio and tafsir from Quran Foundation."
              />
              <Pillar
                icon={<BookIcon size={20} />}
                title="One atlas across every masjid"
                body="Pray at different masajid through the month. Layal maps every heard and personally read verse onto a 30-juz geometric atlas and recommends how to fill gaps."
              />
            </div>
          </div>
        </section>

        {/* Mosque administrators callout */}
        <section className="border-t border-stone-200">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 md:grid-cols-[1.2fr_0.8fr] md:px-8">
            <div>
              <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">For imams &amp; masjid committees</div>
              <h2 className="font-display mt-2 text-2xl tracking-tight text-stone-900 md:text-3xl">
                Publish your Taraweeh plan in minutes — and adjust in one tap
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-600">
                Choose a pace, print an entrance QR poster, and record where the imam stopped after prayer. Remaining nights rebalance automatically so your congregation always knows tonight’s recitation.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <Link
                to="/setup"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <MasjidIcon size={18} /> Register your masjid
              </Link>
              <Link
                to="/join"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-surface px-5 text-sm font-semibold text-stone-800 transition hover:bg-stone-100"
              >
                Follow a masjid
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-xs text-stone-500 md:px-8">
          <p>
            <strong className="font-semibold text-stone-700">Layal</strong> (ليالٍ) · Quran text, translations, tafsir and audio from the{' '}
            <a className="underline" href="https://api-docs.quran.foundation/" target="_blank" rel="noreferrer">
              Quran Foundation Content API
            </a>
            . Map data © OpenStreetMap contributors (ODbL).
          </p>
          <Link to="/about" className="font-medium text-brand hover:underline">
            About Layal &amp; data
          </Link>
        </div>
      </footer>
    </div>
  )
}

function Pillar({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-surface p-6">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-brand-strong">{icon}</span>
      <h3 className="font-display mt-4 text-xl text-stone-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-stone-600">{body}</p>
    </div>
  )
}

const PREVIEW_JUZ = [
  { n: 1, surah: 'Al-Fatihah · Al-Baqarah', pct: 100, status: 'confirmed' },
  { n: 2, surah: 'Al-Baqarah', pct: 100, status: 'confirmed' },
  { n: 3, surah: 'Al-Baqarah · Ali ‘Imran', pct: 100, status: 'confirmed' },
  { n: 14, surah: 'Al-Hijr · An-Nahl', pct: 100, status: 'confirmed' },
  { n: 15, surah: 'Al-Isra · Al-Kahf', pct: 68, status: 'tonight' },
  { n: 16, surah: 'Al-Kahf · Maryam · Ta-Ha', pct: 0, status: 'upcoming' },
] as const

/** Interactive hero product preview connecting Atlas, Discover, and Tonight's Recitation. */
function InteractivePreview() {
  const [tab, setTab] = useState<'atlas' | 'discover' | 'tonight'>('atlas')
  const [hoverJuz, setHoverJuz] = useState<number | null>(15)

  const activeJuzInfo =
    PREVIEW_JUZ.find((x) => x.n === hoverJuz) ??
    (hoverJuz && hoverJuz <= 14
      ? { n: hoverJuz, surah: `Juz ${hoverJuz} · Heard in Taraweeh`, pct: 100, status: 'confirmed' as const }
      : hoverJuz === 30
        ? { n: 30, surah: 'Juz ‘Amma · Read yourself', pct: 100, status: 'read' as const }
        : { n: hoverJuz ?? 15, surah: `Juz ${hoverJuz ?? 15} · Upcoming nights`, pct: 0, status: 'upcoming' as const })

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="pointer-events-none absolute -inset-6 rounded-[2.5rem] bg-emerald-600/20 blur-3xl" />
      <div className="relative overflow-hidden rounded-[2rem] border border-stone-200 bg-surface shadow-2xl">
        {/* Interactive tab bar */}
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/70 px-3 py-2.5">
          <div className="flex gap-1" role="tablist" aria-label="Product preview views">
            {(
              [
                ['atlas', 'Quran Atlas'],
                ['discover', 'Discover'],
                ['tonight', 'Tonight'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cx(
                  'h-8 rounded-xl px-3 text-xs font-semibold transition',
                  tab === k ? 'bg-hero text-hero-ink shadow-sm' : 'text-stone-500 hover:text-stone-900',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-medium text-stone-400">Night 15 / 30</span>
        </div>

        <div className="p-5">
          {tab === 'atlas' && (
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold tracking-widest text-gold-ink uppercase dark:text-gold">30-Juz Radial Atlas</div>
                  <div className="font-display text-lg text-stone-900">Your Quran journey</div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-brand-strong">52% heard</span>
              </div>

              {/* Interactive mini 30-juz rosette */}
              <div className="mx-auto my-3 w-56">
                <svg viewBox="-115 -115 230 230" className="h-auto w-full select-none" role="img" aria-label="Interactive 30-juz Quran atlas preview">
                  {Array.from({ length: 30 }, (_, i) => {
                    const n = i + 1
                    const step = 360 / 30
                    const a0 = ((n - 1) * step + 1.4 - 90) * (Math.PI / 180)
                    const a1 = (n * step - 1.4 - 90) * (Math.PI / 180)
                    const r0 = 42
                    const r1 = n === hoverJuz ? 98 : 92
                    const x0 = (r1 * Math.cos(a0)).toFixed(1)
                    const y0 = (r1 * Math.sin(a0)).toFixed(1)
                    const x1 = (r1 * Math.cos(a1)).toFixed(1)
                    const y1 = (r1 * Math.sin(a1)).toFixed(1)
                    const x2 = (r0 * Math.cos(a1)).toFixed(1)
                    const y2 = (r0 * Math.sin(a1)).toFixed(1)
                    const x3 = (r0 * Math.cos(a0)).toFixed(1)
                    const y3 = (r0 * Math.sin(a0)).toFixed(1)
                    const d = `M ${x0} ${y0} A ${r1} ${r1} 0 0 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 0 0 ${x3} ${y3} Z`
                    const fill =
                      n <= 14
                        ? 'fill-emerald-500'
                        : n === 15
                          ? 'fill-emerald-300'
                          : n === 30
                            ? 'fill-gold'
                            : 'fill-stone-200'
                    return (
                      <path
                        key={n}
                        d={d}
                        onMouseEnter={() => setHoverJuz(n)}
                        onClick={() => setHoverJuz(n)}
                        className={cx(
                          fill,
                          'cursor-pointer transition-all duration-150',
                          hoverJuz === n ? 'stroke-gold stroke-[2]' : 'opacity-90 hover:opacity-100',
                        )}
                      />
                    )
                  })}
                  <rect x={-26} y={-26} width={52} height={52} className="fill-surface stroke-gold/50" strokeWidth={1} />
                  <rect x={-26} y={-26} width={52} height={52} transform="rotate(45)" className="fill-surface stroke-gold/50" strokeWidth={1} />
                  <circle r={24} className="fill-surface" />
                  <text y={-5} textAnchor="middle" className="fill-stone-500 text-[8px] font-semibold tracking-widest uppercase">
                    Juz {activeJuzInfo.n}
                  </text>
                  <text y={12} textAnchor="middle" className="fill-stone-900 font-display text-[17px]">
                    {activeJuzInfo.pct}%
                  </text>
                </svg>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-semibold text-stone-900">Juz {activeJuzInfo.n}</span>
                  <span className="ml-1.5 text-stone-500">{activeJuzInfo.surah}</span>
                </div>
                <span className="font-semibold text-brand">Hover any juz</span>
              </div>
            </div>
          )}

          {tab === 'discover' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Near Bloomsbury, London</span>
                <span className="font-semibold text-brand">Tonight · Night 15</span>
              </div>
              {[
                { name: 'King’s Cross Mosque', dist: '0.6 mi', time: '9:15 PM', portion: 'Al-Isra 1 → Al-Kahf 74', rakaat: '8 rakaat', badge: 'New to you' },
                { name: 'Holborn Mosque', dist: '0.9 mi', time: '9:00 PM', portion: 'Al-Kahf 75 → Ta-Ha 135', rakaat: '20 rakaat', badge: 'Khatm N27' },
                { name: 'London Central Mosque', dist: '1.8 mi', time: '9:15 PM', portion: 'Al-Isra 1 → Al-Kahf 74', rakaat: '20 rakaat', badge: 'Sisters’ space' },
              ].map((m, idx) => (
                <div
                  key={m.name}
                  className={cx(
                    'rounded-2xl border p-3.5 transition',
                    idx === 0 ? 'border-gold/60 bg-hero text-hero-ink' : 'border-stone-200 bg-stone-50/70 text-stone-900',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">{m.name}</div>
                      <div className={cx('text-[11px]', idx === 0 ? 'text-hero-soft' : 'text-stone-500')}>
                        {m.dist} · {m.rakaat} · {m.badge}
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums">{m.time}</span>
                  </div>
                  <div className={cx('mt-2 text-xs font-medium', idx === 0 ? 'text-gold' : 'text-brand-strong')}>{m.portion}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'tonight' && (
            <div>
              <div className="hero-pattern rounded-2xl bg-hero p-4 text-hero-ink">
                <div className="flex items-center justify-between text-[11px] font-semibold tracking-widest text-hero-soft uppercase">
                  <span>Tonight · 9:15 PM</span>
                  <span className="text-gold">Juz 15</span>
                </div>
                <div className="font-display mt-1 text-xl">Al-Isra 1 → Al-Kahf 74</div>
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">20 pages</span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">8 rakaat</span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">~25 min prep</span>
                </div>
              </div>
              <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50/80 p-4">
                <p className="arabic text-right text-xl leading-loose text-stone-900" lang="ar">
                  سُبْحَٰنَ ٱلَّذِىٓ أَسْرَىٰ بِعَبْدِهِۦ لَيْلًا مِّنَ ٱلْمَسْجِدِ ٱلْحَرَامِ إِلَى ٱلْمَسْجِدِ ٱلْأَقْصَا
                </p>
                <p className="mt-2 text-xs leading-relaxed text-stone-600">
                  Exalted is He who took His Servant by night from al-Masjid al-Haram to al-Masjid al-Aqsa…
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-2.5 text-[11px] text-stone-500">
                  <span className="inline-flex items-center gap-1 font-medium text-brand">
                    <CheckCircleIcon size={13} /> Arabic · Translation · Audio · Tafsir
                  </span>
                  <span>Al-Isra 17:1</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
