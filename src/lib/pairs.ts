// Splits a night's portion into the pairs of rakaat that Taraweeh is prayed in, for the presentation screen.
import { partialEndByRakaat } from './coverage'

export type RakaatPair = {
  /** 1-based position of this pair (salah) in the night. */
  index: number
  /** First and last rakah in this pair, e.g. 3 and 4. The last pair has one rakah when the count is odd. */
  fromRakah: number
  toRakah: number
  /** Ayah ids recited in this pair, or null when the night's portion has run out before it. */
  start: number | null
  end: number | null
}

/**
 * Divides ayat `start`..`end` across `rakaat` rakaat, two at a time, weighting by mushaf pages
 * (the same rule as partial attendance, `partialEndByRakaat`). The split is an estimate of where the imam
 * will be after each pair, so the screen labels it as approximate.
 * Every pair gets at least one ayah while ayat remain, and pairs never overlap.
 */
export function splitIntoPairs(start: number, end: number, rakaat: number): RakaatPair[] {
  const total = Math.max(1, Math.floor(rakaat))
  const count = Math.ceil(total / 2)
  const out: RakaatPair[] = []
  let next = start // the first ayah not yet given to a pair
  for (let i = 1; i <= count; i++) {
    const toRakah = Math.min(2 * i, total)
    const remainingPairs = count - i
    let last = i === count ? end : partialEndByRakaat(start, end, toRakah, total)
    // At least one ayah for this pair, but leave one for each later pair if there are enough.
    last = Math.max(last, next)
    last = Math.min(last, Math.max(next, end - remainingPairs))
    if (next > end) out.push({ index: i, fromRakah: 2 * i - 1, toRakah, start: null, end: null })
    else {
      last = Math.min(last, end)
      out.push({ index: i, fromRakah: 2 * i - 1, toRakah, start: next, end: last })
      next = last + 1
    }
  }
  return out
}
