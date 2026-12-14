import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { startDemo } from '../fns/auth.functions'
import { BrandMark } from '../components/Onboarding'
import { ArrowRightIcon, SettingsIcon, BookIcon, CalendarIcon, CheckCircleIcon, FlameIcon, MasjidIcon, SearchIcon } from '../components/icons'

export const Route = createFileRoute('/')({
  component: Landing,
})

/** Public landing page: no app chrome, just what the app is and the two ways in. */
function Landing() {
  const { viewer, follows } = Route.useRouteContext()
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-8">
        <BrandMark />
        <div className="flex items-center gap-1">
          <Link to="/settings" aria-label="Settings" title="Settings" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
            <SettingsIcon size={20} />
          </Link>
          {viewer || follows.length ? (
            <Link to="/my-masjid" className="ml-1 inline-flex h-10 items-center rounded-xl bg-stone-100 px-4 text-sm font-semibold text-stone-800 hover:bg-stone-200">
              Open app
            </Link>
          ) : (
            <Link to="/login" className="ml-1 inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold text-stone-700 hover:bg-stone-100">
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pb-24 md:pt-16">
          <div>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl">
              Know what your imam will recite tonight.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-stone-600">
              Your masjid shares its Taraweeh plan night by night. You see tonight’s surahs and ayat, read along with a
              translation, and follow the khatm through the month.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <CtaLink to="/join" tone="gold">
                Follow your masjid <ArrowRightIcon size={18} />
              </CtaLink>
              <CtaLink to="/setup" tone="outline">
                Register your masjid
              </CtaLink>
            </div>
            {!viewer && <DemoLink />}
          </div>
          <TonightPreview />
        </section>

        <section className="border-t border-stone-200 bg-surface/60">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 md:grid-cols-2 md:px-8">
            <Audience
              eyebrow="If you pray Taraweeh"
              title="Follow along, night by night"
              steps={[
                { icon: <SearchIcon size={20} />, text: 'Find your masjid and follow it.' },
                { icon: <BookIcon size={20} />, text: 'See tonight’s portion and read it in Arabic with English or Urdu.' },
                { icon: <FlameIcon size={20} />, text: 'Tick off the nights you attend, keep a streak and catch up on what you missed.' },
              ]}
              cta={<Link to="/join" className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">Find your masjid <ArrowRightIcon size={16} /></Link>}
            />
            <Audience
              eyebrow="If you run a masjid"
              title="Publish your plan in minutes"
              steps={[
                { icon: <MasjidIcon size={20} />, text: 'Add your masjid, rakaat and the date of the first Taraweeh.' },
                { icon: <CalendarIcon size={20} />, text: 'Pick a pace, such as a juz a night or finishing on the 27th, and preview every night.' },
                { icon: <CheckCircleIcon size={20} />, text: 'After each night, record where the imam stopped. The rest of the schedule adjusts.' },
              ]}
              cta={<Link to="/setup" className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">Register your masjid <ArrowRightIcon size={16} /></Link>}
            />
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-xs text-stone-500 md:px-8">
        Quran text and translations from the{' '}
        <a className="underline" href="https://quranenc.com" target="_blank" rel="noreferrer">Noble Qur’an Encyclopedia</a> via{' '}
        <a className="underline" href="https://github.com/risan/quran-json" target="_blank" rel="noreferrer">quran-json</a> (CC BY-SA 4.0).
      </footer>
    </div>
  )
}

/** A throwaway demo account with a private copy of a simulated masjid, so visitors can try everything first. */
function DemoLink() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <div className="mt-4 text-sm text-stone-500">
      Just looking?{' '}
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setErr(null)
          try {
            await startDemo()
            await router.invalidate()
            await router.navigate({ to: '/me' })
          } catch (e) {
            setErr((e as Error).message)
            setBusy(false)
          }
        }}
        className="font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-60"
      >
        {busy ? 'Setting up your demo…' : 'Explore the demo'}
      </button>
      {err && <p className="mt-1 text-amber-700">{err}</p>}
    </div>
  )
}

function CtaLink({ to, tone, children }: { to: '/join' | '/setup'; tone: 'gold' | 'outline'; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={
        'inline-flex h-13 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-6 text-base font-bold transition ' +
        (tone === 'gold' ? 'bg-gold text-on-gold hover:brightness-105' : 'border border-stone-300 text-stone-900 hover:bg-stone-100')
      }
    >
      {children}
    </Link>
  )
}

function Audience({ eyebrow, title, steps, cta }: { eyebrow: string; title: string; steps: { icon: ReactNode; text: string }[]; cta: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">{eyebrow}</div>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">{title}</h2>
      <ol className="mt-6 space-y-4">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-brand-strong">{s.icon}</span>
            <span className="pt-2 text-stone-700">{s.text}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6">{cta}</div>
    </div>
  )
}

/** A static picture of the follower view, so visitors see what they get. */
function TonightPreview() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-6 rounded-[2.5rem] bg-emerald-600/20 blur-3xl" />
      <div className="relative rounded-[2rem] border border-stone-200 bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold tracking-widest text-amber-700 uppercase">Tonight · 9:15pm</div>
            <div className="text-3xl font-extrabold tracking-tight">
              Night 15 <span className="text-base font-semibold text-stone-500">/ 30</span>
            </div>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-[6px] border-emerald-600 border-l-stone-200 text-xs font-bold">47%</div>
        </div>
        <div className="mt-4 rounded-2xl bg-hero p-4 text-hero-ink">
          <div className="text-[11px] font-semibold tracking-widest text-hero-soft uppercase">Tonight</div>
          <div className="mt-1 text-lg font-bold">Al-Isra 1 → Al-Kahf 74</div>
          <div className="mt-3 flex gap-1.5 text-xs">
            {['Juz 15', '20 pages', '8 rakaat'].map((c) => (
              <span key={c} className="whitespace-nowrap rounded-full bg-white/15 px-2.5 py-1">{c}</span>
            ))}
          </div>
        </div>
        <div className="arabic mt-4 text-center text-xl text-stone-800">سُبْحَٰنَ ٱلَّذِىٓ أَسْرَىٰ بِعَبْدِهِۦ لَيْلًا</div>
        <div className="mt-4 grid grid-cols-10 gap-1">
          {Array.from({ length: 30 }, (_, i) => (
            <span key={i} className={'h-3 rounded ' + (i < 14 ? 'bg-emerald-600' : i === 14 ? 'bg-gold' : 'bg-stone-200')} />
          ))}
        </div>
      </div>
    </div>
  )
}
