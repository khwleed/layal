import { describe, expect, it } from 'vitest'
import { juzEnds, toAyahId, formatRange, surahsInRange, pagesThrough, TOTAL_AYAHS } from '../src/lib/quran'
import { adjust, differenceAfter, finishNight, generatePlan, resolve, warnings, type Night } from '../src/lib/schedule'

const base = { rakaat: 20, finishNight: 30 } as const

describe('quran helpers', () => {
  it('maps references', () => {
    expect(toAyahId(2, 255)).toBe(262)
    expect(formatRange(toAyahId(2, 142), toAyahId(2, 252))).toBe('Al-Baqarah 142–252')
    expect(pagesThrough(TOTAL_AYAHS)).toBeCloseTo(604)
  })
  it('describes surah coverage', () => {
    const c = surahsInRange(toAyahId(2, 253), toAyahId(3, 92))
    expect(c.map((x) => x.status)).toEqual(['finished', 'started'])
  })
})

describe('presets', () => {
  it('one juz a night ends exactly on juz boundaries', () => {
    const plan = generatePlan({ ...base, preset: 'juz-30', snap: 'juz' })
    expect(plan.map((n) => n.plannedEnd)).toEqual(juzEnds)
  })
  for (const [preset, finish] of [['finish-29', 29], ['finish-27', 27], ['haramain', 29], ['fast-10', 10]] as const) {
    it(`${preset} finishes on night ${finish} with no gaps`, () => {
      const plan = generatePlan({ ...base, preset, snap: 'ruku' })
      expect(finishNight(plan)).toBe(finish)
      const r = resolve(plan)
      for (const x of r.filter((x) => x.n <= finish)) expect(x.end).not.toBeNull()
      expect(warnings(plan)).toEqual([])
    })
  }
  it('ruku per rakat with 20 rakaat finishes on the 28th (556 rukus)', () => {
    const plan = generatePlan({ ...base, preset: 'ruku', snap: 'ruku' })
    expect(finishNight(plan)).toBe(28)
  })
})

describe('adjustments', () => {
  const plan = generatePlan({ ...base, preset: 'juz-30', snap: 'juz' })
  const readLess = plan.map((n): Night => (n.n === 1 ? { ...n, actualEnd: toAyahId(2, 100) } : n))
  const readMore = plan.map((n): Night => (n.n === 1 ? { ...n, actualEnd: toAyahId(2, 160) } : n))

  it('measures the difference', () => {
    expect(differenceAfter(readLess, 1)).toBeLessThan(0)
    expect(differenceAfter(readMore, 1)).toBeGreaterThan(0)
  })
  it('no change: next night picks up where the imam stopped', () => {
    const r = resolve(adjust(readLess, 1, { kind: 'none' }, 'juz'))
    expect(r[1].start).toBe(toAyahId(2, 101))
    expect(r[1].end).toBe(juzEnds[1])
  })
  it('keep finish: still finishes on 30', () => {
    expect(finishNight(adjust(readLess, 1, { kind: 'keep-finish' }, 'ruku'))).toBe(30)
    expect(finishNight(adjust(readMore, 1, { kind: 'keep-finish' }, 'ruku'))).toBe(30)
  })
  it('shift: reading more finishes no later; reading less needs no extra nights beyond 30 here', () => {
    const more = adjust(readMore, 1, { kind: 'shift' }, 'page')
    expect(finishNight(more)).toBeLessThanOrEqual(30)
    const less = adjust(readLess, 1, { kind: 'shift' }, 'page')
    expect(warnings(less).some((w) => w.includes('does not reach'))).toBe(true)
  })
  it('absorb on a chosen night keeps later nights unchanged', () => {
    const adj = adjust(readLess, 1, { kind: 'absorb', night: 5 }, 'page')
    expect(adj[4].plannedEnd).toBe(juzEnds[4])
    expect(adj[10].plannedEnd).toBe(juzEnds[10])
    expect(adj[2].plannedEnd).not.toBe(juzEnds[2])
  })
  it('new finish night', () => {
    expect(finishNight(adjust(readLess, 1, { kind: 'new-finish', night: 27 }, 'ruku'))).toBe(27)
  })
})

describe('summaries', async () => {
  const { PASSAGES, SURAH_OVERVIEWS, passagesInRange } = await import('../src/lib/quran/summaries')
  it('has valid content', () => {
    expect(Object.keys(SURAH_OVERVIEWS)).toHaveLength(114)
    expect(PASSAGES.length).toBeGreaterThan(150)
    expect(passagesInRange(juzEnds[1] + 1, juzEnds[2]).map((p) => p.ref)).toContain('2:255')
  })
})

describe('replanFrom', async () => {
  const { replanFrom } = await import('../src/lib/schedule')
  it('re-plans remaining nights after recorded ones', () => {
    const plan = generatePlan({ ...base, preset: 'juz-30', snap: 'juz' })
    const recorded = plan.map((n): Night => (n.n <= 3 ? { ...n, actualEnd: n.plannedEnd } : n))
    const re = replanFrom(recorded, 4, { ...base, preset: 'finish-27', snap: 'ruku' })
    expect(re[2].plannedEnd).toBe(juzEnds[2])
    expect(finishNight(re)).toBe(27)
    const ruku = replanFrom(recorded, 4, { ...base, preset: 'ruku', snap: 'ruku' })
    expect(finishNight(ruku)).not.toBeNull()
  })
})

describe('continuity under every adjustment', () => {
  const kinds = [{ kind: 'keep-finish' }, { kind: 'shift' }, { kind: 'none' }, { kind: 'absorb', night: 20 }, { kind: 'new-finish', night: 25 }] as const
  for (const preset of ['juz-30', 'finish-27', 'ruku', 'haramain'] as const)
    for (const delta of [-40, -5, 7, 60])
      for (const adj of kinds)
        it(`${preset}, ${delta > 0 ? '+' : ''}${delta} ayat on night 9, ${adj.kind}: no ayah skipped or repeated`, () => {
          let plan = generatePlan({ ...base, preset, snap: preset === 'juz-30' ? 'juz' : 'ruku' })
          plan = plan.map((x) => (x.n < 9 ? { ...x, actualEnd: x.plannedEnd } : x))
          const r9 = resolve(plan)[8]
          plan = plan.map((x) => (x.n === 9 ? { ...x, actualEnd: Math.min(TOTAL_AYAHS, Math.max(r9.start, r9.end! + delta)) } : x))
          const after = adjust(plan, 9, adj as never, 'ruku')
          const r = resolve(after)
          let next = 1
          for (const x of r) {
            expect(x.start).toBe(next)
            if (x.end !== null) {
              expect(x.end).toBeGreaterThanOrEqual(x.start)
              next = x.end + 1
            }
          }
          // Recorded nights never change.
          for (let n = 1; n <= 9; n++) expect(after[n - 1].actualEnd).toBe(plan[n - 1].actualEnd)
          if (adj.kind === 'keep-finish') expect(finishNight(after)).toBe(finishNight(plan.map((x) => (x.n === 9 ? { ...x, actualEnd: null } : x))))
        })
})
