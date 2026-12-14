import { describe, expect, it } from 'vitest'
import { parseRakaat } from '../src/components/admin/DetailsForm'

describe('parseRakaat (the "Other" rakaat box)', () => {
  it('accepts whole numbers from 2 to 40, including 10', () => {
    expect(parseRakaat('10')).toBe(10)
    expect(parseRakaat('2')).toBe(2)
    expect(parseRakaat('40')).toBe(40)
    expect(parseRakaat('12')).toBe(12)
  })

  it('treats a half-typed or out-of-range value as not yet a count, instead of clamping it', () => {
    // A leading "1" on the way to "10" must not be turned into 2.
    expect(parseRakaat('1')).toBeNull()
    expect(parseRakaat('')).toBeNull()
    expect(parseRakaat('  ')).toBeNull()
    expect(parseRakaat('0')).toBeNull()
    expect(parseRakaat('41')).toBeNull()
    expect(parseRakaat('210')).toBeNull()
    expect(parseRakaat('10.5')).toBeNull()
    expect(parseRakaat('-8')).toBeNull()
  })
})
