import { createFileRoute } from '@tanstack/react-router'
import { getMasjidView } from '../fns/masjid.functions'
import { formatDate } from '../lib/dates'
import { formatRange } from '../lib/quran'
import { buildNights, khatmNight } from '../lib/view'
import { juzLabel } from '../components/NightBits'
import { PrinterIcon } from '../components/icons'
import { RECITATION_STATUS } from '../components/RecitationStatus'

export const Route = createFileRoute('/m/$slug/print')({
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `Ramadan schedule · ${loaderData.masjid.name}` : 'Schedule' }] }),
  component: PrintSchedule,
})

function PrintSchedule() {
  const view = Route.useLoaderData()
  const { masjid } = view
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const khatm = khatmNight(nights)
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 print:max-w-none print:p-0 print:text-black">
      <div className="no-print mb-4 flex justify-end">
        <button onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
          <PrinterIcon size={18} /> Print
        </button>
      </div>
      <h1 className="font-display text-3xl">{masjid.name}</h1>
      <p className="text-sm text-stone-600">
        Taraweeh schedule, Ramadan {masjid.ramadanYear} · {masjid.rakaat} rakaat · {khatm ? `khatm planned for night ${khatm}` : 'no khatm planned'}
        {masjid.isDemo && ' · demo: simulated schedule, not published by this masjid'}
      </p>
      <p className="mt-1 text-xs text-stone-500">Printed {new Date().toLocaleDateString('en-GB')}. Later nights may change; the live schedule is always on the masjid’s page.</p>
      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="border-b-2 border-stone-300 text-left text-xs uppercase">
            <th className="py-1.5 pr-2">Night</th>
            <th className="py-1.5 pr-2">Date</th>
            <th className="py-1.5 pr-2">Recitation</th>
            <th className="py-1.5 pr-2">Juz</th>
            <th className="py-1.5">Status</th>
          </tr>
        </thead>
        <tbody>
          {nights.map((x) => (
            <tr key={x.n} className="border-b border-stone-200">
              <td className="py-1 pr-2 font-semibold">{x.n}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{formatDate(x.date)}</td>
              <td className="py-1 pr-2">{x.cancelled ? 'No recitation' : x.end === null ? '—' : formatRange(x.start, x.end)}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{x.end !== null && !x.cancelled ? juzLabel(x.start, x.end) : ''}</td>
              <td className="py-1 text-xs">{RECITATION_STATUS[x.state].label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
