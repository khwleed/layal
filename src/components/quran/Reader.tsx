// The Quran reader: verified text, translation, verse audio and tafsir from the Quran Foundation Content API.
// Verses load 50 at a time (no wall of text); a surah index jumps straight to any section of the range.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getQuranChunk, getReciters, getTafsir, type ReaderChunk, type ReaderVerse } from '../../fns/quran.functions'
import { savePortion } from '../../fns/me.functions'
import { fromAyahId, surahs, surahsInRange } from '../../lib/quran'
import { quranComUrl, reflectionsUrl } from '../../lib/durations'
import { BookmarkIcon, ChevronRightIcon, ExpandIcon, ExternalIcon, HeadphonesIcon, MinusIcon, PauseIcon, PlayIcon, PlusIcon, XIcon } from '../icons'
import { cx } from '../ui'

type Tr = 'en' | 'ur' | 'none'

/** Only one recitation plays at a time across the whole app. */
let activePlayer: { stop: () => void } | null = null
const TR_LABEL: Record<Tr, string> = { en: 'English', ur: 'اردو', none: 'Arabic only' }

function useStored<T extends string | number>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial)
  useEffect(() => {
    try {
      const s = localStorage.getItem(key)
      if (s !== null) setV((typeof initial === 'number' ? Number(s) : s) as T)
    } catch {}
  }, [key])
  return [
    v,
    (x: T) => {
      setV(x)
      try {
        localStorage.setItem(key, String(x))
      } catch {}
    },
  ]
}

export function Reader({ start, end, signedIn, label }: { start: number; end: number; signedIn: boolean; label: string }) {
  const [tr, setTr] = useStored<Tr>('tt-reader-tr', 'en')
  const [size, setSize] = useStored<number>('tt-reader-size', 30)
  const [rec, setRec] = useStored<number>('tt-reader-rec', 0)
  const [reciters, setReciters] = useState<{ id: number; name: string }[]>([])
  useEffect(() => {
    getReciters().then(setReciters).catch(() => setReciters([]))
  }, [])
  const [from, setFrom] = useState(start)
  const [verses, setVerses] = useState<ReaderVerse[]>([])
  const [meta, setMeta] = useState<Omit<ReaderChunk, 'verses'> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [focus, setFocus] = useState(false)
  const [tafsirFor, setTafsirFor] = useState<number | null>(null)
  const loadedTo = verses.length ? verses[verses.length - 1].id : from - 1
  const sections = useMemo(() => surahsInRange(start, end), [start, end])

  const req = useRef(0)
  const loadMore = useCallback(
    async (reset = false, at = from) => {
      if (loading && !reset) return
      const s = reset ? at : loadedTo + 1
      if (s > end) return
      const mine = reset ? ++req.current : req.current
      setLoading(true)
      setError(null)
      try {
        const chunk = await getQuranChunk({ data: { start: s, end: Math.min(end, s + 49), translation: tr, recitation: rec || undefined } })
        if (mine !== req.current) return
        const { verses: v, ...m } = chunk
        setMeta(m)
        setVerses((prev) => (reset ? v : [...prev, ...v]))
      } catch (e) {
        setError('Could not load the verses. Check your connection and try again.')
      } finally {
        setLoading(false)
      }
    },
    [from, loadedTo, end, tr, rec, loading],
  )

  // Reload from the current section when the range or translation changes.
  useEffect(() => {
    setVerses([])
    loadMore(true, from)
  }, [start, end, tr, rec, from])

  // Auto-load the next chunk when the end of the list comes into view.
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((es) => es[0].isIntersecting && !loading && loadedTo < end && verses.length > 0 && loadMore(), { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [loadMore, loading, loadedTo, end, verses.length])

  // ---- Audio: one player, verse by verse, continuing through the range.
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const self = useRef({ stop: () => {} })
  const [audioError, setAudioError] = useState<string | null>(null)
  const versesRef = useRef(verses)
  versesRef.current = verses
  const play = useCallback((id: number) => {
    const v = versesRef.current.find((x) => x.id === id)
    if (!v?.audioUrl) return
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.addEventListener('ended', () => {
        const cur = Number(audio.current?.dataset.id)
        const next = versesRef.current.find((x) => x.id === cur + 1)
        if (next?.audioUrl) play(next.id)
        else setPlaying(null)
      })
      audio.current.addEventListener('error', () => {
        setAudioError('The recitation audio could not be played. Check your connection.')
        setPlaying(null)
      })
    }
    setAudioError(null)
    if (activePlayer && activePlayer !== self.current) activePlayer.stop()
    activePlayer = self.current
    setPaused(false)
    audio.current.dataset.id = String(id)
    audio.current.src = v.audioUrl
    audio.current.play().catch(() => setPlaying(null))
    setPlaying(id)
    document.getElementById(`v-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])
  const stop = () => {
    audio.current?.pause()
    setPlaying(null)
    setPaused(false)
  }
  self.current.stop = stop
  const togglePause = () => {
    if (!audio.current) return
    if (paused) {
      audio.current.play().catch(() => {})
      setPaused(false)
    } else {
      audio.current.pause()
      setPaused(true)
    }
  }
  const step = (d: 1 | -1) => playing && versesRef.current.some((x) => x.id === playing + d && x.audioUrl) && play(playing + d)
  // Stop when the reciter changes: the loaded audio belongs to the previous one.
  useEffect(() => stop(), [rec])
  useEffect(() => () => audio.current?.pause(), [])

  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(false)
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [focus])

  const hasAudio = verses.some((v) => v.audioUrl)
  const live = meta?.source === 'quran-foundation'

  const body = (
    <div className={cx(focus && 'mx-auto max-w-3xl px-4 pb-24 md:px-8')}>
      {/* Toolbar */}
      <div className={cx('sticky z-20 -mx-1 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-surface/95 p-1.5 backdrop-blur', focus ? 'top-3' : 'top-16 md:top-3')}>
        <div className="flex rounded-xl bg-stone-100 p-0.5 text-sm" role="group" aria-label="Translation">
          {(['en', 'ur', 'none'] as const).map((l) => (
            <button
              key={l}
              onClick={() => setTr(l)}
              aria-pressed={tr === l}
              className={cx('h-9 rounded-lg px-3 font-medium transition', tr === l ? 'bg-surface text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800', l === 'ur' && 'urdu')}
            >
              {TR_LABEL[l]}
            </button>
          ))}
        </div>
        <div className="flex items-center rounded-xl bg-stone-100 p-0.5" role="group" aria-label="Arabic text size">
          <button className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-600 hover:bg-surface" onClick={() => setSize(Math.max(22, size - 4))} aria-label="Smaller Arabic text">
            <MinusIcon size={16} />
          </button>
          <span className="arabic w-8 text-center text-lg leading-none text-stone-700" aria-hidden="true">ع</span>
          <button className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-600 hover:bg-surface" onClick={() => setSize(Math.min(52, size + 4))} aria-label="Larger Arabic text">
            <PlusIcon size={16} />
          </button>
        </div>
        {hasAudio && (
          <button
            onClick={() => (playing ? togglePause() : play(verses[0].id))}
            className="flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            {playing && !paused ? <PauseIcon size={16} /> : <HeadphonesIcon size={18} />}
            {playing ? (paused ? 'Resume' : 'Pause') : 'Listen'}
          </button>
        )}
        {hasAudio && reciters.length > 1 && (
          <label className="flex items-center">
            <span className="sr-only">Reciter</span>
            <select
              value={rec || meta?.recitationId || ''}
              onChange={(e) => setRec(Number(e.target.value))}
              className="h-10 max-w-[13rem] truncate rounded-xl border border-stone-200 bg-surface px-2 text-sm text-stone-700"
            >
              {reciters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          onClick={() => setFocus(!focus)}
          className="ml-auto flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-stone-700 hover:bg-stone-100"
          aria-pressed={focus}
        >
          {focus ? <XIcon size={18} /> : <ExpandIcon size={18} />}
          {focus ? 'Exit focus' : 'Focus mode'}
        </button>
      </div>

      {/* Surah index for verse-level navigation */}
      {sections.length > 1 && (
        <nav aria-label="Surahs in this portion" className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {sections.map((c) => {
            const id = c.surah.start + c.from - 1
            return (
              <button
                key={c.surah.n}
                onClick={() => {
                  stop()
                  setFrom(id)
                }}
                className={cx(
                  'shrink-0 rounded-xl border px-3 py-1.5 text-left text-xs transition',
                  from === id ? 'border-emerald-500 bg-emerald-50 text-brand-strong' : 'border-stone-200 text-stone-600 hover:border-stone-300',
                )}
              >
                <span className="block font-semibold">{c.surah.translit}</span>
                <span className="block opacity-75">{c.from === c.to ? c.from : `${c.from}–${c.to}`}</span>
              </button>
            )
          })}
        </nav>
      )}

      {meta?.notice && (
        <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {meta.notice}
        </p>
      )}
      {audioError && <p className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{audioError}</p>}

      <div className="mt-5 divide-y divide-stone-200/80">
        {from > start && (
          <button className="w-full py-3 text-sm font-medium text-brand" onClick={() => setFrom(start)}>
            ↑ Start from the beginning of {label}
          </button>
        )}
        {verses.map((v) => {
          const ref = fromAyahId(v.id)
          const s = surahs[ref.surah - 1]
          return (
            <article key={v.id} id={`v-${v.id}`} className={cx('scroll-mt-32 py-6 transition-colors', playing === v.id && 'bg-gold-soft/55 -mx-3 rounded-2xl px-4 ring-1 ring-gold/30')}>
              {ref.ayah === 1 && (
                <header className="mb-6 flex flex-col items-center gap-1 rounded-2xl border border-gold/25 bg-surface py-5 shadow-sm">
                  <span className="arabic text-3xl leading-tight text-stone-900">{s.name}</span>
                  <span className="text-xs font-medium tracking-wide text-stone-500">
                    {s.n}. {s.translit} · {s.meaning} · {s.ayahs} ayat
                  </span>
                </header>
              )}
              <div className="mb-3 flex flex-wrap items-center gap-1 text-stone-500">
                <span className="mr-1 rounded-lg bg-stone-100 px-2 py-0.5 font-mono text-xs font-medium text-stone-600">{v.key}</span>
                {v.audioUrl && (
                  <IconBtn label={playing === v.id ? 'Pause' : `Play ${v.key}`} onClick={() => (playing === v.id ? stop() : play(v.id))}>
                    {playing === v.id ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                  </IconBtn>
                )}
                {live && meta?.tafsirAvailable && (
                  <button onClick={() => setTafsirFor(v.id)} className="h-8 rounded-lg px-2 text-xs font-semibold hover:bg-stone-100 hover:text-stone-800">
                    Tafsir
                  </button>
                )}
                {signedIn && <SaveBtn id={v.id} />}
                <a href={quranComUrl(ref.surah, ref.ayah)} target="_blank" rel="noreferrer" className="ml-auto flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium hover:bg-stone-100 hover:text-stone-800">
                  Quran.com <ExternalIcon size={12} />
                </a>
                <a href={reflectionsUrl(v.key)} target="_blank" rel="noreferrer" className="hidden h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium hover:bg-stone-100 hover:text-stone-800 sm:flex">
                  Reflections <ExternalIcon size={12} />
                </a>
              </div>
              <p className="arabic quran-text text-stone-900" style={{ fontSize: size }} lang="ar">
                {v.arabic}
                <span className="ayah-mark" aria-label={`Ayah ${ref.ayah}`}>
                  {ref.ayah.toLocaleString('ar-EG')}
                </span>
              </p>
              {v.translation && (
                <p className={cx('mt-4 max-w-prose text-stone-700', tr === 'ur' ? 'urdu text-right text-lg' : 'text-[15.5px] leading-relaxed')} dir={tr === 'ur' ? 'rtl' : 'ltr'} lang={tr === 'ur' ? 'ur' : 'en'}>
                  {v.translation}
                </p>
              )}
            </article>
          )
        })}
      </div>
      <div ref={sentinel} />
      {error && (
        <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}{' '}
          <button className="font-semibold underline" onClick={() => loadMore(verses.length === 0)}>
            Try again
          </button>
        </div>
      )}
      {loading && <VerseSkeleton />}
      {!loading && loadedTo < end && verses.length > 0 && (
        <button className="mt-4 h-11 w-full rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50" onClick={() => loadMore()}>
          Load more verses
        </button>
      )}
      {meta && <Attribution meta={meta} />}
    </div>
  )

  return (
    <>
      {focus ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-page pt-2" role="dialog" aria-modal="true" aria-label={`Focus mode: ${label}`}>
          {body}
        </div>
      ) : (
        body
      )}
      {tafsirFor !== null && <TafsirDrawer id={tafsirFor} lang={tr === 'ur' ? 'ur' : 'en'} onClose={() => setTafsirFor(null)} />}
      {playing !== null && (
        <div
          role="region"
          aria-label="Recitation player"
          className="fixed inset-x-3 bottom-[5.5rem] z-[55] mx-auto max-w-xl rounded-2xl border border-stone-200 bg-surface/95 p-2 shadow-2xl backdrop-blur md:bottom-5"
        >
          <div className="flex items-center gap-2">
            <button onClick={() => step(-1)} aria-label="Previous verse" className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
              <ChevronRightIcon size={18} className="rotate-180" />
            </button>
            <button onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'} className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-700 text-white hover:bg-emerald-800">
              {paused ? <PlayIcon size={18} /> : <PauseIcon size={18} />}
            </button>
            <button onClick={() => step(1)} aria-label="Next verse" className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
              <ChevronRightIcon size={18} />
            </button>
            <div className="min-w-0 flex-1 px-1">
              <div className="truncate text-sm font-semibold">
                {surahs[fromAyahId(playing).surah - 1].translit} {fromAyahId(playing).surah}:{fromAyahId(playing).ayah}
              </div>
              <div className="truncate text-xs text-stone-500">{meta?.recitationName ?? 'Recitation'} · Quran Foundation</div>
            </div>
            <button onClick={stop} aria-label="Stop recitation" className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100">
              <XIcon size={18} />
            </button>
          </div>
          <div className="mx-1 mt-1.5 h-1 overflow-hidden rounded-full bg-stone-200" aria-hidden>
            <div className="h-full rounded-full bg-gold transition-all duration-500" style={{ width: `${Math.round(((playing - start + 1) / (end - start + 1)) * 100)}%` }} />
          </div>
        </div>
      )}
    </>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-stone-100 hover:text-stone-800">
      {children}
    </button>
  )
}

function SaveBtn({ id }: { id: number }) {
  const [saved, setSaved] = useState(false)
  const r = fromAyahId(id)
  return (
    <button
      onClick={async () => {
        await savePortion({ data: { start: id, end: id, label: `${surahs[r.surah - 1].translit} ${r.ayah}` } })
        setSaved(true)
      }}
      aria-label={`Bookmark ${r.surah}:${r.ayah}`}
      title="Bookmark (saved in this app)"
      className={cx('flex h-8 w-8 items-center justify-center rounded-lg hover:bg-stone-100', saved && 'text-gold')}
    >
      <BookmarkIcon size={15} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}

function VerseSkeleton() {
  return (
    <div className="mt-4 space-y-6" aria-label="Loading verses">
      {[0, 1, 2].map((i) => (
        <div key={i} className="animate-pulse space-y-3">
          <div className="ml-auto h-7 w-4/5 rounded-lg bg-stone-100" />
          <div className="ml-auto h-7 w-3/5 rounded-lg bg-stone-100" />
          <div className="h-4 w-2/3 rounded bg-stone-100" />
        </div>
      ))}
    </div>
  )
}

function Attribution({ meta }: { meta: Omit<ReaderChunk, 'verses'> }) {
  if (meta.source === 'fallback')
    return (
      <p className="mt-6 text-xs text-stone-500">
        Offline fallback: Arabic (Uthmani) text from the Noble Qur’an Encyclopedia via quran-json (CC BY-SA 4.0). Translations, audio and tafsir appear once
        the Quran Foundation connection is available.
      </p>
    )
  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-brand-strong">Quran Foundation</span>
      Arabic text{meta.translationName ? `, ${meta.translationName} translation` : ''}
      {meta.recitationName ? ` and recitation by ${meta.recitationName}` : ' and recitation audio'} from the{' '}
      <a href="https://api-docs.quran.foundation/" className="underline" target="_blank" rel="noreferrer">
        Quran Foundation Content API
      </a>
      .
    </p>
  )
}

function TafsirDrawer({ id, lang, onClose }: { id: number; lang: 'en' | 'ur'; onClose: () => void }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof getTafsir>> | null>(null)
  const r = fromAyahId(id)
  useEffect(() => {
    let live = true
    setState(null)
    getTafsir({ data: { id, lang } })
      .then((s) => live && setState(s))
      .catch(() => live && setState({ ok: false, error: 'Could not load tafsir: network error' } as Awaited<ReturnType<typeof getTafsir>>))
    return () => {
      live = false
    }
  }, [id, lang])
  const [shown, setShown] = useState(12)
  useEffect(() => setShown(12), [id, lang])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-end bg-black/40 md:items-stretch" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Tafsir of ${r.surah}:${r.ayah}`}
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 shadow-2xl md:max-h-none md:w-[28rem] md:rounded-none md:rounded-l-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold tracking-widest text-stone-500 uppercase">Tafsir · {r.surah}:{r.ayah}</div>
            <h3 className="mt-1 text-lg font-bold">{state?.ok ? (state.tafsir.name ?? 'Tafsir') : surahs[r.surah - 1].translit}</h3>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-stone-100">
            <XIcon size={20} />
          </button>
        </div>
        {!state ? (
          <div className="mt-4 animate-pulse space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-4 rounded bg-stone-100" />)}</div>
        ) : !state.ok ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{state.error}</p>
        ) : state.tafsir.paragraphs.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">This tafsir has no separate commentary on this verse; it is usually explained together with nearby verses.</p>
        ) : (
          <div className={cx('mt-4 space-y-3 text-[15px] leading-7 text-stone-800', lang === 'ur' && 'urdu text-right')} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
            {state.tafsir.paragraphs.slice(0, shown).map((p, i) => <p key={i}>{p}</p>)}
            {state.tafsir.paragraphs.length > shown && (
              <button
                onClick={() => setShown((n) => n + 20)}
                className="mt-2 rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium hover:bg-stone-100"
                dir="ltr"
              >
                Show more ({state.tafsir.paragraphs.length - shown} paragraphs left)
              </button>
            )}
          </div>
        )}
        <p className="mt-6 border-t border-stone-200 pt-3 text-xs text-stone-500">Source: Quran Foundation Content API. Shown as published, without changes.</p>
      </aside>
    </div>
  )
}
