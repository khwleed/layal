import { Link, createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Reader } from '../components/quran/Reader'
import { ChevronRightIcon } from '../components/icons'
import { estimates, formatMinutes } from '../lib/durations'
import { TOTAL_AYAHS, formatRange, juzOf } from '../lib/quran'

export const Route = createFileRoute('/read')({
  validateSearch: z.object({ from: z.number().int().min(1).max(TOTAL_AYAHS), to: z.number().int().min(1).max(TOTAL_AYAHS) }),
  head: () => ({ meta: [{ title: 'Read · Taraweeh Tracker' }] }),
  component: ReadPage,
})

function ReadPage() {
  const { from, to } = Route.useSearch()
  const { viewer } = Route.useRouteContext()
  const end = Math.max(from, to)
  const e = estimates(from, end)
  return (
    <div className="mx-auto max-w-3xl px-4 py-5 md:px-8 md:py-8">
      <Link to="/me" className="inline-flex h-10 items-center gap-1 text-sm font-medium text-brand">
        <ChevronRightIcon size={18} className="rotate-180" /> My Quran
      </Link>
      <h1 className="font-display mt-2 text-3xl">{formatRange(from, end)}</h1>
      <p className="mt-1 text-sm text-stone-500">
        Juz {juzOf(from)}{juzOf(end) !== juzOf(from) ? `–${juzOf(end)}` : ''} · {e.pages.toFixed(1)} pages · about {formatMinutes(e.readMin)} to read, {formatMinutes(e.listenMin)} to listen
      </p>
      <div className="mt-5">
        <Reader start={from} end={end} signedIn={!!viewer} label={formatRange(from, end)} />
      </div>
    </div>
  )
}
