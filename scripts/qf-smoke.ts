// Live check of the Quran Foundation integration, using the app's own server code.
// Run: node --env-file=.env.local --import tsx scripts/qf-smoke.ts   (needs QF_CLIENT_ID, QF_CLIENT_SECRET, QF_ENV)
// Prints evidence only; never prints credentials or tokens.
export {}
process.env.DATABASE_PATH ??= 'data/qf-smoke.db'
const qf = await import('../src/server/qf.server')
const { toAyahId } = await import('../src/lib/quran')

const out: Record<string, unknown> = { env: qf.qfConfig().env, configured: qf.qfConfigured() }
const step = async (name: string, fn: () => Promise<unknown>) => {
  try {
    out[name] = await fn()
  } catch (e) {
    out[name] = { error: (e as Error).message }
  }
}
await step('ping', () => qf.ping())
await step('maryam_1_5_en', async () => {
  const p = await qf.versesInRange(toAyahId(19, 1), toAyahId(19, 5), qf.TRANSLATIONS.en)
  return { keys: p.verses.map((v) => v.key), translation: p.translationName, firstArabic: p.verses[0].arabic.slice(0, 40), firstTranslation: p.verses[0].translation?.slice(0, 60), audio: p.verses[0].audioUrl }
})
await step('boundary_1_6_to_2_3_ur', async () => {
  const p = await qf.versesInRange(toAyahId(1, 6), toAyahId(2, 3), qf.TRANSLATIONS.ur)
  return { keys: p.verses.map((v) => v.key), translation: p.translationName, hasText: p.verses.every((v) => !!v.translation) }
})
await step('last_ayat_113_1_to_114_6', async () => {
  const p = await qf.versesInRange(toAyahId(113, 1), toAyahId(114, 6), null)
  return { count: p.verses.length, last: p.verses.at(-1)?.key }
})
await step('tafsir_2_255', async () => {
  const t = await qf.tafsirFor(toAyahId(2, 255), qf.TAFSIRS.en)
  return { name: t.name, paragraphs: t.paragraphs.length }
})
out.scope = qf.status.scope
out.cache = qf.cacheStats()
console.log(JSON.stringify(out, null, 2))
