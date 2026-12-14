// The search box and "use my location" button shared by Discover and the "Follow your masjid" picker.
import { useState } from 'react'
import { interpret } from '../../lib/search'

export type OriginSearch = { q?: string; lat?: number; lng?: number; place?: string }

/**
 * Turns what someone typed into page search params: a postcode or place sets the origin, anything else is a
 * text (or Quran portion) search near the current origin. `go` writes the new params to the page address.
 */
export function useOriginSearch(s: OriginSearch, go: (next: OriginSearch) => void) {
  const [notice, setNotice] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  const submit = async (q: string) => {
    setNotice(null)
    const i = interpret(q)
    if (i.kind === 'postcode') {
      try {
        const pc = i.postcode
        const full = pc.length > 4
        const res = await fetch(`https://api.postcodes.io/${full ? 'postcodes' : 'outcodes'}/${encodeURIComponent(pc)}`)
        if (!res.ok) throw new Error()
        const j = (await res.json()) as { result: { latitude: number; longitude: number } }
        go({ lat: j.result.latitude, lng: j.result.longitude, place: pc })
      } catch {
        setNotice(`We couldn’t look up “${q}”. Check the postcode, or try a town name.`)
      }
      return
    }
    if (i.kind === 'place') return go({ lat: i.lat, lng: i.lng, place: i.name })
    if (i.kind === 'empty') return go({ lat: s.lat, lng: s.lng, place: s.place })
    go({ q, lat: s.lat, lng: s.lng, place: s.place })
  }

  const locate = () => {
    setNotice(null)
    if (!('geolocation' in navigator)) return setNotice('Location isn’t available in this browser. Search by postcode or town instead.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false)
        // Rounded to ~100 m and kept in the page address only; never stored on the server.
        go({ ...s, lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000, place: 'Your location' })
      },
      () => {
        setLocating(false)
        setNotice('Location permission was declined. You can still search by postcode, town or masjid name.')
      },
      { timeout: 10000, maximumAge: 300000 },
    )
  }

  return { submit, locate, notice, setNotice, locating }
}
