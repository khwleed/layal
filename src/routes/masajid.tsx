import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { searchMasjids } from '../fns/masjid.functions'
import { Button, Card, Input } from '../components/ui'
import { MasjidInitial } from '../components/MasjidPicker'

/** In-app directory: search every masjid on Taraweeh Tracker. */
export const Route = createFileRoute('/masajid')({
  validateSearch: z.object({ q: z.string().optional() }),
  loaderDeps: ({ search }) => ({ q: search.q ?? '' }),
  loader: ({ deps }) => searchMasjids({ data: { q: deps.q } }),
  head: () => ({ meta: [{ title: 'Masajid · Taraweeh Tracker' }] }),
  component: Masajid,
})

function Masajid() {
  const results = Route.useLoaderData()
  const { q = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/masajid' })
  const [text, setText] = useState(q)
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <div className="text-xs font-semibold tracking-widest text-amber-700 uppercase">Masajid</div>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Find a masjid</h1>
      <form
        className="mt-5 flex max-w-lg gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          navigate({ search: { q: text || undefined } })
        }}
      >
        <Input className="h-12 text-base" placeholder="Masjid name or city" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search masajid" />
        <Button type="submit" className="h-12 px-5">Search</Button>
      </form>

      <section className="mt-8">
        {q && <h2 className="mb-3 text-lg font-semibold">Results for “{q}”</h2>}
        {results.length === 0 ? (
          <p className="text-stone-500">No masajid found{q ? '. Try another name or city' : ' yet'}.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((m) => (
              <Link key={m.slug} to="/m/$slug" params={{ slug: m.slug }}>
                <Card className="flex h-full items-center gap-3 transition hover:border-emerald-500">
                  <MasjidInitial name={m.name} />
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
    </div>
  )
}
