import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { signup } from '../fns/auth.functions'
import { Button, ErrorText, Field, Input, useAction } from '../components/ui'
import { OnboardingLayout } from '../components/Onboarding'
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
    <OnboardingLayout title="Create an account" subtitle="Track the nights you attend, or run your masjid’s page.">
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
          <Button type="submit" disabled={pending} className="h-12 w-full text-base">{pending ? 'Creating…' : 'Create account'}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-stone-600">
          Already have an account? <Link to="/login" search={{ redirect }} className="text-brand underline">Sign in</Link>
        </p>
    </OnboardingLayout>
  )
}
