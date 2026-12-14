import { describe, expect, test } from 'vitest'
import { buildIcs } from '../src/lib/ics'

const event = (over: Partial<Parameters<typeof buildIcs>[0][number]> = {}) => ({
  uid: 'night-1',
  title: 'Taraweeh',
  description: 'Night 1',
  date: '2027-02-07',
  ...over,
})

describe('buildIcs', () => {
  test('a line break of any kind in masjid text cannot add calendar lines', () => {
    const evil = 'Masjid\r\nBEGIN:VEVENT\rSUMMARY:Fake\nLOCATION:Elsewhere'
    const out = buildIcs([event({ title: evil, description: evil, location: evil })])
    const lines = out.split(/\r\n|\r|\n/)
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1)
    expect(lines.some((l) => l.startsWith('SUMMARY:Fake'))).toBe(false)
    expect(out).toContain('SUMMARY:Masjid\\nBEGIN:VEVENT\\nSUMMARY:Fake\\nLOCATION:Elsewhere')
  })

  test('control characters are dropped and ICS specials escaped', () => {
    const out = buildIcs([event({ title: 'A\u0000B\u0007; C, D\\E' })])
    expect(out).toContain('SUMMARY:AB\\; C\\, D\\\\E')
  })
})
