import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { getQuranIdStatus } from '../fns/quranid.functions'
import { OnboardingLayout } from '../components/Onboarding'
import { HowQuranIdWorks, QuranIdButton, QuranIdNotice } from '../components/QuranIdCard'
import { safeRedirect } from './login'

/**
 * The last, optional step of onboarding. Reached after following a masjid or creating an account; "Maybe later"
 * always goes straight on. Nothing in the app is locked behind it.
 */
export const Route = createFileRoute('/connect')({
  validateSearch: z.object({ next: z.string().optional(), quranid: z.string().optional() }),
  loaderDeps: ({ search }) => ({ next: search.next }),
  loader: async ({ deps }) => {
    const status = await getQuranIdStatus()
    // Nothing to offer when Quran ID is off, or the person already has it: carry straight on.
    if (!status.configured || status.connected) throw redirect({ to: safeRedirect(deps.next) })
    return status
  },
  head: () => ({ meta: [{ title: 'Keep your progress · Taraweeh Tracker' }] }),
  component: Connect,
})

function Connect() {
  const status = Route.useLoaderData()
  const { next, quranid } = Route.useSearch()
  const to = safeRedirect(next)
  return (
    <OnboardingLayout
      eyebrow="One more thing, if you like"
      title="Keep your progress with Quran ID"
      subtitle="Your Quran.com account can hold your place in the Quran, so it follows you between apps and devices."
      footer={
        <>
          <span className="text-sm text-stone-500">Takes about 30 seconds</span>
          <Link to={to} className="inline-flex h-12 items-center rounded-xl px-5 text-base font-semibold text-stone-700 hover:bg-stone-100">
            Maybe later
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <QuranIdNotice code={quranid} />
        <ul className="space-y-2 text-stone-700">
          <li>• Your latest reading position is saved to your Quran ID.</li>
          <li>• No new password to remember: Quran ID signs you in.</li>
          <li>• Optional. Taraweeh Tracker works fully without it, and you can disconnect any time.</li>
        </ul>
        <QuranIdButton returnTo={to} className="w-full" />
        <HowQuranIdWorks status={status} />
      </div>
    </OnboardingLayout>
  )
}
