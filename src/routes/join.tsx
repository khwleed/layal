import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { followMasjids, searchMasjids } from '../fns/masjid.functions'
import type { MasjidSummary } from '../lib/types'
import { MasjidPicker } from '../components/MasjidPicker'
import { OnboardingLayout } from '../components/Onboarding'
import { ArrowRightIcon } from '../components/icons'
import { Button, ErrorText, useAction } from '../components/ui'

/** `?masjid=<slug>` preselects a masjid, e.g. from a masjid's own page or QR code. */
export const Route = createFileRoute('/join')({
  validateSearch: z.object({ masjid: z.string().optional() }),
  loader: () => searchMasjids({ data: { q: '' } }),
  head: () => ({ meta: [{ title: 'Follow your masjid · Taraweeh Tracker' }] }),
  component: Join,
})

/**
 * Worshipper onboarding: pick the masajid you pray at and go straight in. No account needed;
 * without one, the follows are remembered in a cookie and move into an account if one is made later.
 */
function Join() {
  const all = Route.useLoaderData()
  const { masjid: preselect } = Route.useSearch()
  const router = useRouter()
  const [picked, setPicked] = useState<MasjidSummary[]>(() => all.filter((m) => m.slug === preselect))
  const { pending, error, run } = useAction()

  const toggle = (m: MasjidSummary) =>
    setPicked((p) => (p.some((x) => x.slug === m.slug) ? p.filter((x) => x.slug !== m.slug) : [...p, m]))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!picked.length) return
    run(async () => {
      await followMasjids({ data: { slugs: picked.map((m) => m.slug) } })
      await router.invalidate()
      // The last, optional onboarding step. /connect passes straight on if Quran ID is off or already connected.
      await router.navigate({ to: '/connect', search: { next: `/m/${picked[0].slug}` } })
    })
  }

  return (
    <form onSubmit={onSubmit}>
      <OnboardingLayout
        eyebrow="Follow your masjid"
        title="Where do you pray Taraweeh?"
        subtitle="Search for your masjid. You can follow more than one."
        footer={
          <>
            <span className="text-sm text-stone-500">{picked.length ? `${picked.length} selected` : 'None selected'}</span>
            <Button type="submit" disabled={pending || picked.length === 0} className="h-12 px-6 text-base">
              {pending ? 'Opening…' : 'Start following'}
              <ArrowRightIcon size={18} />
            </Button>
          </>
        }
      >
        <MasjidPicker initial={all} selected={picked.map((m) => m.slug)} onToggle={toggle} />
        <div className="mt-6"><ErrorText error={error} /></div>
      </OnboardingLayout>
    </form>
  )
}
