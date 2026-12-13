// What a few real London masajid published themselves about Taraweeh in Ramadan 2026 (researched 13 Dec 2026).
// Shown as last year's information with its source, never as this year's timetable. Keyed by OpenStreetMap id.
export type LastYearFact = {
  text: string
  /** A link to where the masjid published it; empty when a local worshipper reported it from their own attendance. */
  source: string
  /** Taraweeh rakaat (without witr) as prayed last Ramadan, when this fact states it. */
  rakaat?: number
}

export const LAST_YEAR: Record<string, LastYearFact[]> = {
  // Reported in this project by a regular worshipper (not published online by the masjid).
  'node/5712073478': [{ text: 'Prayed 10 rakaat of Taraweeh, according to a regular worshipper there.', source: '', rakaat: 10 }],
  'node/3247084973': [{ text: 'Held Taraweeh with a full khatm of the Quran, plus a second Taraweeh with shorter surahs.', source: 'https://alneharmosque.com' }],
  'way/5983916': [{ text: 'Has a sisters’ section with its own programme.', source: 'https://iccuk.org/page.php?page=sisters&section=nmp' }],
  'way/241107520': [{ text: 'Taraweeh began on Tuesday 17 February 2026, led by a team of Taraweeh imams.', source: 'https://www.eastlondonmosque.org.uk/news/ramadan-2026-highlights-thank-you' }],
  'way/81349520': [
    {
      text: 'From Tuesday 17 February 2026, Taraweeh after Isha at 8:30pm, and a second late session (Isha 11:45pm, Taraweeh 12:00am). Tahajjud at 2:00am in the last ten nights.',
      source: 'https://londonislamicculturalsociety.org/ramadan',
    },
  ],
}

export const lastYearRakaat = (facts: LastYearFact[] | undefined): number | null => facts?.find((f) => f.rakaat)?.rakaat ?? null

export const lastYearFor = (osm: string | null | undefined): LastYearFact[] => (osm ? (LAST_YEAR[osm] ?? []) : [])
