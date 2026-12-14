import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { safePath } from '../lib/safepath'
import { login } from '../fns/auth.functions'
import { Button, ErrorText, Field, Input, useAction } from '../components/ui'
import { OnboardingLayout } from '../components/Onboarding'
import { getQuranIdStatus } from '../fns/quranid.functions'
import { QuranIdFirst } from '../components/QuranIdCard'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({ redirect: z.string().optional(), quranid: z.string().optional() }),
  loader: async () => (await getQuranIdStatus()).configured,
  component: Login,
})

/** Where to go after signing in: a same-site path only (see safePath), else My Quran. */
export const safeRedirect = (r?: string) => safePath(r, '/me')

function Login() {
  const { redirect, quranid } = Route.useSearch()
  const quranIdOn = Route.useLoaderData()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { pending, error, run } = useAction()
  return (
    <OnboardingLayout title="Welcome back" subtitle="Sign in to see your Ramadan or manage your masjid.">
      <QuranIdFirst enabled={quranIdOn} returnTo={safeRedirect(redirect)} notice={quranid} label="Sign in with Quran ID" emailLabel="Use email instead">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await run(() => login({ data: { email, password } }))) {
              await router.invalidate()
              router.history.push(safeRedirect(redirect))
            }
          }}
        >
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorText error={error} />
          <Button type="submit" disabled={pending} variant={quranIdOn ? 'secondary' : 'primary'} className="h-12 w-full text-base">
            {pending ? 'Signing in…' : quranIdOn ? 'Sign in with email' : 'Sign in'}
          </Button>
        </form>
      </QuranIdFirst>
        <p className="mt-6 text-center text-sm text-stone-600">
          New here? <Link to="/join" className="text-brand underline">Follow your masjid</Link> or{' '}
          <Link to="/setup" className="text-brand underline">register your masjid</Link>.
        </p>
    </OnboardingLayout>
  )
}
