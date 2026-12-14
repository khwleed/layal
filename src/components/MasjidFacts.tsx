import { lastYearRakaat } from '../lib/lastyear'
import { Link } from '@tanstack/react-router'
import type { MasjidInfo } from '../lib/types'
import { ATTENDANCE_BASIS_LABEL } from '../lib/types'
import { formatMinutes } from '../lib/durations'
import { freshness, time12 } from '../lib/format'
import { PrinterIcon, QrIcon, ShieldIcon } from './icons'
import { Card } from './ui'
import { nowFor } from './discover/MasjidCard'

const tri = (v: string, yes = 'Yes', no = 'No') => (v === 'yes' ? yes : v === 'no' ? no : 'Unknown')

/** Practical details, each shown as known or plainly "Unknown". Nothing is inferred. */
export function MasjidFacts({ masjid }: { masjid: MasjidInfo }) {
  const now = nowFor(masjid)
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Practical information</h2>
        {masjid.isDemo ? (
          <span className="rounded-full border border-dashed border-gold/60 bg-gold-soft/50 px-2.5 py-0.5 text-[11px] font-medium text-gold-ink" title="Simulated Ramadan 2027 schedule, not published by this masjid">
            Sample schedule
          </span>
        ) : masjid.verification === 'verified' ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand" title="Reviewed with the masjid by the Layal team">
            <ShieldIcon size={14} /> Verified profile
          </span>
        ) : (
          <span className="text-xs text-stone-500">{masjid.verification === 'pending' ? 'Verification pending' : 'Not yet verified'}</span>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
        <Row label="Taraweeh" value={masjid.startTime ? `${time12(masjid.startTime)}${masjid.durationMin ? `, about ${formatMinutes(masjid.durationMin)}` : ''}` : masjid.taraweehTime || 'Unknown'} />
        <Row
          label="Rakaat"
          value={masjid.listing !== 'directory' ? `${masjid.rakaat} + ${masjid.witr} witr` : lastYearRakaat(masjid.lastYear) ? `${lastYearRakaat(masjid.lastYear)} last Ramadan` : masjid.rakaatEstimate ? `About ${masjid.rakaatEstimate} (estimate)` : 'Unknown'}
          note={masjid.listing === 'directory' && lastYearRakaat(masjid.lastYear) ? 'Not yet confirmed for 2027' : masjid.listing === 'directory' && masjid.rakaatEstimate ? 'Estimated, not confirmed by the masjid. Know the real number? Suggest a correction.' : undefined}
        />
        <Row
          label="Typical jamaah"
          value={masjid.typicalAttendance ? `~${masjid.typicalAttendance}` : 'Unknown'}
          note={masjid.typicalAttendance ? `${ATTENDANCE_BASIS_LABEL[masjid.attendanceBasis]}${masjid.attendanceNote ? `. ${masjid.attendanceNote}` : ''}` : undefined}
        />
        <Row label="Capacity" value={masjid.capacity ? String(masjid.capacity) : 'Unknown'} />
        <Row label="Sisters’ facilities" value={tri(masjid.sisters, 'Yes', 'No space')} note={masjid.sistersNote || undefined} />
        <Row label="Step-free access" value={tri(masjid.wheelchair)} />
        <Row label="Parking" value={tri(masjid.parking)} />
        {masjid.affiliation && <Row label="Affiliation" value={masjid.affiliation} note="As described by the masjid" />}
      </dl>
      {!!masjid.lastYear?.length && (
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm">
          <div className="text-xs font-semibold tracking-wider text-stone-500 uppercase">Last Ramadan (2026)</div>
          <ul className="mt-1.5 space-y-1.5">
            {masjid.lastYear.map((f) => (
              <li key={f.text}>
                {f.text}{' '}{!f.source && <span className="text-xs text-stone-500">(not published by the masjid) </span>}
                {f.source && <a href={f.source} target="_blank" rel="noopener noreferrer" className="text-xs font-medium break-all text-brand underline">
                  Source
                </a>}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11px] text-stone-500">Last year’s information, not a confirmed 2027 timetable.</p>
        </div>
      )}
      <p className="mt-3 text-xs text-stone-500">
        {freshness(masjid.infoUpdatedAt, now)}. Congregation figures come from the masjid; they are not live counts.
      </p>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-200 pt-4 text-sm">
 {masjid.listing !== 'directory' && <><Link to="/m/$slug/poster" params={{ slug: masjid.slug }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 font-semibold hover:bg-stone-50">
          <QrIcon size={16} /> QR poster
        </Link>
        <Link to="/m/$slug/print" params={{ slug: masjid.slug }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 font-semibold hover:bg-stone-50">
          <PrinterIcon size={16} /> Printable schedule
        </Link></>}
        <Link to="/m/$slug/correct" params={{ slug: masjid.slug }} className="inline-flex h-10 items-center px-2 font-medium text-brand">
          {masjid.listing === 'directory' ? 'Claim this masjid' : 'Suggest a correction'}
        </Link>
      </div>
    </Card>
  )
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={value === 'Unknown' ? 'text-stone-400' : 'font-medium'}>{value}</dd>
      {note && <dd className="text-[11px] leading-snug text-stone-500">{note}</dd>}
    </div>
  )
}
