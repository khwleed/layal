// Interpreting what someone types into the Discover search box.
import { TOTAL_AYAHS, juzEnds, surahs, toAyahId } from './quran'
import { UK_POSTCODE, findPlace } from './geo'

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(surah|surat|sura)\b/g, '')
    .replace(/\b(al|an|ar|as|at|ad|adh|ash|az|ath)[-\s]/g, '')
    .replace(/[^a-z0-9]/g, '')

export type Portion = { start: number; end: number; label: string }

/** "Maryam", "surah al-kahf", "juz 16", "2:255" or "36" → a Quran portion. */
export function parsePortion(q: string): Portion | null {
  const s = q.trim()
  const key = s.match(/^(\d{1,3}):(\d{1,3})$/)
  if (key) {
    const n = Number(key[1])
    const a = Number(key[2])
    if (surahs[n - 1] && a >= 1 && a <= surahs[n - 1].ayahs) {
      const id = toAyahId(n, a)
      return { start: id, end: id, label: `${surahs[n - 1].translit} ${a}` }
    }
  }
  const juz = s.match(/^(?:juz|para|sipara)\s*(\d{1,2})$/i)
  if (juz) {
    const j = Number(juz[1])
    if (j >= 1 && j <= 30) return { start: j === 1 ? 1 : juzEnds[j - 2] + 1, end: juzEnds[j - 1], label: `Juz ${j}` }
  }
  const n = s.match(/^(?:surah\s*)?(\d{1,3})$/i)
  if (n && surahs[Number(n[1]) - 1]) return surahPortion(Number(n[1]))
  const q2 = norm(s)
  if (q2.length < 3) return null
  const hit =
    surahs.find((x) => norm(x.translit) === q2) ??
    surahs.find((x) => norm(x.meaning) === q2) ??
    (q2.length >= 4 ? surahs.find((x) => norm(x.translit).startsWith(q2)) : undefined)
  return hit ? surahPortion(hit.n) : null
}

function surahPortion(n: number): Portion {
  const s = surahs[n - 1]
  return { start: s.start, end: Math.min(TOTAL_AYAHS, s.start + s.ayahs - 1), label: `Surah ${s.translit}` }
}

export type SearchIntent =
  | { kind: 'postcode'; postcode: string }
  | { kind: 'place'; name: string; lat: number; lng: number }
  | { kind: 'portion'; portion: Portion }
  | { kind: 'text'; q: string }
  | { kind: 'empty' }

export function interpret(q: string): SearchIntent {
  const s = q.trim()
  if (!s) return { kind: 'empty' }
  if (UK_POSTCODE.test(s.replace(/\s+/g, ' '))) return { kind: 'postcode', postcode: s.toUpperCase().replace(/\s+/g, '') }
  const portion = parsePortion(s)
  if (portion) return { kind: 'portion', portion }
  const place = findPlace(s)
  if (place) return { kind: 'place', ...place }
  return { kind: 'text', q: s }
}
