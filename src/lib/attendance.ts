import { partialEndByRakaat } from './coverage'

type ResolvedNight = { n: number; start: number; end: number | null; actualEnd: number | null; cancelled: boolean }

export type AttendanceRecord = { heardEnd: number | null; heardRakaat: number | null; exact: boolean; snapshot: { start: number; end: number } | null }

/**
 * Validate and describe one "I prayed here" record. Throws a user-facing message when the night cannot be recorded.
 * An exact last verse takes precedence over rakaat (which only gives an estimate).
 */
export function attendanceRecord(
  r: ResolvedNight,
  todayNight: number,
  totalRakaat: number,
  opts: { heardRakaat?: number | null; heardEndAyah?: number | null },
): AttendanceRecord {
  if (todayNight < 1) throw new Error('Ramadan hasn’t started at this masjid yet.')
  if (r.n > todayNight) throw new Error('You can only record nights that have started.')
  if (r.cancelled) throw new Error('The masjid cancelled Taraweeh that night, so there is nothing to record.')
  if (r.end === null) throw new Error('No recitation was planned or recorded for that night.')
  let heardEnd: number | null = null
  let heardRakaat: number | null = null
  let exact = false
  if (opts.heardEndAyah != null) {
    if (opts.heardEndAyah < r.start || opts.heardEndAyah > r.end) throw new Error('That verse is not part of this night’s recitation.')
    if (opts.heardEndAyah < r.end) {
      heardEnd = opts.heardEndAyah
      exact = true
    }
  } else if (opts.heardRakaat && opts.heardRakaat < totalRakaat) {
    heardEnd = partialEndByRakaat(r.start, r.end, opts.heardRakaat, totalRakaat)
    heardRakaat = opts.heardRakaat
  }
  return { heardEnd, heardRakaat, exact, snapshot: r.actualEnd === null ? { start: r.start, end: r.end } : null }
}
