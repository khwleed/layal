import { pagesIn } from './quran'

// Rough, clearly-labelled estimates for preparing before Taraweeh. Real times vary by reader and reciter.
export const READ_MIN_PER_PAGE = 2 // careful reading of the Arabic at an unhurried pace
export const LISTEN_MIN_PER_PAGE = 1.7 // a murattal recitation (about 17 hours for the whole mushaf)

export function estimates(start: number, end: number) {
  const pages = pagesIn(start, end)
  return { pages, readMin: Math.max(1, Math.round(pages * READ_MIN_PER_PAGE)), listenMin: Math.max(1, Math.round(pages * LISTEN_MIN_PER_PAGE)) }
}

export function formatMinutes(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} hr ${m} min` : `${h} hr`
}

export function quranComUrl(surah: number, from?: number, to?: number) {
  if (!from) return `https://quran.com/${surah}`
  if (!to || to === from) return `https://quran.com/${surah}/${from}`
  return `https://quran.com/${surah}/${from}-${to}`
}

export const reflectionsUrl = (key: string) => `https://quran.com/${key}/reflections`
