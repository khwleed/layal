import { Link, createFileRoute } from '@tanstack/react-router'
import { getMyMasjids } from '../fns/masjid.functions'
import { Badge, Button, Card } from '../components/ui'

export const Route = createFileRoute('/admin/')({
  loader: ({ context }) => (context.viewer ? getMyMasjids() : Promise.resolve(null)),
  head: () => ({ meta: [{ title: 'Masjid admin · Taraweeh Tracker' }] }),
  component: AdminHome,
})

function AdminHome() {
  const masjids = Route.useLoaderData()
  if (!masjids)
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <h1 className="text-xl font-semibold">Run your masjid’s Taraweeh page</h1>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-stone-700">
            <li>Choose how you’ll complete the Quran this Ramadan — one juz a night, finish on the 27th, one ruku per rakat, or your own plan.</li>
            <li>Update each night in seconds; the schedule adjusts if the imam reads more or less.</li>
            <li>Imams can add their own notes to each night.</li>
            <li>Share one link or QR code with your community — they don’t need an account to follow along.</li>
          </ul>
          <div className="mt-5 flex gap-2">
            <Link to="/setup"><Button>Register your masjid</Button></Link>
            <Link to="/login" search={{ redirect: '/admin' }}><Button variant="secondary">Sign in</Button></Link>
          </div>
        </Card>
      </div>
    )
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your masajid</h1>
        <Link to="/setup"><Button>+ Register a masjid</Button></Link>
      </div>
      {masjids.length === 0 && <Card><p className="text-stone-600">You don’t manage any masajid yet. Set one up to get started.</p></Card>}
      {masjids.map((m) => (
        <Link key={m.slug} to="/admin/$slug" params={{ slug: m.slug }} className="block">
          <Card className="flex items-center justify-between transition hover:border-emerald-500">
            <div>
              <div className="font-semibold">{m.name}</div>
              <div className="text-sm text-stone-500">{m.city || '—'} · Ramadan {m.ramadanYear}</div>
            </div>
            <Badge tone={m.role === 'admin' ? 'emerald' : 'sky'}>{m.role}</Badge>
          </Card>
        </Link>
      ))}
    </div>
  )
}
