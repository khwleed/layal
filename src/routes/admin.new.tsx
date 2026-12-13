import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { createMasjid } from '../fns/masjid.functions'
import { generatePlan, warnings } from '../lib/schedule'
import { PacePicker, type PaceValue } from '../components/admin/PacePicker'
import { SchedulePreview } from '../components/admin/SchedulePreview'
import { DetailsForm, browserTz, defaultDetails, type Details } from '../components/admin/DetailsForm'
import { Button, Card, ErrorText, useAction } from '../components/ui'

export const Route = createFileRoute('/admin/new')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/login', search: { redirect: '/admin/new' } })
  },
  head: () => ({ meta: [{ title: 'Set up a masjid · Taraweeh Tracker' }] }),
  component: NewMasjid,
})

function NewMasjid() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2>(1)
  const [details, setDetails] = useState<Details>(defaultDetails)
  const [pace, setPace] = useState<PaceValue>({ preset: 'juz-30', snap: 'juz', finishNight: 29 })
  const plan = useMemo(() => generatePlan({ ...pace, rakaat: details.rakaat }), [pace, details.rakaat])
  const warn = warnings(plan)
  const { pending, error, run } = useAction()
  useEffect(() => setDetails((d) => ({ ...d, timezone: browserTz() })), [])

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Set up your masjid</h1>
        <p className="text-stone-600">Step {step} of 2 — {step === 1 ? 'masjid details' : 'choose your pace'}</p>
      </div>
      {step === 1 ? (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setStep(2)
            }}
          >
            <DetailsForm value={details} onChange={setDetails} />
            <div className="mt-6 flex justify-end"><Button type="submit">Next: choose a pace →</Button></div>
          </form>
        </Card>
      ) : (
        <>
          <Card>
            <h2 className="mb-3 font-semibold">How will you complete the Quran?</h2>
            <PacePicker value={pace} onChange={setPace} rakaat={details.rakaat} />
          </Card>
          <Card>
            <h2 className="mb-1 font-semibold">Preview</h2>
            <p className="mb-3 text-sm text-stone-600">You can fine-tune any night after creating the masjid.</p>
            {warn.map((w) => <p key={w} className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{w}</p>)}
            <SchedulePreview nights={plan} firstNightDate={details.firstNightDate} />
          </Card>
          <ErrorText error={error} />
          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep(1)}>← Back</Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const { slug } = await createMasjid({
                    data: { ...details, preset: pace.preset, snap: pace.snap, plan: plan.map((x) => ({ n: x.n, plannedEnd: x.plannedEnd })) },
                  })
                  await router.navigate({ to: '/admin/$slug', params: { slug }, search: { tab: 'info' } })
                })
              }
            >
              {pending ? 'Creating…' : 'Create masjid page'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
