import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { login } from '../fns/auth.functions'
import { Button, Card, ErrorText, Field, Input, useAction } from '../components/ui'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  component: Login,
})

export function safeRedirect(r?: string) {
  return r && r.startsWith('/') && !r.startsWith('//') ? r : '/me'
}

function Login() {
  const { redirect } = Route.useSearch()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { pending, error, run } = useAction()
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <Card>
        <h1 className="mb-4 text-xl font-semibold">Sign in</h1>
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
          <Button type="submit" disabled={pending} className="w-full">{pending ? 'Signing in…' : 'Sign in'}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-600">
          New here? <Link to="/signup" search={{ redirect }} className="text-brand underline">Create an account</Link>
        </p>
      </Card>
    </div>
  )
}
