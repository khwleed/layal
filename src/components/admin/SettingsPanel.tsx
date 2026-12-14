import { useRouter } from '@tanstack/react-router'
import QRCode from 'qrcode'
import { useEffect, useState, type ReactNode } from 'react'
import { requestVerification, updateMasjidProfile } from '../../fns/masjid.functions'
import { ATTENDANCE_BASIS_LABEL, type AttendanceBasis, type MasjidView, type Tri } from '../../lib/types'
import { Button, Card, ErrorText, Field, Input, Select, cx, useAction } from '../ui'
import { PRESET_RAKAAT, RakaatOtherInput, timezones } from './DetailsForm'

const num = (s: string) => (s.trim() === '' ? null : Number(s))

function formFrom(m: MasjidView['masjid']) {
  return {
    name: m.name,
    city: m.city,
    address: m.address,
    postcode: m.postcode,
    lat: m.lat?.toString() ?? '',
    lng: m.lng?.toString() ?? '',
    website: m.website,
    timezone: m.timezone,
    startTime: m.startTime,
    taraweehTime: m.taraweehTime,
    durationMin: m.durationMin?.toString() ?? '',
    rakaat: m.rakaat,
    witr: m.witr,
    ramadanYear: m.ramadanYear,
    firstNightDate: m.firstNightDate,
    sisters: m.sisters,
    sistersNote: m.sistersNote,
    wheelchair: m.wheelchair,
    parking: m.parking,
    affiliation: m.affiliation,
    capacity: m.capacity?.toString() ?? '',
    typicalAttendance: m.typicalAttendance?.toString() ?? '',
    attendanceBasis: m.attendanceBasis,
    attendanceNote: m.attendanceNote,
  }
}
type Form = ReturnType<typeof formFrom>

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="font-bold">{title}</h3>
        {hint && <p className="text-sm text-stone-500">{hint}</p>}
      </div>
      {children}
    </Card>
  )
}

/**
 * The "Settings & sharing" tab: the share link and QR code, then everything about the masjid in one form
 * with one Save. Admins can edit it; imams see the same information read-only.
 * Anything left blank is shown to the public as "Unknown".
 */
export function SettingsPanel({ view, canManage }: { view: MasjidView; canManage: boolean }) {
  const m = view.masjid
  const router = useRouter()
  const [initial, setInitial] = useState(() => formFrom(m))
  const [f, setF] = useState<Form>(initial)
  const [saved, setSaved] = useState(false)
  const { pending, error, run } = useAction()
  const dirty = JSON.stringify(f) !== JSON.stringify(initial)

  const update = (patch: Partial<Form>) => {
    setF((prev) => ({ ...prev, ...patch }))
    setSaved(false)
  }
  const text = (k: keyof Form) => ({ value: String(f[k]), onChange: (e: { target: { value: string } }) => update({ [k]: e.target.value }) })
  const triSelect = (k: 'sisters' | 'wheelchair' | 'parking') => (
    <Select value={f[k]} onChange={(e) => update({ [k]: e.target.value as Tri })}>
      <option value="unknown">Unknown</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </Select>
  )

  const [pinNote, setPinNote] = useState<string | null>(null)
  /** Place the masjid from its full postcode (postcodes.io), so admins never need to type coordinates. */
  const fromPostcode = async () => {
    setPinNote(null)
    try {
      const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(f.postcode.trim())}`)
      if (!res.ok) throw new Error()
      const j = (await res.json()) as { result: { latitude: number; longitude: number } }
      update({ lat: j.result.latitude.toFixed(5), lng: j.result.longitude.toFixed(5) })
      setPinNote('Placed from the postcode. Save, then check the pin on your public page.')
    } catch {
      setPinNote('We couldn’t find that postcode. Check it, or use “Use where I am now” at the masjid.')
    }
  }
  const fromHere = () =>
    navigator.geolocation?.getCurrentPosition((p) => {
      update({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) })
      setPinNote('Placed where you are now. Save, then check the pin on your public page.')
    })

  const save = () =>
    run(async () => {
      await updateMasjidProfile({
        data: {
          slug: m.slug,
          name: f.name,
          city: f.city,
          address: f.address,
          timezone: f.timezone,
          taraweehTime: f.taraweehTime,
          rakaat: f.rakaat,
          witr: f.witr,
          ramadanYear: f.ramadanYear,
          firstNightDate: f.firstNightDate,
          lat: num(f.lat),
          lng: num(f.lng),
          postcode: f.postcode,
          startTime: f.startTime,
          durationMin: num(f.durationMin),
          sisters: f.sisters,
          sistersNote: f.sistersNote,
          wheelchair: f.wheelchair,
          parking: f.parking,
          capacity: num(f.capacity),
          typicalAttendance: num(f.typicalAttendance),
          attendanceBasis: f.attendanceBasis,
          attendanceNote: f.attendanceNote,
          website: f.website.trim(),
          affiliation: f.affiliation,
        },
      })
      setInitial(f)
      setSaved(true)
      await router.invalidate()
    })

  return (
    <div className="space-y-4">
      <SharePanel slug={m.slug} name={m.name} />

      {!canManage && <p className="rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-600">Only admins can change these details.</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {/* A disabled fieldset makes every control read-only for imams in one place. */}
        <fieldset disabled={!canManage} className="min-w-0 space-y-4">
          <Section title="Masjid" hint="How people find you, and where the pin goes on the map.">
            <Field label="Masjid name">
              <Input required minLength={2} {...text('name')} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field label="Address"><Input {...text('address')} /></Field>
              </div>
              <Field label="Town or city"><Input {...text('city')} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Postcode"><Input {...text('postcode')} /></Field>
              <Field label="Latitude"><Input inputMode="decimal" {...text('lat')} /></Field>
              <Field label="Longitude"><Input inputMode="decimal" {...text('lng')} /></Field>
            </div>
            {canManage && (
              <div className="-mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <button type="button" className="text-brand underline" onClick={fromPostcode}>Place the pin from the postcode</button>
                <button type="button" className="text-brand underline" onClick={fromHere}>Use where I am now</button>
                {pinNote && <span className="w-full text-stone-500">{pinNote}</span>}
              </div>
            )}
            <Field label="Website" hint="Optional. The full address, starting with https://">
              <Input type="url" placeholder="https://" {...text('website')} />
            </Field>
          </Section>

          <Section title="Taraweeh" hint="When it starts, how long it takes and how many rakaat. Change rakaat for a single night on the Schedule tab.">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Start time" hint="Used for the map, filters and “ends around”.">
                <Input type="time" {...text('startTime')} />
              </Field>
              <Field label="How you describe it" hint="Optional, e.g. “After Isha, 8:45pm”.">
                <Input maxLength={40} {...text('taraweehTime')} />
              </Field>
              <Field label="Usual length incl. witr (minutes)">
                <Input inputMode="numeric" {...text('durationMin')} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Rakaat of Taraweeh">
                <div className="flex gap-2">
                  {PRESET_RAKAAT.map((r) => (
                    <button
                      type="button"
                      key={r}
                      aria-pressed={f.rakaat === r}
                      onClick={() => update({ rakaat: r })}
                      className={cx(
                        'flex-1 rounded-xl border px-3 py-2.5 text-sm disabled:opacity-60',
                        f.rakaat === r ? 'border-emerald-600 bg-emerald-50 font-medium' : 'border-stone-300 bg-surface',
                      )}
                    >
                      {r}
                    </button>
                  ))}
                  <RakaatOtherInput value={f.rakaat} onChange={(n) => update({ rakaat: n })} className="w-24" />
                </div>
              </Field>
              <Field label="Witr">
                <Select value={f.witr} onChange={(e) => update({ witr: Number(e.target.value) })}>
                  {[0, 1, 3, 5, 7, 9, 11].map((w) => <option key={w} value={w}>{w === 0 ? 'Not prayed in congregation' : `${w} rakaat`}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Date of the first Taraweeh" hint="The evening before the first fast. Update it once the moon is sighted.">
                <Input type="date" required {...text('firstNightDate')} />
              </Field>
              <Field label="Ramadan year">
                <Input type="number" min={2024} max={2100} value={f.ramadanYear} onChange={(e) => update({ ramadanYear: Number(e.target.value) })} />
              </Field>
              <Field label="Time zone">
                <Select value={f.timezone} onChange={(e) => update({ timezone: e.target.value })}>
                  {timezones().map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </Select>
              </Field>
            </div>
          </Section>

          <Section title="Facilities">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Sisters’ facilities">{triSelect('sisters')}</Field>
              <Field label="Step-free access">{triSelect('wheelchair')}</Field>
              <Field label="Parking">{triSelect('parking')}</Field>
            </div>
            <Field label="Sisters’ facilities note" hint="For example: separate entrance, first floor, creche"><Input {...text('sistersNote')} /></Field>
            <Field label="Affiliation (optional)" hint="Only if the masjid wishes to state it, in its own words. Never required."><Input {...text('affiliation')} /></Field>
          </Section>

          <Section title="Congregation" hint="Shown with its source. Please don’t enter live or app-based counts; give the figure you’re confident in.">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Building capacity"><Input inputMode="numeric" {...text('capacity')} /></Field>
              <Field label="Typical Taraweeh attendance"><Input inputMode="numeric" {...text('typicalAttendance')} /></Field>
              <Field label="Where this figure comes from">
                <Select value={f.attendanceBasis} onChange={(e) => update({ attendanceBasis: e.target.value as AttendanceBasis })}>
                  {(Object.keys(ATTENDANCE_BASIS_LABEL) as AttendanceBasis[]).map((k) => (
                    <option key={k} value={k}>{k ? ATTENDANCE_BASIS_LABEL[k] : 'Choose…'}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Note on attendance" hint="For example: much busier on weekends and the 27th night"><Input {...text('attendanceNote')} /></Field>
          </Section>
        </fieldset>

        {canManage && (
          // Stays in view while scrolling, above the mobile tab bar.
          <div className="sticky bottom-24 z-20 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-surface/95 px-4 py-3 shadow-lg backdrop-blur md:bottom-4">
            <Button type="submit" disabled={pending || !dirty}>{pending ? 'Saving…' : 'Save changes'}</Button>
            <span className="text-sm text-stone-500">
              {dirty ? 'You have unsaved changes.' : saved ? <span className="font-medium text-brand">Saved. Your public page shows the new details now.</span> : 'All changes saved.'}
            </span>
            {error && <div className="w-full"><ErrorText error={error} /></div>}
          </div>
        )}
      </form>

      {canManage && m.verification !== 'verified' && <VerifyCard slug={m.slug} verification={m.verification} />}
    </div>
  )
}

function VerifyCard({ slug, verification }: { slug: string; verification: MasjidView['masjid']['verification'] }) {
  const router = useRouter()
  const [contact, setContact] = useState('')
  const { pending, error, run } = useAction()
  return (
    <Section title="Get verified">
      <p className="-mt-2 text-sm text-stone-600">
        A person from Taraweeh Tracker contacts the masjid committee to confirm this profile. Verified masajid show a badge, so people know the timetable
        comes from the masjid itself. {verification === 'pending' && <strong>Your request is pending.</strong>}
      </p>
      {verification === 'unverified' && (
        <>
          <Field label="Committee contact (email or phone)"><Input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
          <ErrorText error={error} />
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => run(async () => (await requestVerification({ data: { slug, contact, message: '' } }), router.invalidate()))}
          >
            Request verification
          </Button>
        </>
      )}
    </Section>
  )
}

function SharePanel({ slug, name }: { slug: string; name: string }) {
  const [url, setUrl] = useState('')
  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    const u = `${window.location.origin}/m/${slug}`
    setUrl(u)
    QRCode.toDataURL(u, { width: 480, margin: 1 }).then(setQr).catch(() => setQr(null))
  }, [slug])
  return (
    <Card className="flex flex-wrap items-center gap-6">
      {qr && <img src={qr} alt={`QR code linking to ${name}’s page`} className="h-36 w-36 rounded-md border border-stone-200" />}
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">Share with your community</h3>
        <p className="mt-1 text-sm text-stone-600">Put the QR code on a poster or share the link on WhatsApp. No account needed to follow along.</p>
        <div className="mt-3 flex gap-2">
          <Input readOnly value={url} onFocus={(e) => e.target.select()} />
          <Button
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(url)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        {qr && (
          <a href={qr} download={`${slug}-qr.png`} className="mt-2 inline-block text-sm text-brand underline">
            Download QR code
          </a>
        )}
      </div>
    </Card>
  )
}
