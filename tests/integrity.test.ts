import { describe, expect, it } from 'vitest'
import { attendanceRecord } from '../src/lib/attendance'
import { heardRanges, type MasjidSchedule } from '../src/lib/coverage'
import { allowGuest, resetGuestLimits } from '../src/server/ratelimit.server'

const night = (o: Partial<{ n: number; start: number; end: number | null; actualEnd: number | null; cancelled: boolean }> = {}) => ({
  n: 3,
  start: 100,
  end: 200,
  actualEnd: null,
  cancelled: false,
  ...o,
})

describe('attendance validation', () => {
  it('rejects nights before Ramadan, future nights, cancelled nights and nights with nothing planned', () => {
    expect(() => attendanceRecord(night(), 0, 20, {})).toThrow(/hasn’t started/)
    expect(() => attendanceRecord(night({ n: 5 }), 4, 20, {})).toThrow(/started/)
    expect(() => attendanceRecord(night({ cancelled: true }), 4, 20, {})).toThrow(/cancelled/)
    expect(() => attendanceRecord(night({ end: null }), 4, 20, {})).toThrow(/No recitation/)
  })

  it('accepts an exact stopping verse inside the night and rejects one outside it', () => {
    expect(attendanceRecord(night(), 4, 20, { heardEndAyah: 150 })).toMatchObject({ heardEnd: 150, exact: true, heardRakaat: null })
    expect(() => attendanceRecord(night(), 4, 20, { heardEndAyah: 99 })).toThrow(/not part/)
    expect(() => attendanceRecord(night(), 4, 20, { heardEndAyah: 201 })).toThrow(/not part/)
    // Choosing the last verse of the night is simply the whole night.
    expect(attendanceRecord(night(), 4, 20, { heardEndAyah: 200 })).toMatchObject({ heardEnd: null, exact: false })
  })

  it('treats rakaat as an estimate and prefers an exact verse when both are given', () => {
    const est = attendanceRecord(night(), 4, 20, { heardRakaat: 8 })
    expect(est.exact).toBe(false)
    expect(est.heardRakaat).toBe(8)
    expect(est.heardEnd).toBeGreaterThan(100)
    expect(est.heardEnd).toBeLessThan(200)
    expect(attendanceRecord(night(), 4, 20, { heardRakaat: 8, heardEndAyah: 180 })).toMatchObject({ heardEnd: 180, exact: true })
  })

  it('snapshots unconfirmed nights only', () => {
    expect(attendanceRecord(night(), 4, 20, {}).snapshot).toEqual({ start: 100, end: 200 })
    expect(attendanceRecord(night({ actualEnd: 200 }), 4, 20, {}).snapshot).toBeNull()
  })
})

describe('personal history stability', () => {
  // Night 1 planned to end at 1:7 (7 verses), night 2 planned to end at 2:20.
  const sched = (plannedEnds: (number | null)[], actualEnds: (number | null)[] = []): MasjidSchedule => ({
    slug: 'm',
    startAyah: 1,
    todayNight: 3,
    nights: plannedEnds.map((p, i) => ({ n: i + 1, plannedEnd: p, actualEnd: actualEnds[i] ?? null, cancelled: false, rakaat: null })) as any,
  })

  it('keeps an unconfirmed night as recorded when the masjid later re-plans', () => {
    const snapshot = { start: 8, end: 27 }
    const before = heardRanges([{ masjid: 'm', n: 2, snapshot }], [sched([7, 27])])
    const after = heardRanges([{ masjid: 'm', n: 2, snapshot }], [sched([7, 60])]) // imam re-planned night 2
    expect(after).toEqual(before)
    expect(after[0]).toMatchObject({ start: 8, end: 27, confirmed: false })
  })

  it('lets the masjid’s own confirmation replace the snapshot', () => {
    const r = heardRanges([{ masjid: 'm', n: 2, snapshot: { start: 8, end: 27 } }], [sched([7, 27], [7, 30])])
    expect(r[0]).toMatchObject({ start: 8, end: 30, confirmed: true })
  })

  it('counts an exact stopping verse on a confirmed night as confirmed, and a rakaat estimate as estimated', () => {
    const s = [sched([7, 27], [7, 27])]
    expect(heardRanges([{ masjid: 'm', n: 2, heardEnd: 20, heardExact: true }], s)[0]).toMatchObject({ end: 20, confirmed: true, partial: true })
    expect(heardRanges([{ masjid: 'm', n: 2, heardEnd: 20 }], s)[0]).toMatchObject({ end: 20, confirmed: false, partial: true })
  })
})

describe('guest demo rate limit', () => {
  it('limits guest sessions per network', () => {
    resetGuestLimits()
    const t = 1_000_000
    for (let i = 0; i < 10; i++) expect(allowGuest('1.2.3.4', t + i)).toBe(true)
    expect(allowGuest('1.2.3.4', t + 11)).toBe(false)
    expect(allowGuest('5.6.7.8', t + 12)).toBe(true)
    expect(allowGuest('1.2.3.4', t + 3600_001 + 20)).toBe(true) // window passes
  })
})

import { NO_PREFS, fits, roundCoord } from '../src/lib/prefs'

describe('practical preferences', () => {
  const m = { distanceKm: 4, rakaat: 20, sisters: 'yes' as const, wheelchair: 'unknown' as const, durationMin: 95 }
  it('passes everything with no preferences', () => {
    expect(fits(m, NO_PREFS).ok).toBe(true)
  })
  it('filters by radius, rakaat, facilities and length, explaining why', () => {
    const p = { ...NO_PREFS, lat: 52.48, lng: -1.89 }
    expect(fits(m, { ...p, radiusKm: 3 }).reasons).toEqual(['Further than your travel radius'])
    expect(fits(m, { ...p, rakaat: '8' }).reasons).toEqual(['Prays 20 rakaat'])
    expect(fits(m, { ...p, wheelchair: true }).reasons).toEqual(['Step-free access unknown']) // unknown never counts as yes
    expect(fits(m, { ...p, maxMinutes: 60 }).reasons).toEqual(['Usually about 95 min'])
    expect(fits(m, { ...p, sisters: true, radiusKm: 5, rakaat: '20', maxMinutes: 120 }).ok).toBe(true)
  })
  it('stores location only to about 1 km', () => {
    expect(roundCoord(52.479712)).toBe(52.48)
    expect(roundCoord(-1.892534)).toBe(-1.89)
  })
})
