import { describe, expect, it } from 'vitest'
import {
  HEARD_CONFIRMED,
  READ,
  ayahCount,
  buildCoverage,
  heardRanges,
  partialEndByRakaat,
  recommend,
  runs,
  statusOf,
  tally,
  unionRanges,
  upcomingRanges,
  type MasjidSchedule,
} from '../src/lib/coverage'
import { TOTAL_AYAHS, juzEnds, toAyahId } from '../src/lib/quran'
import { adjust, generatePlan, resolve } from '../src/lib/schedule'
import { boundingBox, distanceKm, withinRadius } from '../src/lib/geo'

const juz = (j: number) => ({ start: j === 1 ? 1 : juzEnds[j - 2] + 1, end: juzEnds[j - 1] })

function schedule(slug: string, preset: 'juz-30' | 'finish-27', recordedThrough: number, todayNight: number): MasjidSchedule {
  let nights = generatePlan({ preset, snap: preset === 'juz-30' ? 'juz' : 'ruku', rakaat: 20, finishNight: 30 })
  nights = nights.map((x) => (x.n <= recordedThrough ? { ...x, actualEnd: x.plannedEnd } : x))
  return { slug, nights, startAyah: 1, todayNight }
}

describe('interval union', () => {
  it('merges overlapping and touching ranges and never double-counts', () => {
    expect(unionRanges([{ start: 10, end: 20 }, { start: 15, end: 30 }, { start: 31, end: 35 }, { start: 50, end: 40 }])).toEqual([{ start: 10, end: 35 }])
    expect(ayahCount([{ start: 1, end: 7 }, { start: 1, end: 7 }, { start: 5, end: 10 }])).toBe(10)
  })
  it('clamps to the Quran', () => {
    expect(unionRanges([{ start: -5, end: 3 }, { start: TOTAL_AYAHS - 1, end: TOTAL_AYAHS + 10 }])).toEqual([
      { start: 1, end: 3 },
      { start: TOTAL_AYAHS - 1, end: TOTAL_AYAHS },
    ])
  })
})

describe('cross-masjid coverage', () => {
  const a = schedule('a', 'juz-30', 10, 12) // one juz a night, recorded through night 10
  const b = schedule('b', 'finish-27', 3, 12) // a faster pace, recorded only through night 3

  it('unions nights from different masajid without double counting overlap', () => {
    // Night 1 at A = juz 1; night 1 at B = a bit more than juz 1. Overlap must count once.
    const heard = heardRanges([{ masjid: 'a', n: 1 }, { masjid: 'b', n: 1 }], [a, b])
    const bNight1 = resolve(b.nights)[0]
    expect(ayahCount(heard)).toBe(bNight1.end! - 0)
    expect(ayahCount(heard)).toBeGreaterThan(juz(1).end)
  })

  it('separates confirmed from estimated portions', () => {
    const heard = heardRanges([{ masjid: 'a', n: 2 }, { masjid: 'b', n: 6 }], [a, b])
    expect(heard.find((h) => h.masjid === 'a')!.confirmed).toBe(true)
    expect(heard.find((h) => h.masjid === 'b')!.confirmed).toBe(false) // night 6 at B not recorded yet
    const cov = buildCoverage({ heard, read: [], upcoming: [] })
    const t = tally(cov, 1, TOTAL_AYAHS, 'ayahs')
    expect(t.confirmed).toBe(juz(2).end - juz(2).start + 1)
    expect(t.estimated).toBeGreaterThan(0)
    expect(t.heard).toBe(t.confirmed + t.estimated)
  })

  it('cancelled nights contribute nothing', () => {
    let nights = a.nights.map((x) => (x.n === 5 ? { ...x, actualEnd: null, cancelled: true } : x))
    nights = adjust(nights, 5, { kind: 'shift' }, 'juz')
    const heard = heardRanges([{ masjid: 'a', n: 5 }], [{ ...a, nights }])
    expect(heard).toEqual([])
  })

  it('records partial attendance as estimated, ending where the person left', () => {
    const r = resolve(a.nights)[3]
    const leftAt = partialEndByRakaat(r.start, r.end!, 8, 20)
    expect(leftAt).toBeGreaterThan(r.start)
    expect(leftAt).toBeLessThan(r.end!)
    const heard = heardRanges([{ masjid: 'a', n: 4, heardEnd: leftAt }], [a])
    expect(heard[0]).toMatchObject({ start: r.start, end: leftAt, confirmed: false, partial: true })
    expect(partialEndByRakaat(r.start, r.end!, 20, 20)).toBe(r.end)
    expect(partialEndByRakaat(r.start, r.end!, 0, 20)).toBe(r.start - 1)
  })

  it('keeps reading separate from hearing', () => {
    const cov = buildCoverage({ heard: heardRanges([{ masjid: 'a', n: 1 }], [a]), read: [juz(1), juz(30)], upcoming: [] })
    expect(statusOf(cov[1])).toBe('confirmed') // heard and read: shown as heard
    expect(cov[1] & READ).toBeTruthy()
    expect(statusOf(cov[TOTAL_AYAHS])).toBe('read')
    expect(cov[TOTAL_AYAHS] & HEARD_CONFIRMED).toBe(0)
  })

  it('marks upcoming portions and leaves the rest missing', () => {
    const cov = buildCoverage({ heard: [], read: [], upcoming: upcomingRanges([a]) })
    expect(statusOf(cov[juz(12).start])).toBe('upcoming')
    expect(statusOf(cov[juz(11).start])).toBe('missing') // night 11 is past but unrecorded and not attended
    const segs = runs(cov)
    expect(segs[0].status).toBe('missing')
    expect(segs.reduce((t, s) => t + s.end - s.start + 1, 0)).toBe(TOTAL_AYAHS)
  })
})

describe('recommendations', () => {
  it('ranks by unheard verses tonight, then distance, and explains why', () => {
    const cov = buildCoverage({ heard: [{ start: 1, end: 100, masjid: 'x', n: 1, confirmed: true, partial: false }], read: [], upcoming: [] })
    const recs = recommend(cov, [
      { slug: 'heard-it', name: 'A', tonight: { start: 1, end: 100 }, confirmed: false, distanceKm: 1 },
      { slug: 'half', name: 'B', tonight: { start: 51, end: 150 }, confirmed: false, distanceKm: 1 },
      { slug: 'new-far', name: 'C', tonight: { start: 200, end: 299 }, confirmed: false, distanceKm: 9 },
      { slug: 'new-near', name: 'D', tonight: { start: 300, end: 399 }, confirmed: false, distanceKm: 2 },
      { slug: 'none', name: 'E', tonight: null, confirmed: false, distanceKm: 0 },
    ])
    expect(recs.map((r) => r.slug)).toEqual(['new-near', 'new-far', 'half'])
    expect(recs[2].unheard).toBe(50)
    expect(recs[2].reason).toBe('Tonight’s recitation includes 50 verses you haven’t heard yet (of 100).')
  })
  it('matches a chosen portion (e.g. Surah Maryam)', () => {
    const maryam = { start: toAyahId(19, 1), end: toAyahId(19, 98) }
    const cov = buildCoverage({ heard: [], read: [], upcoming: [] })
    const recs = recommend(cov, [{ slug: 'm', name: 'M', tonight: { start: toAyahId(18, 75), end: toAyahId(20, 135) }, confirmed: false, distanceKm: 3 }], maryam)
    expect(recs[0].reason).toContain('98 verses of the portion you chose')
  })
})

describe('geography', () => {
  const brum = { lat: 52.4797, lng: -1.8925 }
  it('computes distances', () => {
    expect(distanceKm(brum, { lat: 51.5072, lng: -0.1276 })).toBeGreaterThan(160)
    expect(distanceKm(brum, { lat: 51.5072, lng: -0.1276 })).toBeLessThan(165)
    expect(distanceKm(brum, brum)).toBe(0)
  })
  it('filters by radius, nearest first, skipping items without coordinates', () => {
    const items = [
      { id: 'far', lat: 52.6369, lng: -1.1398 },
      { id: 'near', lat: 52.47, lng: -1.853 },
      { id: 'none', lat: null, lng: null },
      { id: 'mid', lat: 52.524, lng: -1.838 },
    ]
    expect(withinRadius(items, brum, 10).map((x) => x.item.id)).toEqual(['near', 'mid'])
  })
  it('bounding box contains the radius', () => {
    const b = boundingBox(brum, 10)
    expect(distanceKm(brum, { lat: b.maxLat, lng: brum.lng })).toBeCloseTo(10, 0)
  })
})

import { evaluatePlan } from '../src/lib/coverage'
describe('evaluatePlan', () => {
  it('counts new verses once, separating repeats of heard verses and overlaps within the plan', () => {
    const cov = buildCoverage({ heard: [{ start: 1, end: 10, masjid: 'a', n: 1, confirmed: true, partial: false }], read: [], upcoming: [] })
    const r = evaluatePlan(cov, [
      { key: 'd1', range: { start: 5, end: 20 } }, // 6 heard already, 10 new
      { key: 'd2', range: { start: 15, end: 25 } }, // 6 overlap with d1, 5 new
      { key: 'd3', range: null },
    ])
    expect(r.picks[0]).toMatchObject({ fresh: 10, repeat: 6, overlapWithPlan: 0, total: 16 })
    expect(r.picks[1]).toMatchObject({ fresh: 5, repeat: 0, overlapWithPlan: 6, total: 11 })
    expect(r.picks[2].total).toBe(0)
    expect(r.fresh).toBe(15)
    expect(r.repeat).toBe(12)
  })
})
