import { describe, expect, it } from 'vitest'
import { splitIntoPairs } from '../src/lib/pairs'
import { juzRange } from '../src/lib/coverage'
import { pagesIn, toAyahId } from '../src/lib/quran'

/** The pairs must cover start..end exactly once, in order, with no gaps or overlaps. */
function expectTiles(pairs: ReturnType<typeof splitIntoPairs>, start: number, end: number) {
  let next = start
  for (const p of pairs) {
    if (p.start === null) continue
    expect(p.start).toBe(next)
    expect(p.end!).toBeGreaterThanOrEqual(p.start)
    next = p.end! + 1
  }
  expect(next).toBe(end + 1)
}

describe('splitIntoPairs', () => {
  it('splits a juz over 20 rakaat into 10 pairs of roughly equal pages', () => {
    const { start, end } = juzRange(1)
    const pairs = splitIntoPairs(start, end, 20)
    expect(pairs).toHaveLength(10)
    expect(pairs.map((p) => [p.fromRakah, p.toRakah])).toEqual(Array.from({ length: 10 }, (_, i) => [2 * i + 1, 2 * i + 2]))
    expectTiles(pairs, start, end)
    const total = pagesIn(start, end)
    for (const p of pairs) expect(Math.abs(pagesIn(p.start!, p.end!) - total / 10)).toBeLessThan(1)
  })

  it('handles 8 and 10 rakaat', () => {
    const { start, end } = juzRange(15)
    for (const r of [8, 10]) {
      const pairs = splitIntoPairs(start, end, r)
      expect(pairs).toHaveLength(r / 2)
      expectTiles(pairs, start, end)
    }
  })

  it('gives an odd count a final single rakah', () => {
    const { start, end } = juzRange(2)
    const pairs = splitIntoPairs(start, end, 11)
    expect(pairs).toHaveLength(6)
    expect(pairs[5]).toMatchObject({ fromRakah: 11, toRakah: 11 })
    expectTiles(pairs, start, end)
  })

  it('gives every pair at least one ayah when a short portion has enough ayat', () => {
    // Al-Kawthar to An-Nas: 6 short surahs, 27 ayat, about 2 pages.
    const start = toAyahId(108, 1)
    const end = toAyahId(114, 6)
    const pairs = splitIntoPairs(start, end, 20)
    expect(pairs.every((p) => p.start !== null)).toBe(true)
    expectTiles(pairs, start, end)
  })

  it('leaves the later pairs empty when there are fewer ayat than pairs', () => {
    const start = toAyahId(114, 1)
    const end = toAyahId(114, 3)
    const pairs = splitIntoPairs(start, end, 20)
    expect(pairs.filter((p) => p.start !== null)).toHaveLength(3)
    expect(pairs[3]).toMatchObject({ start: null, end: null })
    expectTiles(pairs, start, end)
  })
})
