import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { searchMasjids, setFollow } from '../fns/masjid.functions'
import type { MasjidSummary } from '../lib/types'
import { MasjidPicker } from '../components/MasjidPicker'
import { AccountFields, OnboardingLayout, emptyAccount, submitAccount, type AccountForm } from '../components/Onboarding'
import { ArrowLeftIcon, ArrowRightIcon } from '../components/icons'
import { Button, ErrorText, useAction } from '../components/ui'

/** `?masjid=<slug>` preselects a masjid, e.g. from a masjid's own page or QR code. */
export const Route = createFileRoute('/join')({
  validateSearch: z.object({ masjid: z.string().optional() }),
  loader: () => searchMasjids({ data: { q: '' } }),
  head: () => ({ meta: [{ title: 'Follow your masjid · Taraweeh Tracker' }] }),
  component: Join,
})

/** Worshipper onboarding: pick the masajid you pray at, then make an account, then land in the app. */
function Join() {
  const all = Route.useLoaderData()
  const { masjid: preselect } = Route.useSearch()
  const { viewer } = Route.useRouteContext()
  const router = useRouter()
  const [steps] = useState(() => ['Your masjid', ...(viewer ? [] : ['Your account'])])
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<MasjidSummary[]>(() => all.filter((m) => m.slug === preselect))
  const [account, setAccount] = useState<AccountForm>(emptyAccount)
  const [signedIn, setSignedIn] = useState(!!viewer)
  const { pending, error, setError, run } = useAction()
  const last = i === steps.length - 1

  const toggle = (m: MasjidSummary) =>
    setPicked((p) => (p.some((x) => x.slug === m.slug) ? p.filter((x) => x.slug !== m.slug) : [...p, m]))

  const finish = () =>
    run(async () => {
      if (!signedIn) {
        await submitAccount(account)
        setSignedIn(true)
      }
      for (const m of picked) await setFollow({ data: { slug: m.slug, follow: true } })
      await router.invalidate()
      await router.navigate({ to: '/m/$slug', params: { slug: picked[0].slug } })
    })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (picked.length === 0) return setError('Choose at least one masjid to follow.')
    setError(null)
    if (last) finish()
    else setI(i + 1)
  }

  const names = picked.map((m) => m.name)
  const pickedLabel = names.length <= 2 ? names.join(' and ') : `${names[0]} and ${names.length - 1} more`

  return (
    <form onSubmit={onSubmit}>
      <OnboardingLayout
        steps={steps.length > 1 ? steps : undefined}
        step={i}
        eyebrow="Follow your masjid"
        title={i === 0 ? 'Where do you pray Taraweeh?' : 'Save your Ramadan'}
        subtitle={
          i === 0
            ? 'Search for your masjid. You can follow more than one.'
            : `Create a free account to follow ${pickedLabel}, tick off the nights you attend and catch up on the ones you miss.`
        }
        footer={
          <>
            {i > 0 ? (
              <Button type="button" variant="ghost" onClick={() => setI(i - 1)}>
                <ArrowLeftIcon size={18} /> Back
              </Button>
            ) : (
              <span className="text-sm text-stone-500">{picked.length ? `${picked.length} selected` : 'None selected'}</span>
            )}
            <Button type="submit" disabled={pending || picked.length === 0} className="h-12 px-6 text-base">
              {last ? (pending ? 'Setting up…' : 'Start following') : 'Continue'}
              <ArrowRightIcon size={18} />
            </Button>
          </>
        }
      >
        {i === 0 ? (
          <MasjidPicker initial={all} selected={picked.map((m) => m.slug)} onToggle={toggle} />
        ) : (
          <AccountFields value={account} onChange={setAccount} />
        )}
        <div className="mt-6"><ErrorText error={error} /></div>
      </OnboardingLayout>
    </form>
  )
}
