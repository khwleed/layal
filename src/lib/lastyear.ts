// What a few real London masajid published themselves about Taraweeh in Ramadan 2026 (researched 13 Dec 2026).
// Shown as last year's information with its source, never as this year's timetable. Keyed by OpenStreetMap id.
export type LastYearFact = {
  text: string
  /** A link to where the masjid published it; empty when a local worshipper reported it from their own attendance. */
  source: string
  /** Taraweeh rakaat (without witr) as prayed last Ramadan, when this fact states it. */
  rakaat?: number
  /** The fact says there was a women's space for Taraweeh. */
  sisters?: boolean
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

// Listed in Amaliah's guide to UK mosques with dedicated women's sections for Taraweeh.
const AMALIAH = 'https://www.amaliah.com/post/68657/uk-mosques-taraweeh-spaces-women'
const SISTERS_LISTED = ['way/241107520', 'way/55856263', 'way/5983916', 'way/1429408349', 'way/81349520', 'way/81148529', 'way/1337477990', 'way/469563756', 'way/394429179', 'relation/20782298']
for (const osm of SISTERS_LISTED)
  (LAST_YEAR[osm] ??= []).push({ text: 'Listed by Amaliah among UK mosques with a dedicated women’s section for Taraweeh.', source: AMALIAH, sisters: true })

// Estimated rakaat for listings nobody has reported yet. Shown only as "estimate", never as fact, and replaced as soon
// as the masjid or a worshipper reports the real number. Most UK masajid pray 20; these were estimated as 8.
const ESTIMATED_8 = ['way/5983916', 'way/55856263', 'way/1429408349', 'way/231275929', 'node/8634306003', 'node/13859056955', 'node/1290899327', 'way/1056407139', 'node/13383471802']
// Centres where Taraweeh isn't expected to be held at all: no estimate is shown.
const NO_ESTIMATE = ['way/75639647', 'way/34832137', 'way/788198520', 'way/115504646', 'way/66317381', 'way/183069320']

export function estimatedRakaat(osm: string | null | undefined): number | null {
  if (!osm || NO_ESTIMATE.includes(osm)) return null
  return ESTIMATED_8.includes(osm) ? 8 : 20
}

export const lastYearSisters = (facts: LastYearFact[] | undefined): boolean => !!facts?.some((f) => f.sisters)

export const lastYearRakaat = (facts: LastYearFact[] | undefined): number | null => facts?.find((f) => f.rakaat)?.rakaat ?? null

export const lastYearFor = (osm: string | null | undefined): LastYearFact[] => (osm ? (LAST_YEAR[osm] ?? []) : [])
