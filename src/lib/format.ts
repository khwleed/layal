import { formatDate } from './dates'

export function time12(hhmm: string | null | undefined): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`
}

/** "Updated 3 days ago" style freshness from an ISO date or SQLite datetime, relative to `now`. */
export function freshness(iso: string | null | undefined, now: Date): string {
  if (!iso) return 'Not yet updated'
  const t = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z').getTime()
  const days = Math.floor((now.getTime() - t) / 86400_000)
  if (Number.isNaN(days)) return ''
  if (days <= 0) return 'Updated today'
  if (days === 1) return 'Updated yesterday'
  if (days < 30) return `Updated ${days} days ago`
  return `Updated ${formatDate(iso.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export const TRI_LABEL = { yes: 'Yes', no: 'No', unknown: 'Unknown' } as const
