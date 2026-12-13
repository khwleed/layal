import { createFileRoute, redirect, useRouter, Link } from '@tanstack/react-router'
import { getReviewQueue, resolveRequest, setVerification } from '../fns/trust.functions'
import { Card } from '../components/ui'

export const Route = createFileRoute('/review')({
  beforeLoad: ({ context }) => {
    if (!context.viewer?.siteAdmin) throw redirect({ to: '/discover' })
  },
  loader: () => getReviewQueue(),
  head: () => ({ meta: [{ title: 'Review queue · Taraweeh Tracker' }] }),
  component: Review,
})

function Review() {
  const q = Route.useLoaderData()
  const router = useRouter()
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8 md:py-10">
      <h1 className="font-display text-3xl">Review queue</h1>
      <Card>
        <h2 className="font-semibold">Requests</h2>
        {q.requests.length === 0 && <p className="mt-2 text-sm text-stone-500">No requests.</p>}
        <ul className="mt-2 divide-y divide-stone-100">
          {q.requests.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{r.kind} · {r.masjidName ?? 'New listing'}</span>
                <span className="text-xs text-stone-500">{r.status} · {r.createdAt}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{r.message}</p>
              <p className="mt-1 text-xs text-stone-500">{r.name}{r.role ? ` (${r.role})` : ''} · {r.contact}</p>
              <div className="mt-2 flex gap-2">
                {(['resolved', 'rejected'] as const).map((s) => (
                  <button key={s} onClick={async () => (await resolveRequest({ data: { id: r.id, status: s } }), router.invalidate())} className="h-8 rounded-lg border border-stone-200 px-3 text-xs font-semibold">
                    Mark {s}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="font-semibold">Profiles awaiting verification</h2>
        <ul className="mt-2 divide-y divide-stone-100">
          {q.unverified.map((m) => (
            <li key={m.slug} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <Link to="/m/$slug" params={{ slug: m.slug }} className="font-medium hover:text-brand">{m.name}</Link>
              <span className="flex items-center gap-2">
                <span className="text-xs text-stone-500">{m.verification}{m.listing === 'directory' ? ' · directory' : ''}</span>
                <button onClick={async () => (await setVerification({ data: { slug: m.slug, verification: 'verified' } }), router.invalidate())} className="h-8 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white">
                  Verify
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
