import { Link, createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { discover, getJourney } from '../fns/discover.functions'
import { addReading, deleteReading, deleteSaved, savePortion } from '../fns/me.functions'
import { fits, type Prefs } from '../lib/prefs'
import { AreaPrefs } from '../components/AreaPrefs'
import { RadialAtlas } from '../components/RadialAtlas'
import { TaraweehPlanner } from '../components/Planner'
import { formatRange, juzOf, surahs } from '../lib/quran'
import { buildCoverage, juzRange, recommend, runs, surahRange, surahsInJuz, tally, type Range, type Status } from '../lib/coverage'
import { BookIcon, BookmarkIcon, HeadphonesIcon, MapPinIcon, SparkIcon, XIcon } from '../components/icons'
import { Card, cx } from '../components/ui'
import { z } from 'zod'
import { getQuranIdStatus } from '../fns/quranid.functions'
import { QuranIdNotice } from '../components/QuranIdCard'
import { formatDistance } from '../lib/geo'
import type { DiscoverCard } from '../lib/types'

export const Route = createFileRoute('/me')({
  validateSearch: z.object({ quranid: z.string().optional() }),
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/login', search: { redirect: '/me' } })
  },
  loader: async () => {
    const journey = (await getJourney())!
    const { lat, lng } = journey.prefs
    // Nearby masajid only once the person has chosen an area; never a hard-coded location.
    const nearby = lat !== null && lng !== null ? (await discover({ data: { lat, lng } })).cards : []
    return { journey, nearby, quranId: await getQuranIdStatus() }
  },
  head: () => ({ meta: [{ title: 'My Quran · Layal' }] }),
  component: MyQuran,
})

export const STATUS_STYLE: Record<Status, { label: string; cls: string; swatch: string }> = {
  confirmed: { label: 'Heard · confirmed', cls: 'bg-emerald-600', swatch: 'bg-emerald-600' },
  estimated: { label: 'Heard · estimated', cls: 'bg-emerald-300 bg-stripes', swatch: 'bg-emerald-300' },
  read: { label: 'Read yourself', cls: 'bg-gold', swatch: 'bg-gold' },
  upcoming: { label: 'Coming up at your masajid', cls: 'bg-transparent outline outline-1 -outline-offset-1 outline-dashed outline-stone-400', swatch: 'border border-dashed border-stone-400' },
  missing: { label: 'Not yet', cls: 'bg-stone-200', swatch: 'bg-stone-200' },
}

function pickInitialJuz(cov: ReturnType<typeof buildCoverage>): number {
  for (let n = 1; n <= 30; n++) {
    const r = juzRange(n)
    const t = tally(cov, r.start, r.end)
    if (t.heard > 0 && t.missing > 0) return n
  }
  for (let n = 1; n <= 30; n++) {
    const r = juzRange(n)
    const t = tally(cov, r.start, r.end)
    if (t.missing > 0 || t.upcoming > 0) return n
  }
  return 1
}

function MyQuran() {
  const { journey: j, nearby, quranId } = Route.useLoaderData()
  const { quranid } = Route.useSearch()
  const cov = useMemo(() => buildCoverage({ heard: j.heard, read: j.read, upcoming: j.upcoming }), [j])
  const total = useMemo(() => tally(cov), [cov])
  const [juz, setJuz] = useState<number>(() => pickInitialJuz(cov))
  const [sel, setSel] = useState<(Range & { status: Status }) | null>(null)
  const masajid = new Set(j.heard.map((h) => h.masjid)).size
  const nights = j.heard.length

  const [editPrefs, setEditPrefs] = useState(false)
  const [atlasView, setAtlasView] = useState<'rosette' | 'grid'>('rosette')
  const suitable = useMemo(() => suitableTonight(nearby, j.prefs), [nearby, j.prefs])
  const recs = useMemo(
    () => recommend(cov, suitable.map((c) => ({ slug: c.slug, name: c.name, tonight: c.tonight, confirmed: c.tonight!.confirmed, distanceKm: c.distanceKm }))).slice(0, 3),
    [cov, suitable],
  )
  const tonightCount = nearby.filter((c) => c.tonight).length
  const pct = (x: number) => Math.round((x / total.total) * 100)

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 md:px-8 md:py-12">
      {/* Compact editorial heading + single primary statistic */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl tracking-tight text-stone-900 md:text-4xl">My Quran</h1>
          <p className="mt-1.5 text-sm text-stone-500">
            {pct(total.heard)}% heard in Taraweeh · {pct(total.read)}% read yourself · {nights}{' '}
            {nights === 1 ? 'night' : 'nights'}
            {masajid > 0 ? ` at ${masajid} ${masajid === 1 ? 'masjid' : 'masajid'}` : ''}
          </p>
        </div>
        <div className="text-right">
          <div className="font-display text-4xl tracking-tight text-stone-900 tabular-nums md:text-5xl">
            {pct(total.encountered)}%
          </div>
          <div className="text-xs text-stone-500">heard or read</div>
        </div>
      </header>

      <QuranIdNotice code={quranid} />
      {quranId.configured && !quranId.connected && (
        <p className="text-sm text-stone-500">
          Want your progress on Quran.com too?{' '}
          <Link to="/settings" className="text-brand underline underline-offset-2">
            Connect Quran ID in Settings
          </Link>
          .
        </p>
      )}

      {/* Integrated Atlas + Contextual Juz workspace */}
      <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="rounded-3xl bg-surface p-5 md:p-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-stone-500">30-juz Quran atlas</h2>
            <div role="radiogroup" aria-label="Atlas view" className="inline-flex rounded-lg bg-stone-100 p-0.5 text-xs">
              {(['rosette', 'grid'] as const).map((v) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={atlasView === v}
                  onClick={() => setAtlasView(v)}
                  className={cx(
                    'h-7 rounded-md px-2.5 font-medium transition',
                    atlasView === v ? 'bg-surface text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-900',
                  )}
                >
                  {v === 'rosette' ? 'Rosette' : 'Grid'}
                </button>
              ))}
            </div>
          </div>
          {atlasView === 'rosette' ? (
            <div className="mt-4">
              <RadialAtlas
                cov={cov}
                active={juz}
                onPick={(n) => (setJuz(n), setSel(null))}
                totals={{ heardPct: pct(total.heard), confirmedPct: pct(total.confirmed) }}
              />
            </div>
          ) : (
            <>
              <Legend />
              <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <JuzTile key={n} n={n} cov={cov} active={juz === n} onClick={() => (setJuz(n), setSel(null))} />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <JuzDetail juz={juz} cov={cov} sel={sel} onSelect={setSel} onClose={() => setSel(null)} />
          {sel && <PortionActions r={sel} nearby={nearby} cov={cov} />}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <SparkIcon size={18} className="text-gold" /> {j.prefs.lat !== null ? `Tonight near ${j.prefs.area}` : 'Tonight near you'}
          </h2>
          {j.prefs.lat !== null && (
            <button onClick={() => setEditPrefs(!editPrefs)} aria-expanded={editPrefs} className="text-sm font-semibold text-brand underline-offset-2 hover:underline">
              {editPrefs ? 'Close' : 'Area and preferences'}
            </button>
          )}
        </div>
        {j.prefs.lat === null || editPrefs ? (
          <div className="mt-3">
            {j.prefs.lat === null && (
              <p className="mb-3 text-sm text-stone-600">Set your area and what you need, and we’ll suggest masajid tonight whose recitation fills gaps in your journey.</p>
            )}
            <AreaPrefs prefs={j.prefs} onDone={() => setEditPrefs(false)} />
          </div>
        ) : recs.length > 0 ? (
          <>
            <p className="text-sm text-stone-500">
              Masajid that fit your preferences, ranked by how much of <strong>tonight’s</strong> planned recitation you haven’t heard yet.
              {tonightCount > suitable.length && ` ${tonightCount - suitable.length} more nearby ${tonightCount - suitable.length === 1 ? 'doesn’t' : 'don’t'} match your preferences.`}
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {recs.map((r) => {
                const c = nearby.find((x) => x.slug === r.slug)!
                return (
                  <Link key={r.slug} to="/m/$slug/night/$n" params={{ slug: r.slug, n: String(c.todayNight) }} className="rounded-2xl border border-stone-200 bg-surface p-4 transition hover:border-gold">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{r.name}</span>
                      <span className="shrink-0 text-xs text-stone-500" title="Straight-line distance">{formatDistance(r.distanceKm)}</span>
                    </div>
                    <div className="mt-1 text-sm text-stone-600">
                      {formatRange(r.tonight!.start, r.tonight!.end)} · {r.confirmed ? 'recited' : 'planned'}
                    </div>
                    <p className="mt-2 text-sm font-medium text-brand">{r.reason}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
                      <div className="h-full rounded-full bg-gold transition-all duration-700" style={{ width: `${Math.round(r.share * 100)}%` }} />
                    </div>
                  </Link>
                )
              })}
            </div>
          </>
        ) : (
          <p className="mt-2 rounded-2xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">
            {tonightCount === 0
              ? `No participating masajid near ${j.prefs.area} have a Taraweeh schedule here yet. `
              : suitable.length === 0
                ? 'None of the masajid near you tonight match your preferences. '
                : 'You’ve already heard everything recited tonight at the masajid that match your preferences. '}
            <Link to="/discover" className="font-semibold text-brand underline">
              Browse all masajid
            </Link>{' '}
            or{' '}
            <Link to="/admin/new" className="font-semibold text-brand underline">
              add your masjid
            </Link>
            .
          </p>
        )}
      </section>

      <section>
        <TaraweehPlanner cov={cov} />
      </section>


      <History j={j} />
    </div>
  )
}

function BigStat({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div>
      <div className="font-display text-3xl md:text-4xl">{value}</div>
      <div className="text-sm text-hero-soft">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-hero-soft/80">{sub}</div>}
    </div>
  )
}

/** The whole mushaf as one ribbon, 604 pages wide, coloured by status. */
function MushafRibbon({ cov, onPick }: { cov: Uint8Array; onPick: (r: Range & { status: Status }) => void }) {
  const segs = useMemo(() => runs(cov), [cov])
  const totalPages = tally(cov).total
  return (
    <div className="mt-6">
      <div className="flex h-7 w-full overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/10" role="img" aria-label="Your coverage of the whole Quran, from Al-Fatihah to An-Nas">
        {segs.map((s) => {
          const w = (tally(cov, s.start, s.end).total / totalPages) * 100
          return (
            <button
              key={s.start}
              title={`${formatRange(s.start, s.end)} · ${STATUS_STYLE[s.status].label}`}
              onClick={() => onPick(s)}
              className={cx('h-full transition-opacity hover:opacity-80', s.status === 'missing' ? 'bg-white/10' : s.status === 'upcoming' ? 'bg-white/20' : STATUS_STYLE[s.status].cls)}
              style={{ width: `${w}%` }}
              tabIndex={-1}
            />
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-hero-soft">
        <span>Al-Fatihah</span>
        <span>Juz 15</span>
        <span>An-Nas</span>
      </div>
    </div>
  )
}

function Legend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {(Object.keys(STATUS_STYLE) as Status[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className={cx('h-3 w-3 rounded-sm', STATUS_STYLE[k].swatch)} />
          {STATUS_STYLE[k].label}
        </span>
      ))}
    </div>
  )
}

function Bar({ cov, r, className, onPick }: { cov: Uint8Array; r: Range; className?: string; onPick?: (s: Range & { status: Status }) => void }) {
  const segs = runs(cov, r.start, r.end)
  const tot = tally(cov, r.start, r.end).total
  return (
    <div className={cx('flex overflow-hidden rounded', className)}>
      {segs.map((s) => {
        const w = (tally(cov, s.start, s.end).total / tot) * 100
        const cls = cx('h-full', STATUS_STYLE[s.status].cls)
        return onPick ? (
          <button key={s.start} className={cx(cls, 'hover:opacity-80')} style={{ width: `${w}%` }} title={`${formatRange(s.start, s.end)} · ${STATUS_STYLE[s.status].label}`} onClick={() => onPick(s)} />
        ) : (
          <span key={s.start} className={cls} style={{ width: `${w}%` }} />
        )
      })}
    </div>
  )
}

function JuzTile({ n, cov, active, onClick }: { n: number; cov: Uint8Array; active: boolean; onClick: () => void }) {
  const r = juzRange(n)
  const t = tally(cov, r.start, r.end)
  const heard = Math.round((t.heard / t.total) * 100)
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={`Juz ${n}: ${heard}% heard, ${Math.round((t.read / t.total) * 100)}% read`}
      className={cx('rounded-xl border p-2 text-left transition hover:-translate-y-0.5', active ? 'border-gold ring-2 ring-gold/40' : 'border-stone-200')}
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-bold">{n}</span>
        <span className="text-[10px] text-stone-500">{heard}%</span>
      </div>
      <Bar cov={cov} r={r} className="mt-2 h-2.5 rounded-full" />
    </button>
  )
}

function JuzDetail({ juz, cov, sel, onSelect, onClose }: { juz: number; cov: Uint8Array; sel: Range | null; onSelect: (r: Range & { status: Status }) => void; onClose: () => void }) {
  const r = juzRange(juz)
  const missingRun = runs(cov, r.start, r.end).find((x) => x.status === 'missing')
  const t = tally(cov, r.start, r.end)
  const heardPct = Math.round((t.heard / t.total) * 100)
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl">Juz {juz}</h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-brand-strong">{heardPct}% heard</span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">Tap any bar to read, listen, or find a masjid reciting it</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-stone-100">
          <XIcon size={18} />
        </button>
      </div>
      {missingRun && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-gold/40 bg-gold-soft/40 px-3 py-2 text-xs">
          <span className="text-gold-ink">
            Gap: <strong>{formatRange(missingRun.start, missingRun.end)}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelect(missingRun)}
            className="shrink-0 rounded-lg bg-gold px-2.5 py-1 font-bold text-on-gold hover:brightness-105"
          >
            Fill gap
          </button>
        </div>
      )}
      <ul className="mt-3 space-y-3">
        {surahsInJuz(juz).map((n) => {
          const sr = surahRange(n)
          const part = { start: Math.max(sr.start, r.start), end: Math.min(sr.end, r.end) }
          const s = surahs[n - 1]
          return (
            <li key={n}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">
                  {n}. {s.translit}
                  <span className="ml-1 text-xs text-stone-500">{part.start === sr.start && part.end === sr.end ? `${s.ayahs} ayat` : formatRange(part.start, part.end).replace(s.translit + ' ', 'ayat ')}</span>
                </span>
                <span className="arabic text-base leading-none text-stone-600">{s.name}</span>
              </div>
              <Bar cov={cov} r={part} className="mt-1 h-4" onPick={onSelect} />
            </li>
          )
        })}
      </ul>
      {sel && <p className="mt-3 text-xs text-stone-500">Selected: {formatRange(sel.start, sel.end)}</p>}
    </Card>
  )
}

const NEARBY_DEFAULT_KM = 25

/** Masajid with a recitation tonight that fit the person's circumstances. */
export function suitableTonight(cards: DiscoverCard[], prefs: Prefs): DiscoverCard[] {
  const p = { ...prefs, radiusKm: prefs.radiusKm ?? NEARBY_DEFAULT_KM }
  return cards.filter((c) => c.tonight && c.listing === 'participating' && fits(c, p).ok)
}

function PortionActions({ r, nearby, cov }: { r: Range & { status: Status }; nearby: DiscoverCard[]; cov: Uint8Array }) {
  const router = useRouter()
  const [done, setDone] = useState<string | null>(null)
  useEffect(() => setDone(null), [r.start, r.end])
  const { journey } = Route.useLoaderData()
  const matches = recommend(
    cov,
    suitableTonight(nearby, journey.prefs).map((c) => ({ slug: c.slug, name: c.name, tonight: c.tonight, confirmed: c.tonight!.confirmed, distanceKm: c.distanceKm })),
    r,
  ).slice(0, 3)
  return (
    <Card className="border-gold/50">
      <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">{STATUS_STYLE[r.status].label}</div>
      <h3 className="mt-1 text-lg font-semibold">{formatRange(r.start, r.end)}</h3>
      {matches.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {matches.map((m) => (
            <li key={m.slug} className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <Link to="/m/$slug" params={{ slug: m.slug }} className="font-semibold hover:text-brand">
                {m.name}
              </Link>{' '}
              <span className="text-stone-500">{formatDistance(m.distanceKm)}</span>
              <div className="text-xs text-stone-600">{m.reason}</div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-stone-500">No masjid that fits your preferences recites this tonight. Find masajid shows future nights too.</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link to="/discover" search={{ from: r.start, to: r.end }} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-semibold hover:bg-stone-50">
          <MapPinIcon size={16} /> Find masajid
        </Link>
        <Link to="/read" search={{ from: r.start, to: r.end }} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-semibold text-white hover:bg-emerald-800">
          <BookIcon size={16} /> Read
        </Link>
        <Link to="/read" search={{ from: r.start, to: r.end }} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-semibold hover:bg-stone-50">
          <HeadphonesIcon size={16} /> Listen
        </Link>
        <button
          onClick={async () => {
            await savePortion({ data: { start: r.start, end: r.end, label: formatRange(r.start, r.end) } })
            setDone('Saved for later')
            router.invalidate()
          }}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-semibold hover:bg-stone-50"
        >
          <BookmarkIcon size={16} /> Save
        </button>
      </div>
      {r.status !== 'read' && (
        <button
          onClick={async () => {
            await addReading({ data: { start: r.start, end: r.end } })
            setDone('Marked as read by you')
            router.invalidate()
          }}
          className="mt-2 h-10 w-full rounded-xl text-sm font-medium text-brand hover:bg-stone-50"
        >
          I’ve read this myself
        </button>
      )}
      {done && <p role="status" className="mt-2 text-sm font-medium text-brand">{done}</p>}
    </Card>
  )
}

function History({ j }: { j: NonNullable<Awaited<ReturnType<typeof getJourney>>> }) {
  const router = useRouter()
  return (
    <section className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <h2 className="text-lg font-semibold">Nights you prayed</h2>
        <p className="text-xs text-stone-500">Private to you. Masajid never see who attended.</p>
        {j.heard.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">Nothing yet. Open a night at your masjid and tap “I prayed here”.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {[...j.heard].reverse().map((h) => (
              <li key={`${h.masjid}-${h.n}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <Link to="/m/$slug/night/$n" params={{ slug: h.masjid, n: String(h.n) }} className="font-medium hover:text-brand">
                    Night {h.n} · {j.masjidNames[h.masjid] ?? h.masjid}
                  </Link>
                  <span className="block text-xs text-stone-500">{formatRange(h.start, h.end)}</span>
                </span>
                <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium', h.confirmed ? 'bg-emerald-100 text-brand-strong' : 'border border-dashed border-stone-400 text-stone-600')}>
                  {h.partial ? 'Part of the night · estimated' : h.confirmed ? 'Confirmed' : 'Estimated'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="space-y-5">
        <Card>
          <h2 className="text-lg font-semibold">Read yourself</h2>
          {j.read.length === 0 ? (
            <p className="mt-2 text-sm text-stone-600">Mark portions you read at home from the atlas.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {j.read.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>{formatRange(r.start, r.end)}</span>
                  <button aria-label="Remove" className="text-stone-400 hover:text-red-700" onClick={async () => (await deleteReading({ data: { id: r.id } }), router.invalidate())}>
                    <XIcon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Saved for later</h2>
          {j.saved.length === 0 ? (
            <p className="mt-2 text-sm text-stone-600">Bookmark verses or whole nights to come back to. Bookmarks are kept in your Layal account, not synced to Quran.com.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {j.saved.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <Link to="/read" search={{ from: r.start, to: r.end }} className="hover:text-brand">
                    {r.label || formatRange(r.start, r.end)}
                  </Link>
                  <button aria-label="Remove" className="text-stone-400 hover:text-red-700" onClick={async () => (await deleteSaved({ data: { id: r.id } }), router.invalidate())}>
                    <XIcon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </section>
  )
}
