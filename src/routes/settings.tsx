import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { getQuranIdStatus } from '../fns/quranid.functions'
import { QuranIdCard, QuranIdNotice } from '../components/QuranIdCard'
import { ThemePicker } from '../components/ThemeToggle'
import { Card } from '../components/ui'

/** Settings: appearance and Quran ID. Open to everyone; guests can choose a theme and sign in with Quran ID from here. */
export const Route = createFileRoute('/settings')({
  validateSearch: z.object({ quranid: z.string().optional() }),
  loader: () => getQuranIdStatus(),
  head: () => ({ meta: [{ title: 'Settings · Taraweeh Tracker' }] }),
  component: Settings,
})

function Settings() {
  const quranId = Route.useLoaderData()
  const { quranid } = Route.useSearch()
  const { viewer } = Route.useRouteContext()
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 md:px-8 md:py-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Settings</h1>
        {viewer && (
          <p className="mt-1 text-sm text-stone-500">
            Signed in as {viewer.name}
            {viewer.isDemo ? ' · demo' : ''}
          </p>
        )}
      </header>

      <Card>
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="mt-1 mb-4 text-sm text-stone-600">Saved on this device.</p>
        <ThemePicker />
      </Card>

      <section className="space-y-3" aria-label="Quran ID">
        <QuranIdNotice code={quranid} />
        <QuranIdCard status={quranId} returnTo="/settings" />
      </section>
    </div>
  )
}
