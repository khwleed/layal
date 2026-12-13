import { useEffect, useState } from 'react'

const KEY = 'tt-compare'
export const MAX_COMPARE = 3

/** Masajid picked for comparison, kept in this browser only. */
export function useCompareList() {
  const [list, setList] = useState<string[]>([])
  useEffect(() => {
    try {
      setList(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
    } catch {}
  }, [])
  const save = (l: string[]) => {
    setList(l)
    try {
      localStorage.setItem(KEY, JSON.stringify(l))
    } catch {}
  }
  return {
    list,
    toggle: (slug: string) => save(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug].slice(-MAX_COMPARE)),
    clear: () => save([]),
  }
}
