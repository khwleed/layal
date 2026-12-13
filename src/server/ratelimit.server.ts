/** Small in-memory limiter for guest demo sessions (per network and overall), enough to stop casual abuse. */
const PER_IP_PER_HOUR = 10
const GLOBAL_PER_HOUR = 300
const hits = new Map<string, number[]>()
let global: number[] = []

export function allowGuest(ip: string, now = Date.now()): boolean {
  const cutoff = now - 3600_000
  global = global.filter((t) => t > cutoff)
  const mine = (hits.get(ip) ?? []).filter((t) => t > cutoff)
  if (mine.length >= PER_IP_PER_HOUR || global.length >= GLOBAL_PER_HOUR) {
    hits.set(ip, mine)
    return false
  }
  mine.push(now)
  global.push(now)
  hits.set(ip, mine)
  return true
}

export function resetGuestLimits() {
  hits.clear()
  global = []
}
