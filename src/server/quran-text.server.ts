import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// OFFLINE FALLBACK ONLY. The Quran Foundation Content API (src/server/qf.server.ts) is the primary source.
// When it is not configured or cannot be reached, the reader can still show the Arabic (Uthmani) text from the
// bundled quran-json package (sourced from the Noble Qur'an Encyclopedia, CC BY-SA 4.0), clearly labelled as such.
// Translations are not served from this fallback.
type Chapter = { id: number; verses: { id: number; text: string }[] }

const require = createRequire(import.meta.url)
let flat: string[] | undefined

function load() {
  if (!flat) {
    const chapters = JSON.parse(readFileSync(require.resolve('quran-json/dist/quran.json'), 'utf8')) as Chapter[]
    flat = chapters.flatMap((c) => c.verses.map((v) => v.text))
  }
  return flat
}

export function fallbackArabic(start: number, end: number) {
  return load()
    .slice(start - 1, end)
    .map((text, i) => ({ id: start + i, text }))
}
