import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { searchMasjids } from '../fns/masjid.functions'
import { Button, Card, Input } from '../components/ui'

export const Route = createFileRoute('/')({
  validateSearch: z.object({ q: z.string().optional() }),
  loaderDeps: ({ search }) => ({ q: search.q ?? '' }),
  loader: ({ deps }) => searchMasjids({ data: { q: deps.q } }),
  component: Home,
})

function Home() {
  const results = Route.useLoaderData()
  const { q = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
  const [text, setText] = useState(q)
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <section className="rounded-3xl bg-hero px-5 py-8 text-center text-hero-ink md:px-10 md:py-14">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">Follow the Quran through Taraweeh</h1>
        <p className="mx-auto mt-3 max-w-xl text-hero-soft">Tonight’s portion, the month’s progress and the text to read along. No sign-up.</p>
        <form
          className="mx-auto mt-6 flex max-w-lg gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            navigate({ search: { q: text || undefined } })
          }}
        >
          <Input className="h-12 !bg-surface text-base text-stone-900" placeholder="Masjid name or city" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search masajid" />
          <Button type="submit" className="h-12 !bg-gold px-5 !text-on-gold">Search</Button>
        </form>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-lg font-semibold">{q ? `Results for “${q}”` : 'Masajid'}</h2>
        {results.length === 0 ? (
          <p className="text-stone-500">No masajid found{q ? ' — try another name or city' : ' yet'}.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((m) => (
              <Link key={m.slug} to="/m/$slug" params={{ slug: m.slug }}>
                <Card className="flex h-full items-center gap-3 transition hover:border-emerald-500">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg font-bold text-brand-strong">
                    {m.name.replace(/^(masjid|the)\s+/i, '').replace(/^a[a-z]-/i, '').charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{m.name}</span>
                    <span className="block text-sm text-stone-500">{m.city || '—'} · Ramadan {m.ramadanYear}</span>
                  </span>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-12 grid gap-4 sm:grid-cols-2">
        <Card>
          <h3 className="font-semibold">For people at the masjid</h3>
          <p className="mt-1 text-sm text-stone-600">
            Open your masjid’s page to see tonight’s portion, read along in Arabic with a translation, and catch up on nights
            you missed. Create a free account if you’d like to track the nights you attend.
          </p>
        </Card>
        <Card>
          <h3 className="font-semibold">For masajid</h3>
          <p className="mt-1 text-sm text-stone-600">
            Choose a pace — one juz a night, finish on the 27th, one ruku per rakat and more — then update each night in a tap.
            The schedule adjusts if the imam reads more or less.
          </p>
          <Link to="/admin/new" className="mt-3 inline-block text-sm font-medium text-brand underline">Set up your masjid →</Link>
        </Card>
      </section>
    </div>
  )
}
