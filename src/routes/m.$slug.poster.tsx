import { createFileRoute } from '@tanstack/react-router'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { getMasjidView } from '../fns/masjid.functions'
import { time12 } from '../lib/format'
import { PrinterIcon } from '../components/icons'
import { LayalMark } from '../components/Brand'

export const Route = createFileRoute('/m/$slug/poster')({
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `QR poster · ${loaderData.masjid.name} · Layal` : 'QR poster · Layal' }] }),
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
    QRCode.toDataURL(u, { width: 720, margin: 1, color: { dark: '#180f2b', light: '#fbf7ee' } }).then(setQr).catch(() => setQr(null))
  }, [masjid.slug])
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 print:p-0">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Print on A4 and place at the entrance. Anyone can scan it; no app or account needed.</p>
        <button onClick={() => window.print()} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">
          <PrinterIcon size={18} /> Print poster
        </button>
      </div>
      <article className="hero-pattern relative mx-auto flex aspect-[1/1.414] max-w-[640px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-gold/30 bg-[#140d22] p-10 text-center text-[#fbf7ee] shadow-2xl print:rounded-none print:border-0 print:shadow-none">
        <div className="flex flex-col items-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-white/5 px-3.5 py-1 text-xs font-semibold tracking-[0.22em] text-[#e3c172] uppercase">
            <LayalMark size={16} /> Layal · ليالٍ · Ramadan {masjid.ramadanYear}
          </div>
          <h1 className="font-display mt-5 text-4xl leading-tight">{masjid.name}</h1>
          <p className="mt-3 max-w-md text-base leading-relaxed text-[#cabde2]">
            Follow tonight’s Taraweeh recitation, prepare with Arabic and translation, and track your Quran journey.
          </p>
        </div>
        <div className="rounded-3xl bg-[#fbf7ee] p-5 shadow-xl ring-4 ring-gold/25">
          {qr ? <img src={qr} alt={`QR code linking to ${url}`} className="h-64 w-64" /> : <div className="h-64 w-64" />}
        </div>
        <div>
          <p className="font-display text-2xl font-medium">Scan with your phone camera</p>
          <p className="mt-1 text-sm break-all text-[#cabde2]">{url.replace(/^https?:\/\//, '')}</p>
          <p className="mt-4 text-sm font-medium text-[#f5efe1]">
            Taraweeh {masjid.startTime ? `at ${time12(masjid.startTime)}` : masjid.taraweehTime || ''} · {masjid.rakaat} rakaat
          </p>
          <p className="mt-2 text-xs text-[#a299b1]">Every night, closer to the Quran.</p>
          {masjid.isDemo && <p className="mt-2 text-xs font-medium text-[#e3c172]">Sample schedule — not published by this masjid</p>}
        </div>
      </article>
    </div>
  )
}
