import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createMasjid } from '../fns/masjid.functions'
import { generatePlan, warnings } from '../lib/schedule'
import { PacePicker, type PaceValue } from '../components/admin/PacePicker'
import { SchedulePreview } from '../components/admin/SchedulePreview'
import { browserTz, defaultDetails, timezones, type Details } from '../components/admin/DetailsForm'
import { AccountFields, OnboardingLayout, emptyAccount, submitAccount, type AccountForm } from '../components/Onboarding'
import { ArrowLeftIcon, ArrowRightIcon } from '../components/icons'
import { Button, ErrorText, Field, Input, Select, cx, useAction } from '../components/ui'

export const Route = createFileRoute('/setup')({
  head: () => ({ meta: [{ title: 'Register your masjid · Taraweeh Tracker' }] }),
  component: Setup,
})

type StepId = 'masjid' | 'prayer' | 'dates' | 'pace' | 'account'
const LABELS: Record<StepId, string> = { masjid: 'Masjid', prayer: 'Taraweeh', dates: 'Dates', pace: 'Pace', account: 'Account' }

/** Guided set-up for a masjid admin. The account comes last, so nobody hits a sign-up wall first. */
function Setup() {
  const { viewer } = Route.useRouteContext()
  const router = useRouter()
  // Fix the step list on first render so signing in at the end doesn't reshuffle it.
  const [steps] = useState<StepId[]>(() => ['masjid', 'prayer', 'dates', 'pace', ...(viewer ? [] : ['account' as const])])
  const [i, setI] = useState(0)
  const [details, setDetails] = useState<Details>(defaultDetails)
  const [pace, setPace] = useState<PaceValue>({ preset: 'juz-30', snap: 'juz', finishNight: 29 })
  const [account, setAccount] = useState<AccountForm>(emptyAccount)
  const [signedIn, setSignedIn] = useState(!!viewer)
  const plan = useMemo(() => generatePlan({ ...pace, rakaat: details.rakaat }), [pace, details.rakaat])
  const { pending, error, run } = useAction()
  useEffect(() => setDetails((d) => ({ ...d, timezone: browserTz() })), [])

  const step = steps[i]
  const last = i === steps.length - 1
  const set = <K extends keyof Details>(k: K, v: Details[K]) => setDetails((d) => ({ ...d, [k]: v }))

  const finish = () =>
    run(async () => {
      if (!signedIn) {
        await submitAccount(account)
        setSignedIn(true) // if creating the masjid fails below, a retry won't try to sign up again
      }
      const { slug } = await createMasjid({
        data: { ...details, preset: pace.preset, snap: pace.snap, plan: plan.map((x) => ({ n: x.n, plannedEnd: x.plannedEnd })) },
      })
      await router.invalidate()
      await router.navigate({ to: '/admin/$slug', params: { slug }, search: { tab: 'info' } })
    })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (last) finish()
    else {
      setI(i + 1)
      window.scrollTo({ top: 0 })
    }
  }

  const copy: Record<StepId, { title: string; subtitle: ReactNode }> = {
    masjid: { title: 'Tell us about your masjid', subtitle: 'This is how worshippers will find you.' },
    prayer: { title: 'How do you pray Taraweeh?', subtitle: 'Followers see this on your page. You can change it for any night later.' },
    dates: { title: 'When does Ramadan start?', subtitle: 'Use your best estimate for now and update it once the moon is sighted.' },
    pace: { title: 'How will you complete the Quran?', subtitle: 'Pick a pace. Each night’s portion is worked out for you, and you can fine-tune any night later.' },
    account: { title: 'Last step: your admin account', subtitle: 'You’ll use this to update the schedule each night and invite your imams.' },
  }

  return (
    <form onSubmit={onSubmit}>
      <OnboardingLayout
        steps={steps.map((s) => LABELS[s])}
        step={i}
        eyebrow="Register your masjid"
        title={copy[step].title}
        subtitle={copy[step].subtitle}
        wide={step === 'pace'}
        footer={
          <>
            {i > 0 ? (
              <Button type="button" variant="ghost" onClick={() => setI(i - 1)}>
                <ArrowLeftIcon size={18} /> Back
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={pending} className="h-12 px-6 text-base">
              {last ? (pending ? 'Creating your page…' : 'Create masjid page') : 'Continue'}
              {!last && <ArrowRightIcon size={18} />}
            </Button>
          </>
        }
      >
        {step === 'masjid' && (
          <div className="space-y-4">
            <Field label="Masjid name">
              <Input required minLength={2} autoFocus value={details.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Masjid an-Noor" className="h-12 text-base" />
            </Field>
            <Field label="Town or city">
              <Input required value={details.city} onChange={(e) => set('city', e.target.value)} placeholder="e.g. Leicester" className="h-12 text-base" />
            </Field>
            <Field label="Address" hint="Optional">
              <Input value={details.address} onChange={(e) => set('address', e.target.value)} className="h-12 text-base" />
            </Field>
          </div>
        )}

        {step === 'prayer' && (
          <div className="space-y-6">
            <Field label="Rakaat of Taraweeh">
              <div className="grid grid-cols-3 gap-2">
                {[8, 20].map((r) => (
                  <Choice key={r} on={details.rakaat === r} onClick={() => set('rakaat', r)}>
                    <span className="text-2xl font-extrabold">{r}</span>
                    <span className="text-xs text-stone-500">rakaat</span>
                  </Choice>
                ))}
                <Input
                  type="number"
                  min={2}
                  max={40}
                  step={2}
                  aria-label="Other number of rakaat"
                  placeholder="Other"
                  value={[8, 20].includes(details.rakaat) ? '' : details.rakaat}
                  onChange={(e) => set('rakaat', Math.max(2, Math.min(40, Number(e.target.value) || 2)))}
                  className="h-full text-center text-lg"
                />
              </div>
            </Field>
            <Field label="Witr in congregation">
              <Select value={details.witr} onChange={(e) => set('witr', Number(e.target.value))} className="h-12">
                {[0, 1, 3, 5, 7, 9, 11].map((w) => <option key={w} value={w}>{w === 0 ? 'Not prayed in congregation' : `${w} rakaat`}</option>)}
              </Select>
            </Field>
            <Field label="Taraweeh time" hint="Shown to followers, e.g. “After Isha, 8:45pm”">
              <Input value={details.taraweehTime} onChange={(e) => set('taraweehTime', e.target.value)} className="h-12" />
            </Field>
          </div>
        )}

        {step === 'dates' && (
          <div className="space-y-4">
            <Field label="Date of the first Taraweeh" hint="The evening before the first fast.">
              <Input type="date" required value={details.firstNightDate} onChange={(e) => set('firstNightDate', e.target.value)} className="h-12 text-base" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ramadan year">
                <Input type="number" min={2024} max={2100} required value={details.ramadanYear} onChange={(e) => set('ramadanYear', Number(e.target.value))} className="h-12" />
              </Field>
              <Field label="Time zone">
                <Select value={details.timezone} onChange={(e) => set('timezone', e.target.value)} className="h-12">
                  {timezones().map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </Select>
              </Field>
            </div>
          </div>
        )}

        {step === 'pace' && (
          <div className="space-y-8">
            <PacePicker value={pace} onChange={setPace} rakaat={details.rakaat} />
            <div>
              <h2 className="mb-3 font-semibold">Your Ramadan at a glance</h2>
              {warnings(plan).map((w) => <p key={w} className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{w}</p>)}
              <SchedulePreview nights={plan} firstNightDate={details.firstNightDate} />
            </div>
          </div>
        )}

        {step === 'account' && <AccountFields value={account} onChange={setAccount} />}

        <div className="mt-6"><ErrorText error={error} /></div>
      </OnboardingLayout>
    </form>
  )
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'flex h-20 flex-col items-center justify-center rounded-2xl border transition',
        on ? 'border-2 border-emerald-600 bg-emerald-50' : 'border-stone-300 bg-surface hover:border-stone-400',
      )}
    >
      {children}
    </button>
  )
}
