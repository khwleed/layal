import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { signup } from '../fns/auth.functions'
import { Button, Card, ErrorText, Field, Input, useAction } from '../components/ui'
import { safeRedirect } from './login'

export const Route = createFileRoute('/signup')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  component: Signup,
})

function Signup() {
  const { redirect } = Route.useSearch()
  const router = useRouter()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const { pending, error, run } = useAction()
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <Card>
        <h1 className="text-xl font-semibold">Create an account</h1>
        <p className="mb-4 mt-1 text-sm text-stone-600">
          You only need an account to track the nights you attend, or to run a masjid’s page. Everything else is open to all.
        </p>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await run(() => signup({ data: form }))) {
              await router.invalidate()
              router.history.push(safeRedirect(redirect))
            }
          }}
        >
          <Field label="Name"><Input required autoComplete="name" value={form.name} onChange={set('name')} /></Field>
          <Field label="Email"><Input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Password" hint="At least 8 characters">
            <Input type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} />
          </Field>
          <ErrorText error={error} />
          <Button type="submit" disabled={pending} className="w-full">{pending ? 'Creating…' : 'Create account'}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-600">
          Already have an account? <Link to="/login" search={{ redirect }} className="text-brand underline">Sign in</Link>
        </p>
      </Card>
    </div>
  )
}
