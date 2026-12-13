import { describe, expect, it } from 'vitest'
import { interpret, parsePortion } from '../src/lib/search'
import { TOTAL_AYAHS, toAyahId } from '../src/lib/quran'

describe('search interpretation', () => {
  it('finds surahs by common spellings', () => {
    for (const q of ['Maryam', 'surah maryam', 'maryam ', '19']) expect(parsePortion(q)?.start).toBe(toAyahId(19, 1))
    expect(parsePortion('al-kahf')?.end).toBe(toAyahId(18, 110))
    expect(parsePortion('Yasin')?.label).toContain('Ya')
  })
  it('handles juz, verse keys and the edges of the Quran', () => {
    expect(parsePortion('juz 30')).toMatchObject({ end: TOTAL_AYAHS })
    expect(parsePortion('juz 1')).toMatchObject({ start: 1 })
    expect(parsePortion('1:1')).toMatchObject({ start: 1, end: 1 })
    expect(parsePortion('114:6')).toMatchObject({ start: TOTAL_AYAHS })
    expect(parsePortion('2:287')).toBeNull()
    expect(parsePortion('juz 31')).toBeNull()
  })
  it('tells postcodes, places and names apart', () => {
    expect(interpret('B10 0AB').kind).toBe('postcode')
    expect(interpret('b10').kind).toBe('postcode')
    expect(interpret('Birmingham').kind).toBe('place')
    expect(interpret('Tawheed Centre').kind).toBe('text')
    expect(interpret('Furqan').kind).toBe('portion') // also a surah name; the UI shows name matches too
    expect(interpret('').kind).toBe('empty')
  })
})
