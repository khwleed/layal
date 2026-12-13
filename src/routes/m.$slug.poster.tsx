import { createFileRoute } from '@tanstack/react-router'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { getMasjidView } from '../fns/masjid.functions'
import { time12 } from '../lib/format'
import { PrinterIcon } from '../components/icons'

export const Route = createFileRoute('/m/$slug/poster')({
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `QR poster · ${loaderData.masjid.name}` : 'QR poster' }] }),
  component: Poster,
})

/** An A4 entrance poster: scan to follow tonight's recitation. No app install needed. */
function Poster() {
  const { masjid } = Route.useLoaderData()
  const [qr, setQr] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = `${window.location.origin}/m/${masjid.slug}`
    setUrl(u)
    QRCode.toDataURL(u, { width: 720, margin: 1, color: { dark: '#1c1130', light: '#fbf7ee' } }).then(setQr).catch(() => setQr(null))
  }, [masjid.slug])
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 print:p-0">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Print on A4 and place at the entrance. Anyone can scan it; no app or account needed.</p>
        <button onClick={() => window.print()} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
          <PrinterIcon size={18} /> Print
        </button>
      </div>
      <article className="hero-pattern relative mx-auto flex aspect-[1/1.414] max-w-[640px] flex-col items-center justify-between overflow-hidden rounded-3xl bg-[#1c1130] p-10 text-center text-[#fbf7ee] print:rounded-none">
        <div>
          <div className="text-sm font-semibold tracking-[0.3em] text-[#d8b25e] uppercase">Ramadan {masjid.ramadanYear}</div>
          <h1 className="font-display mt-3 text-4xl leading-tight">{masjid.name}</h1>
          <p className="mt-3 text-lg text-[#c8bbe0]">Follow tonight’s Taraweeh recitation, read along in Arabic with translation, and keep track of your khatm.</p>
        </div>
        <div className="rounded-3xl bg-[#fbf7ee] p-5">
          {qr ? <img src={qr} alt={`QR code linking to ${url}`} className="h-64 w-64" /> : <div className="h-64 w-64" />}
        </div>
        <div>
          <p className="text-2xl font-semibold">Scan with your phone camera</p>
          <p className="mt-1 text-sm break-all text-[#c8bbe0]">{url.replace(/^https?:\/\//, '')}</p>
          <p className="mt-4 text-sm text-[#c8bbe0]">
            Taraweeh {masjid.startTime ? `at ${time12(masjid.startTime)}` : masjid.taraweehTime || ''} · {masjid.rakaat} rakaat
          </p>
          {masjid.isDemo && <p className="mt-2 text-xs text-[#d8b25e]">Demo: simulated schedule, not published by this masjid</p>}
        </div>
      </article>
    </div>
  )
}
