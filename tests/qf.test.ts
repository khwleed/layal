import { scopeAllowsTafsir } from '../src/fns/quran.functions'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, setDbForTesting } from '../src/server/db.server'
import { audioUrl, cleanTranslation, idOfKey, keyOf, qfGet, setQfFetch, tafsirFor, tafsirParagraphs, versesInRange } from '../src/server/qf.server'
import { TOTAL_AYAHS, toAyahId } from '../src/lib/quran'

type Call = { url: string; init?: RequestInit }

function mockApi(handler: (url: URL, call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = []
  setQfFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ url: String(input), init })
    if (url.pathname === '/oauth2/token') return new Response(JSON.stringify({ access_token: 'tok-' + calls.length, expires_in: 3600 }), { status: 200 })
    const r = handler(url, { url: String(input), init })
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  }) as typeof fetch)
  return calls
}

function fakeVerses(from: string, to: string, trId = 20) {
  const a = idOfKey(from)
  const b = idOfKey(to)
  return Array.from({ length: b - a + 1 }, (_, i) => ({
    verse_key: keyOf(a + i),
    text_uthmani: `arabic-${a + i}`,
    page_number: 1,
    audio: { url: `Alafasy/mp3/${a + i}.mp3` },
    translations: [{ resource_id: trId, resource_name: 'Test Translation', text: `tr <sup foot_note="1">1</sup>${a + i}` }],
  }))
}

beforeEach(() => {
  process.env.QF_CLIENT_ID = 'id'
  process.env.QF_CLIENT_SECRET = 'secret'
  process.env.QF_ENV = 'prelive' // tests never depend on a developer's .env.local
  setDbForTesting(openDb(':memory:'))
})
afterEach(() => {
  setQfFetch(undefined)
  setDbForTesting(undefined)
  delete process.env.QF_CLIENT_ID
  delete process.env.QF_CLIENT_SECRET
})

describe('verse key conversion', () => {
  it('round-trips first, last and surah-boundary ayat', () => {
    for (const id of [1, 7, 8, 293, 294, 6230, 6231, TOTAL_AYAHS]) expect(idOfKey(keyOf(id))).toBe(id)
    expect(keyOf(1)).toBe('1:1')
    expect(keyOf(7)).toBe('1:7')
    expect(keyOf(8)).toBe('2:1')
    expect(keyOf(TOTAL_AYAHS)).toBe('114:6')
    expect(keyOf(toAyahId(19, 1))).toBe('19:1')
  })
})

describe('Quran Foundation client', () => {
  it('authenticates server-side, sends the required headers and maps a range across a surah boundary', async () => {
    const calls = mockApi((url) => ({ body: { verses: fakeVerses(url.searchParams.get('from')!, url.searchParams.get('to')!) } }))
    const p = await versesInRange(toAyahId(1, 6), toAyahId(2, 3), 20)
    expect(p.verses.map((v) => v.key)).toEqual(['1:6', '1:7', '2:1', '2:2', '2:3'])
    expect(p.verses[0].translation).toBe(`tr ${toAyahId(1, 6)}`) // footnote stripped
    expect(p.verses[0].audioUrl).toBe(`https://verses.quran.com/Alafasy/mp3/${toAyahId(1, 6)}.mp3`)
    expect(p.translationName).toBe('Test Translation')
    const tokenCall = calls[0]
    expect(tokenCall.url).toBe('https://prelive-oauth2.quran.foundation/oauth2/token')
    expect(String(tokenCall.init?.body)).toContain('grant_type=client_credentials')
    const api = calls[1]
    expect(api.url).toContain('https://apis-prelive.quran.foundation/content/api/v4/verses/by_range')
    const h = api.init?.headers as Record<string, string>
    expect(h['x-auth-token']).toBe('tok-1')
    expect(h['x-client-id']).toBe('id')
  })

  it('reuses the token and caches responses', async () => {
    const calls = mockApi((url) => ({ body: { verses: fakeVerses(url.searchParams.get('from')!, url.searchParams.get('to')!) } }))
    await versesInRange(1, 7, 20)
    await versesInRange(1, 7, 20) // cached
    await versesInRange(8, 10, 20)
    expect(calls.filter((c) => c.url.includes('/oauth2/token'))).toHaveLength(1)
    expect(calls.filter((c) => c.url.includes('/verses/'))).toHaveLength(2)
  })

  it('refreshes the token once after a 401', async () => {
    let first = true
    const calls = mockApi(() => {
      if (first) {
        first = false
        return { status: 401, body: {} }
      }
      return { body: { chapters: [1, 2, 3] } }
    })
    const r = await qfGet<{ chapters: number[] }>('/chapters')
    expect(r.chapters).toHaveLength(3)
    expect(calls.filter((c) => c.url.includes('/oauth2/token'))).toHaveLength(2)
  })

  it('rejects incomplete ranges rather than showing misaligned verses', async () => {
    mockApi((url) => ({ body: { verses: fakeVerses(url.searchParams.get('from')!, url.searchParams.get('to')!).slice(1) } }))
    await expect(versesInRange(1, 7, 20)).rejects.toThrow(/incomplete/)
  })

  it('falls back to by_chapter paging when by_range is unavailable', async () => {
    const calls = mockApi((url) => {
      if (url.pathname.endsWith('/by_range')) return { status: 404, body: {} }
      const s = Number(url.pathname.split('/').pop())
      const page = Number(url.searchParams.get('page'))
      const from = (page - 1) * 50 + 1
      const ayahs = s === 1 ? 7 : 286
      return { body: { verses: fakeVerses(`${s}:${from}`, `${s}:${Math.min(ayahs, from + 49)}`) } }
    })
    const p = await versesInRange(toAyahId(1, 5), toAyahId(2, 46), null)
    expect(p.verses).toHaveLength(3 + 46)
    expect(calls.some((c) => c.url.includes('/verses/by_chapter/2') && c.url.includes('page=1'))).toBe(true)
  })

  it('falls back to a narrower scope on invalid_scope and sends a User-Agent', async () => {
    const scopes: string[] = []
    setQfFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      expect((init?.headers as Record<string, string>)['User-Agent']).toMatch(/taraweeh-tracker/)
      if (url.endsWith('/oauth2/token')) {
        const scope = new URLSearchParams(String(init?.body)).get('scope')!
        scopes.push(scope)
        return scope === 'content.quran.read'
          ? new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 })
          : new Response(JSON.stringify({ error: 'invalid_scope' }), { status: 400 })
      }
      return new Response(JSON.stringify({ chapters: [1] }), { status: 200 })
    }) as typeof fetch)
    await qfGet('/chapters')
    expect(scopes[0]).toBe('content')
    expect(scopes[scopes.length - 1]).toBe('content.quran.read')
  })

  it('does not call the API without credentials', async () => {
    delete process.env.QF_CLIENT_ID
    const calls = mockApi(() => ({ body: {} }))
    await expect(versesInRange(1, 7, 20)).rejects.toThrow(/not configured/)
    expect(calls).toHaveLength(0)
  })

  it('turns tafsir HTML into plain paragraphs', async () => {
    mockApi(() => ({ body: { tafsir: { resource_name: 'Ibn Kathir', text: '<h2>Title</h2><p>One &amp; two</p><p><script>x</script>Three</p>' } } }))
    const t = await tafsirFor(262, 169)
    expect(t.key).toBe('2:255')
    expect(t.paragraphs).toEqual(['Title', 'One & two', 'xThree'])
    expect(tafsirParagraphs('<p>a</p><p>b</p>')).toEqual(['a', 'b'])
  })

  it('normalises audio URLs and translation text', () => {
    expect(audioUrl('//mirrors.quranicaudio.com/x.mp3')).toBe('https://mirrors.quranicaudio.com/x.mp3')
    expect(audioUrl(null)).toBeNull()
    expect(cleanTranslation('In the name<sup foot_note=2>2</sup> of &quot;Allah&quot;')).toBe('In the name of "Allah"')
  })
})

describe('scopeAllowsTafsir', () => {
  it('hides tafsir when the granted scope lacks it', () => {
    expect(scopeAllowsTafsir('content.quran.read content.audio.read')).toBe(false)
    expect(scopeAllowsTafsir('content.quran.read content.tafsir.read')).toBe(true)
    expect(scopeAllowsTafsir('content.quran.read content.audio.read content.tafsirs.read')).toBe(true)
    expect(scopeAllowsTafsir('content')).toBe(true)
    expect(scopeAllowsTafsir(null)).toBe(true)
  })
})
