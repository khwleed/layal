import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { LayalWordmark } from '../components/Brand'
import { CelestialSky } from '../components/CelestialSky'
import { ArrowRightIcon, BookIcon, HeadphonesIcon, MapPinIcon, MasjidIcon, SettingsIcon } from '../components/icons'
import { ThemeToggle } from '../components/ThemeToggle'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [{ title: 'Layal — Every night, closer to the Quran.' }],
  }),
  component: LandingPage,
})

type SampleJuz = {
  juz: number
  surahs: string
  heard: number
  read: number
  upcoming?: boolean
}

const SAMPLE_ATLAS: SampleJuz[] = [
  { juz: 1, surahs: 'Al-Fatihah · Al-Baqarah', heard: 100, read: 0 },
  { juz: 2, surahs: 'Al-Baqarah', heard: 100, read: 0 },
  { juz: 3, surahs: 'Al-Baqarah · Ali Imran', heard: 100, read: 0 },
  { juz: 4, surahs: 'Ali Imran · An-Nisa', heard: 100, read: 0 },
  { juz: 5, surahs: 'An-Nisa', heard: 100, read: 0 },
  { juz: 6, surahs: 'An-Nisa · Al-Maidah', heard: 100, read: 0 },
  { juz: 7, surahs: 'Al-Maidah · Al-Anam', heard: 100, read: 0 },
  { juz: 8, surahs: 'Al-Anam · Al-Araf', heard: 100, read: 0 },
  { juz: 9, surahs: 'Al-Araf · Al-Anfal', heard: 100, read: 0 },
  { juz: 10, surahs: 'Al-Anfal · At-Tawbah', heard: 82, read: 0 },
  { juz: 11, surahs: 'At-Tawbah · Yunus · Hud', heard: 100, read: 0 },
  { juz: 12, surahs: 'Hud · Yusuf', heard: 100, read: 0 },
  { juz: 13, surahs: 'Yusuf · Ar-Rad · Ibrahim', heard: 100, read: 0 },
  { juz: 14, surahs: 'Al-Hijr · An-Nahl', heard: 94, read: 6 },
  { juz: 15, surahs: 'Al-Isra · Al-Kahf', heard: 68, read: 14 },
  { juz: 16, surahs: 'Al-Kahf · Maryam · Taha', heard: 18, read: 32, upcoming: true },
  { juz: 17, surahs: 'Al-Anbya · Al-Hajj', heard: 0, read: 0, upcoming: true },
  { juz: 18, surahs: 'Al-Muminun · An-Nur', heard: 0, read: 0, upcoming: true },
  { juz: 19, surahs: 'Al-Furqan · Ash-Shuara', heard: 0, read: 0, upcoming: true },
  { juz: 20, surahs: 'An-Naml · Al-Qasas', heard: 0, read: 0, upcoming: true },
  { juz: 21, surahs: 'Al-Ankabut · Ar-Rum', heard: 0, read: 0, upcoming: true },
  { juz: 22, surahs: 'Al-Ahzab · Saba · Fatir', heard: 0, read: 0, upcoming: true },
  { juz: 23, surahs: 'Ya-Sin · As-Saffat', heard: 0, read: 0, upcoming: true },
  { juz: 24, surahs: 'Az-Zumar · Ghafir', heard: 0, read: 0, upcoming: true },
  { juz: 25, surahs: 'Fussilat · Ash-Shura', heard: 0, read: 0, upcoming: true },
  { juz: 26, surahs: 'Al-Ahqaf · Muhammad', heard: 0, read: 0, upcoming: true },
  { juz: 27, surahs: 'Adh-Dhariyat · Ar-Rahman', heard: 0, read: 0, upcoming: true },
  { juz: 28, surahs: 'Al-Mujadila · At-Tahrim', heard: 100, read: 0 },
  { juz: 29, surahs: 'Al-Mulk · Al-Mursalat', heard: 100, read: 0 },
  { juz: 30, surahs: 'An-Naba · An-Nas', heard: 0, read: 100 },
]

function LandingPage() {
  const { viewer, follows } = Route.useRouteContext()
  const [selectedJuz, setSelectedJuz] = useState(15)

  return (
    <div className="relative min-h-screen overflow-x-clip bg-page text-stone-900">
      <section className="relative overflow-hidden">
        <CelestialSky />

        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6 md:px-10">
          <LayalWordmark to="/" size="md" />
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Landing">
            <Link
              to="/discover"
              className="hidden h-9 items-center rounded-lg px-3 text-sm text-stone-500 transition hover:text-stone-900 sm:inline-flex"
            >
              Discover
            </Link>
            <Link
              to="/about"
              className="hidden h-9 items-center rounded-lg px-3 text-sm text-stone-500 transition hover:text-stone-900 sm:inline-flex"
            >
              About
            </Link>
            <ThemeToggle />
            <Link
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-100/70 hover:text-stone-900"
            >
              <SettingsIcon size={17} />
            </Link>
            {viewer || follows.length > 0 ? (
              <Link
                to="/my-masjid"
                className="inline-flex h-9 items-center rounded-lg bg-stone-100 px-3.5 text-sm font-medium text-stone-800 transition hover:bg-stone-200"
              >
                Open app
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100/70 hover:text-stone-900"
              >
                Sign in
              </Link>
            )}
          </nav>
        </header>

        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-20 md:px-10 md:pt-20 md:pb-28 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16">
          <div className="max-w-xl">
            <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-stone-900 sm:text-5xl lg:text-[3.75rem]">
              Every night, closer to the Quran.
            </h1>

            <p className="mt-6 max-w-md text-base leading-relaxed text-stone-500 sm:text-lg">
              See what each masjid is reciting tonight, prepare before prayer, and follow your Quran journey across Ramadan.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link
                to={viewer ? '/me' : follows.length > 0 ? '/my-masjid' : '/join'}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-stone-900 px-6 text-sm font-semibold text-page transition hover:opacity-90"
              >
                {viewer || follows.length > 0 ? 'Continue your journey' : 'Follow your masjid'}
                <ArrowRightIcon size={16} />
              </Link>
              <Link
                to="/setup"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-stone-300/80 px-5 text-sm font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-100/50"
              >
                <MasjidIcon size={15} className="text-stone-500" /> Register your masjid
              </Link>
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center">
            <FloatingHeroAtlas selected={selectedJuz} onSelect={setSelectedJuz} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl border-t border-stone-200/60 px-6 py-20 md:px-10 md:py-24">
        <div className="max-w-lg">
          <h2 className="font-display text-3xl tracking-tight text-stone-900 sm:text-4xl">
            One quiet rhythm for all thirty nights.
          </h2>
        </div>

        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-12">
          <JourneyStep
            index="01"
            icon={<MapPinIcon size={18} />}
            title="Discover"
            body="Find nearby masajid by location, prayer time, rakaat, or the surah being recited tonight."
            preview={
              <div className="mt-5 space-y-2 border-t border-stone-200/60 pt-4 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-stone-800">King’s Cross Mosque</span>
                  <span className="text-stone-500">9:00 pm</span>
                </div>
                <div className="text-brand">Al-Isra 31 – Al-Kahf 110</div>
              </div>
            }
          />
          <JourneyStep
            index="02"
            icon={<HeadphonesIcon size={18} />}
            title="Prepare"
            body="Read the Arabic text, translation, and tafsir or listen to tonight’s exact portion before Isha."
            preview={
              <div className="mt-5 border-t border-stone-200/60 pt-4 text-xs">
                <div className="arabic text-right text-base leading-loose text-stone-800">
                  سُبْحَٰنَ ٱلَّذِىٓ أَسْرَىٰ بِعَبْدِهِۦ لَيْلًۭا
                </div>
                <div className="mt-1 text-stone-500">Al-Isra · Ayah 1</div>
              </div>
            }
          />
          <JourneyStep
            index="03"
            icon={<BookIcon size={18} />}
            title="Follow your Quran"
            body="Every night you pray or read merges into one 30-juz atlas, even across different masajid."
            preview={
              <div className="mt-5 border-t border-stone-200/60 pt-4 text-xs">
                <div className="flex items-center justify-between text-stone-500">
                  <span>Ramadan progress</span>
                  <span className="font-medium text-stone-800">55% heard or read</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/70">
                  <div className="h-full w-[55%] rounded-full bg-emerald-500" />
                </div>
              </div>
            }
          />
        </div>
      </section>

      <section className="mx-auto max-w-6xl border-t border-stone-200/60 px-6 py-20 md:px-10">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-lg">
            <h2 className="font-display text-3xl tracking-tight text-stone-900">
              For imams &amp; masjid committees
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-500 sm:text-base">
              Publish your Ramadan schedule once. If a night stops earlier or further than planned, record the ayah in seconds and keep your khatm date on track.
            </p>
          </div>
          <Link
            to="/setup"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-stone-300 px-5 text-sm font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-100/60"
          >
            Register your masjid <ArrowRightIcon size={15} />
          </Link>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl border-t border-stone-200/60 px-6 py-8 text-xs text-stone-500 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong className="font-medium text-stone-700">Layal</strong> · ليالٍ
          </span>
          <div className="flex items-center gap-5">
            <Link to="/discover" className="transition hover:text-stone-900">
              Discover
            </Link>
            <Link to="/about" className="transition hover:text-stone-900">
              About &amp; data
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function JourneyStep({
  index,
  icon,
  title,
  body,
  preview,
}: {
  index: string
  icon: ReactNode
  title: string
  body: string
  preview: ReactNode
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2.5 text-stone-400">
        <span className="text-xs font-medium tabular-nums">{index}</span>
        <span className="text-brand">{icon}</span>
      </div>
      <h3 className="mt-4 text-lg font-medium text-stone-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-stone-500">{body}</p>
      <div className="mt-auto">{preview}</div>
    </div>
  )
}

function FloatingHeroAtlas({ selected, onSelect }: { selected: number; onSelect: (j: number) => void }) {
  const active = SAMPLE_ATLAS.find((j) => j.juz === selected) ?? SAMPLE_ATLAS[14]
  const inner = 56
  const outer = 132
  const span = (Math.PI * 2) / 30
  const gap = 0.022

  const wedge = (i: number, r0: number, r1: number) => {
    const a0 = i * span - Math.PI / 2 + gap
    const a1 = (i + 1) * span - Math.PI / 2 - gap
    const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`
    return `M${p(r0, a0)} L${p(r1, a0)} A${r1},${r1} 0 0,1 ${p(r1, a1)} L${p(r0, a1)} A${r0},${r0} 0 0,0 ${p(r0, a0)} Z`
  }

  return (
    <div className="relative flex w-full max-w-[390px] flex-col items-center">
      <svg
        viewBox="-160 -160 320 320"
        className="w-full max-w-[350px] overflow-visible"
        role="img"
        aria-label="Interactive 30-juz Quran atlas"
      >
        <circle r={148} fill="none" stroke="currentColor" className="text-stone-300/35" strokeWidth={0.75} />
        <circle r={48} fill="none" stroke="var(--color-gold)" strokeOpacity={0.28} strokeWidth={0.85} />

        <g transform="translate(0, -148)">
          <circle r={4} fill="var(--color-gold)" />
          <circle cx={1.8} cy={-0.6} r={3.4} fill="var(--color-page)" />
        </g>

        {SAMPLE_ATLAS.map((j, i) => {
          const isSel = j.juz === selected
          const rHeard = inner + (outer - inner) * (j.heard / 100)
          const rRead = rHeard + (outer - inner) * (j.read / 100)
          return (
            <g
              key={j.juz}
              onMouseEnter={() => onSelect(j.juz)}
              onClick={() => onSelect(j.juz)}
              className="cursor-pointer transition-transform duration-300"
              style={{ transform: isSel ? 'scale(1.03)' : 'scale(1)' }}
            >
              <path
                d={wedge(i, inner, outer)}
                fill="currentColor"
                className="text-stone-100/70 transition-colors"
                stroke={j.upcoming && j.heard === 0 && j.read === 0 ? 'currentColor' : 'none'}
                strokeWidth={j.upcoming ? 0.6 : 0}
                strokeDasharray={j.upcoming ? '2 2' : undefined}
              />
              {j.heard > 0 && (
                <path
                  d={wedge(i, inner, rHeard)}
                  fill="var(--t-brand-500)"
                  fillOpacity={isSel ? 1 : 0.82}
                />
              )}
              {j.read > 0 && (
                <path
                  d={wedge(i, rHeard, rRead)}
                  fill="var(--color-gold)"
                  fillOpacity={isSel ? 1 : 0.88}
                />
              )}
              {isSel && (
                <path
                  d={wedge(i, inner - 1, outer + 2)}
                  fill="none"
                  stroke="var(--color-gold)"
                  strokeWidth={1.5}
                />
              )}
            </g>
          )
        })}

        <g pointerEvents="none" textAnchor="middle">
          <text y={-10} fontSize={10} letterSpacing={1.4} fill="currentColor" className="fill-stone-400 uppercase">
            Juz {active.juz}
          </text>
          <text y={14} fontSize={26} fontWeight={500} fill="currentColor" className="fill-stone-900 tabular-nums">
            {active.heard + active.read}%
          </text>
          <text y={29} fontSize={9.5} fill="currentColor" className="fill-stone-500">
            {active.heard > 0 ? `${active.heard}% heard` : active.read > 0 ? 'read yourself' : 'upcoming'}
          </text>
        </g>
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center text-xs text-stone-500">
        <span className="font-medium text-stone-800">Juz {active.juz}</span>
        <span>·</span>
        <span>{active.surahs}</span>
      </div>
    </div>
  )
}
