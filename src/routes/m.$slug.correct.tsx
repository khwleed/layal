import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getMasjidView } from '../fns/masjid.functions'
import { submitInfoRequest } from '../fns/trust.functions'
import { Button, Card, ErrorText, Field, Input, Textarea, useAction } from '../components/ui'

export const Route = createFileRoute('/m/$slug/correct')({
  loader: ({ params }) => getMasjidView({ data: { slug: params.slug } }),
  head: () => ({ meta: [{ title: 'Suggest a correction · Taraweeh Tracker' }] }),
  component: Correct,
})

function Correct() {
  const { masjid } = Route.useLoaderData()
  const claim = masjid.listing === 'directory'
  const [kind, setKind] = useState<'correction' | 'claim'>(claim ? 'claim' : 'correction')
  const [form, setForm] = useState({ name: '', contact: '', role: '', message: '' })
  const [sent, setSent] = useState(false)
  const { pending, error, run } = useAction()
  return (
    <div className="mx-auto max-w-xl px-4 py-6 md:py-10">
      <Link to="/m/$slug" params={{ slug: masjid.slug }} className="text-sm font-medium text-brand">← {masjid.name}</Link>
      <h1 className="font-display mt-2 text-3xl">{kind === 'claim' ? 'Claim this masjid' : 'Suggest a correction'}</h1>
      <p className="mt-1 text-sm text-stone-600">
        Requests are reviewed by a person before anything changes. Your contact details are only seen by reviewers.
      </p>
      {sent ? (
        <Card className="mt-5">
          <p className="font-semibold">Thank you. We’ve received your request.</p>
          <p className="mt-1 text-sm text-stone-600">A reviewer will check it{kind === 'claim' ? ' with the masjid committee' : ''} before anything is updated.</p>
        </Card>
      ) : (
        <Card className="mt-5 space-y-4">
          <div className="flex gap-2" role="group" aria-label="Request type">
            {(['correction', 'claim'] as const).map((k) => (
              <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-10 rounded-xl px-4 text-sm font-semibold ${kind === k ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-700'}`}>
                {k === 'claim' ? 'I represent this masjid' : 'Something is wrong'}
              </button>
            ))}
          </div>
          <Field label="Your name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email or phone"><Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} /></Field>
          {kind === 'claim' && <Field label="Your role at the masjid" hint="For example: committee secretary, imam"><Input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></Field>}
          <Field label={kind === 'claim' ? 'Anything we should know' : 'What should change?'}>
            <Textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </Field>
          <ErrorText error={error} />
          <Button
            disabled={pending}
            onClick={() =>
              run(async () => {
                await submitInfoRequest({ data: { slug: masjid.slug, kind, ...form } })
                setSent(true)
              })
            }
          >
            Send request
          </Button>
        </Card>
      )}
    </div>
  )
}
