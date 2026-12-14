import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { getAdminData, getMasjidView } from '../fns/masjid.functions'
import { RecordNight } from '../components/admin/RecordNight'
import { ScheduleEditor } from '../components/admin/ScheduleEditor'
import { AnnouncementsPanel, HistoryPanel, NotesPanel, TeamPanel } from '../components/admin/Panels'
import { EyeIcon, ScreenIcon } from '../components/icons'
import { SettingsPanel } from '../components/admin/SettingsPanel'
import { Badge, cx } from '../components/ui'

const TABS = [
  ['record', 'Tonight'],
  ['schedule', 'Schedule'],
  ['notes', 'Imam notes'],
  ['announcements', 'Announcements'],
  ['team', 'Team'],
  ['settings', 'Settings & sharing'],
  ['history', 'History'],
] as const
type Tab = (typeof TABS)[number][0]

export const Route = createFileRoute('/admin/$slug')({
  // "info" was the old Practical info tab, now part of Settings & sharing. Old links still land there.
  validateSearch: z.object({
    tab: z
      .string()
      .transform((t) => (t === 'info' ? 'settings' : t))
      .pipe(z.enum(TABS.map((t) => t[0]) as [Tab, ...Tab[]]))
      .optional(),
  }),
  beforeLoad: ({ context, params }) => {
    if (!context.viewer) throw redirect({ to: '/login', search: { redirect: `/admin/${params.slug}` } })
  },
  loader: async ({ params }) => {
    const [view, admin] = await Promise.all([getMasjidView({ data: { slug: params.slug } }), getAdminData({ data: { slug: params.slug } })])
    return { view, admin }
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `Manage ${loaderData.view.masjid.name} · Layal` : 'Manage masjid · Layal' }] }),
  component: AdminMasjid,
})

function AdminMasjid() {
  const { view, admin } = Route.useLoaderData()
  const { tab = 'record' } = Route.useSearch()
  const isAdmin = admin.role === 'admin'
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold tracking-widest text-gold-ink uppercase dark:text-gold">Imam &amp; Committee Dashboard</div>
          <h1 className="font-display mt-0.5 text-2xl md:text-3xl">{view.masjid.name}</h1>
          <p className="mt-0.5 text-sm text-stone-500">
            Ramadan {view.masjid.ramadanYear} · {view.masjid.rakaat} rakaat · <Badge tone={isAdmin ? 'emerald' : 'sky'}>{admin.role}</Badge>
            {view.masjid.sandbox && <span className="ml-2 text-xs text-gold-ink">· Private preview sandbox</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/m/$slug"
            params={{ slug: view.masjid.slug }}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-200 bg-surface px-4 text-sm font-semibold text-stone-800 hover:border-emerald-500"
          >
            <EyeIcon size={18} /> Public page
          </Link>
          {/* Opens in a new tab, for the screen in the prayer hall. */}
          <Link
            to="/m/$slug/screen"
            params={{ slug: view.masjid.slug }}
            target="_blank"
            title="Show tonight’s ayat, two rakaat at a time, on a screen in the masjid"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <ScreenIcon size={18} /> Present
          </Link>
        </div>
      </div>

      <nav className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Admin sections">
        {TABS.map(([id, label]) => (
          <Link
            key={id}
            to="/admin/$slug"
            params={{ slug: view.masjid.slug }}
            search={{ tab: id }}
            className={cx(
              'flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition',
              tab === id ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-600 hover:text-stone-900',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === 'record' && <RecordNight key={view.masjid.slug} view={view} />}
        {tab === 'schedule' && <ScheduleEditor view={view} />}
        {tab === 'notes' && <NotesPanel view={view} />}
        {tab === 'announcements' && <AnnouncementsPanel view={view} />}
        {tab === 'team' && <TeamPanel slug={view.masjid.slug} members={admin.members} canManage={isAdmin} />}
        {tab === 'settings' && <SettingsPanel view={view} canManage={isAdmin} />}
        {tab === 'history' && <HistoryPanel history={admin.history} />}
      </div>
    </div>
  )
}
