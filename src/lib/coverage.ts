// Personal Quran coverage across every masjid a person attends.
//
// Coverage is kept per ayah (6,236 global ids) as a small bitmask, so ranges from different masajid can overlap
// without ever being counted twice. Heard (in Taraweeh), read (personally) and upcoming (scheduled) are separate
// flags: attending a night never marks anything as personally read, and reading never marks anything as heard.
import { TOTAL_AYAHS, juzEnds, pagesIn, pagesThrough, surahs } from './quran'
import { MAX_NIGHTS, resolve, type Night } from './schedule'

export const HEARD_CONFIRMED = 1 // the masjid recorded what it actually recited that night
export const HEARD_ESTIMATED = 2 // from the plan, or partial attendance estimated by the person
export const READ = 4 // the person read it themselves
export const UPCOMING = 8 // scheduled at a masjid the person follows, on a night still to come

export type Range = { start: number; end: number }
export type Status = 'confirmed' | 'estimated' | 'read' | 'upcoming' | 'missing'

/** Merge overlapping or touching ranges into a sorted, disjoint list. */
export function unionRanges(list: Range[]): Range[] {
  const sorted = list
    .filter((r) => r.end >= r.start)
    .map((r) => ({ start: Math.max(1, r.start), end: Math.min(TOTAL_AYAHS, r.end) }))
    .sort((a, b) => a.start - b.start)
  const out: Range[] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && r.start <= last.end + 1) last.end = Math.max(last.end, r.end)
    else out.push({ ...r })
  }
  return out
}

export const ayahCount = (ranges: Range[]) => unionRanges(ranges).reduce((t, r) => t + r.end - r.start + 1, 0)

export type Coverage = Uint8Array // index = ayah id (0 unused)

export function emptyCoverage(): Coverage {
  return new Uint8Array(TOTAL_AYAHS + 1)
}

export function mark(cov: Coverage, ranges: Range[], flag: number) {
  for (const r of ranges) for (let id = Math.max(1, r.start); id <= Math.min(TOTAL_AYAHS, r.end); id++) cov[id] |= flag
}

/** The single status shown for an ayah. Hearing confirmed beats estimated; hearing beats reading. */
export function statusOf(bits: number): Status {
  if (bits & HEARD_CONFIRMED) return 'confirmed'
  if (bits & HEARD_ESTIMATED) return 'estimated'
  if (bits & READ) return 'read'
  if (bits & UPCOMING) return 'upcoming'
  return 'missing'
}

export type Tally = Record<Status, number> & { heard: number; encountered: number; total: number }

/** Count ayat by status within [from, to], weighted by mushaf pages (default) or by ayah count. */
export function tally(cov: Coverage, from = 1, to = TOTAL_AYAHS, by: 'pages' | 'ayahs' = 'pages'): Tally {
  const t: Tally = { confirmed: 0, estimated: 0, read: 0, upcoming: 0, missing: 0, heard: 0, encountered: 0, total: 0 }
  for (let id = from; id <= to; id++) {
    const w = by === 'pages' ? pagesThrough(id) - pagesThrough(id - 1) : 1
    const s = statusOf(cov[id])
    t[s] += w
    t.total += w
    if (cov[id] & (HEARD_CONFIRMED | HEARD_ESTIMATED)) t.heard += w
    if (cov[id] & (HEARD_CONFIRMED | HEARD_ESTIMATED | READ)) t.encountered += w
  }
  return t
}

/** Consecutive runs of the same status in [from, to], for drawing coverage bars and finding gaps. */
export function runs(cov: Coverage, from = 1, to = TOTAL_AYAHS): (Range & { status: Status })[] {
  const out: (Range & { status: Status })[] = []
  for (let id = from; id <= to; id++) {
    const s = statusOf(cov[id])
    const last = out[out.length - 1]
    if (last && last.status === s) last.end = id
    else out.push({ start: id, end: id, status: s })
  }
  return out
}

/** Ayat in a range that the person has not heard (confirmed or estimated). */
export function unheardIn(cov: Coverage, r: Range): number {
  let n = 0
  for (let id = r.start; id <= r.end; id++) if (!(cov[id] & (HEARD_CONFIRMED | HEARD_ESTIMATED))) n++
  return n
}

/** Ayat in a range that the person has neither heard nor read. */
export function unencounteredIn(cov: Coverage, r: Range): number {
  let n = 0
  for (let id = r.start; id <= r.end; id++) if (!(cov[id] & (HEARD_CONFIRMED | HEARD_ESTIMATED | READ))) n++
  return n
}

// ---------------------------------------------------------------------------------------------
// From attendance to heard ranges
// ---------------------------------------------------------------------------------------------

export type AttendedNight = {
  masjid: string
  n: number
  /** Partial attendance: last ayah heard, if the person left early. */
  heardEnd?: number | null
  /** True when the person chose their exact last verse (rather than an estimate from rakaat). */
  heardExact?: boolean
  /** What the night was expected to cover when attendance was recorded, before the masjid confirmed it. */
  snapshot?: Range | null
}

export type MasjidSchedule = { slug: string; nights: Night[]; startAyah: number; todayNight: number }

export type HeardRange = Range & { masjid: string; n: number; confirmed: boolean; partial: boolean }

/** What each attended night contributed. Cancelled nights and nights with nothing recited contribute nothing. */
export function heardRanges(attended: AttendedNight[], schedules: MasjidSchedule[]): HeardRange[] {
  const bySlug = new Map(schedules.map((s) => [s.slug, s]))
  const resolved = new Map(schedules.map((s) => [s.slug, resolve(s.nights, s.startAyah)]))
  const out: HeardRange[] = []
  for (const a of attended) {
    const sched = bySlug.get(a.masjid)
    const night = resolved.get(a.masjid)?.[a.n - 1]
    if (!sched || !night || night.cancelled) continue
    // The masjid's own record is authoritative. Until it exists, keep what the night was expected to cover when the
    // person recorded it, so later re-plans of other nights cannot quietly rewrite their history.
    const confirmedNight = night.actualEnd !== null
    const base = !confirmedNight && a.snapshot ? a.snapshot : night.end === null ? null : { start: night.start, end: night.end }
    if (!base) continue
    let end = base.end
    const partial = a.heardEnd != null && a.heardEnd < end
    if (partial) end = Math.max(base.start - 1, a.heardEnd!)
    if (end < base.start) continue
    out.push({ start: base.start, end, masjid: a.masjid, n: a.n, confirmed: confirmedNight && (!partial || !!a.heardExact), partial })
  }
  return out
}

/** Ranges still to come at the given masajid (tonight onwards, as planned). */
export function upcomingRanges(schedules: MasjidSchedule[]): Range[] {
  const out: Range[] = []
  for (const s of schedules)
    for (const x of resolve(s.nights, s.startAyah)) if (x.n >= s.todayNight && x.n <= MAX_NIGHTS && x.end !== null && x.actualEnd === null && !x.cancelled) out.push({ start: x.start, end: x.end })
  return out
}

export function buildCoverage(input: { heard: HeardRange[]; read: Range[]; upcoming: Range[] }): Coverage {
  const cov = emptyCoverage()
  mark(cov, input.heard.filter((h) => h.confirmed), HEARD_CONFIRMED)
  mark(cov, input.heard.filter((h) => !h.confirmed), HEARD_ESTIMATED)
  mark(cov, input.read, READ)
  mark(cov, input.upcoming, UPCOMING)
  return cov
}

/**
 * Partial attendance by rakaat: if someone prayed `prayed` of `total` rakaat, estimate the last ayah they heard by
 * splitting the night's pages evenly across rakaat. This is an estimate and is always shown as one.
 */
export function partialEndByRakaat(start: number, end: number, prayed: number, total: number): number {
  if (prayed >= total) return end
  if (prayed <= 0) return start - 1
  const target = pagesThrough(start - 1) + (pagesIn(start, end) * prayed) / total
  let lo = start
  let hi = end
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (pagesThrough(mid) >= target) hi = mid
    else lo = mid + 1
  }
  return lo
}

// ---------------------------------------------------------------------------------------------
// Atlas: per-juz and per-surah summaries
// ---------------------------------------------------------------------------------------------

export const juzRange = (j: number): Range => ({ start: j === 1 ? 1 : juzEnds[j - 2] + 1, end: juzEnds[j - 1] })
export const surahRange = (s: number): Range => ({ start: surahs[s - 1].start, end: surahs[s - 1].start + surahs[s - 1].ayahs - 1 })

/** Surahs (whole or in part) inside a juz. */
export function surahsInJuz(j: number): number[] {
  const r = juzRange(j)
  return surahs.filter((s) => s.start <= r.end && s.start + s.ayahs - 1 >= r.start).map((s) => s.n)
}

// ---------------------------------------------------------------------------------------------
// Recommendations: deterministic interval matching, no black box
// ---------------------------------------------------------------------------------------------

export type Candidate = {
  slug: string
  name: string
  tonight: Range | null
  confirmed: boolean
  distanceKm: number | null
}

export type Recommendation = Candidate & { unheard: number; total: number; share: number; reason: string }

/**
 * Rank masajid by how much of tonight's recitation the person has not heard yet, then by distance.
 * Masajid with nothing new tonight are left out.
 */
export function recommend(cov: Coverage, candidates: Candidate[], target?: Range): Recommendation[] {
  const out: Recommendation[] = []
  for (const c of candidates) {
    if (!c.tonight) continue
    const r = target ? { start: Math.max(c.tonight.start, target.start), end: Math.min(c.tonight.end, target.end) } : c.tonight
    if (r.end < r.start) continue
    const unheard = unheardIn(cov, r)
    if (unheard === 0) continue
    const total = c.tonight.end - c.tonight.start + 1
    const reason = target
      ? `Tonight’s recitation covers ${r.end - r.start + 1} verses of the portion you chose${unheard < r.end - r.start + 1 ? `, ${unheard} of them new to you` : ''}.`
      : unheard === total
        ? `All ${total} verses tonight are ones you haven’t heard in Taraweeh yet.`
        : `Tonight’s recitation includes ${unheard} verses you haven’t heard yet (of ${total}).`
    out.push({ ...c, unheard, total, share: unheard / total, reason })
  }
  return out.sort((a, b) => b.unheard - a.unheard || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9))
}

export type PlannedPick = { key: string; range: Range | null }
export type PlanOutcome = { key: string; fresh: number; repeat: number; overlapWithPlan: number; total: number }

/**
 * A few nights planned ahead: for each pick, how many verses would be new (never heard), how many repeat what the
 * person has already heard, and how many repeat an earlier pick in the same plan. Earlier picks count first.
 */
export function evaluatePlan(cov: Coverage, picks: PlannedPick[]): { picks: PlanOutcome[]; fresh: number; repeat: number } {
  const planned = new Uint8Array(TOTAL_AYAHS + 1)
  const out: PlanOutcome[] = []
  for (const p of picks) {
    if (!p.range) {
      out.push({ key: p.key, fresh: 0, repeat: 0, overlapWithPlan: 0, total: 0 })
      continue
    }
    let fresh = 0
    let repeat = 0
    let overlap = 0
    for (let id = p.range.start; id <= p.range.end; id++) {
      if (planned[id]) overlap++
      else if (cov[id] & (HEARD_CONFIRMED | HEARD_ESTIMATED)) repeat++
      else fresh++
      planned[id] = 1
    }
    out.push({ key: p.key, fresh, repeat, overlapWithPlan: overlap, total: p.range.end - p.range.start + 1 })
  }
  return { picks: out, fresh: out.reduce((t, x) => t + x.fresh, 0), repeat: out.reduce((t, x) => t + x.repeat + x.overlapWithPlan, 0) }
}
