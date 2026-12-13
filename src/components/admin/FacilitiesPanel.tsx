import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { requestVerification, updateFacilities } from '../../fns/masjid.functions'
import type { MasjidView } from '../../lib/types'
import { ATTENDANCE_BASIS_LABEL, type AttendanceBasis, type Tri } from '../../lib/types'
import { Button, Card, ErrorText, Field, Input, Select, useAction } from '../ui'

const num = (s: string) => (s.trim() === '' ? null : Number(s))

/** Practical information people use to choose a masjid. Anything left blank is shown as "Unknown". */
export function FacilitiesPanel({ view, canManage }: { view: MasjidView; canManage: boolean }) {
  const m = view.masjid
  const router = useRouter()
  const [f, setF] = useState({
    lat: m.lat?.toString() ?? '',
    lng: m.lng?.toString() ?? '',
    postcode: m.postcode,
    startTime: m.startTime,
    durationMin: m.durationMin?.toString() ?? '',
    sisters: m.sisters,
    sistersNote: m.sistersNote,
    wheelchair: m.wheelchair,
    parking: m.parking,
    capacity: m.capacity?.toString() ?? '',
    typicalAttendance: m.typicalAttendance?.toString() ?? '',
    attendanceBasis: m.attendanceBasis,
    attendanceNote: m.attendanceNote,
    website: m.website,
    affiliation: m.affiliation,
  })
  const [saved, setSaved] = useState(false)
  const { pending, error, run } = useAction()
  const verify = useAction()
  const [contact, setContact] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const TriSelect = ({ k }: { k: 'sisters' | 'wheelchair' | 'parking' }) => (
    <Select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value as Tri })} disabled={!canManage}>
      <option value="unknown">Unknown</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </Select>
  )
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => setF({ ...f, lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }))
  const [pcNote, setPcNote] = useState<string | null>(null)
  /** Place the masjid from its full postcode (postcodes.io), so admins never need to type coordinates. */
  const fromPostcode = async () => {
    setPcNote(null)
    try {
      const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(f.postcode.trim())}`)
      if (!res.ok) throw new Error()
      const j = (await res.json()) as { result: { latitude: number; longitude: number } }
      setF({ ...f, lat: j.result.latitude.toFixed(5), lng: j.result.longitude.toFixed(5) })
      setPcNote('Placed from the postcode. Check the pin on your public page after saving.')
    } catch {
      setPcNote('We couldn’t find that postcode. Check it, or use “Use where I am now” at the masjid.')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div>
          <h3 className="font-bold">Location and timing</h3>
          <p className="text-sm text-stone-500">Used to place the masjid on the map and show when Taraweeh starts and roughly ends.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Postcode" hint={canManage ? <><button type="button" className="text-brand underline" onClick={fromPostcode}>Place on the map from postcode</button>{pcNote && <span className="block">{pcNote}</span>}</> : undefined}>
            <Input value={f.postcode} onChange={set('postcode')} disabled={!canManage} />
          </Field>
          <Field label="Latitude"><Input inputMode="decimal" value={f.lat} onChange={set('lat')} disabled={!canManage} /></Field>
          <Field label="Longitude" hint={canManage ? <button type="button" className="text-brand underline" onClick={locate}>Use where I am now</button> : undefined}>
            <Input inputMode="decimal" value={f.lng} onChange={set('lng')} disabled={!canManage} />
          </Field>
          <Field label="Taraweeh starts (24h)"><Input type="time" value={f.startTime} onChange={set('startTime')} disabled={!canManage} /></Field>
          <Field label="Usual length incl. witr (minutes)"><Input inputMode="numeric" value={f.durationMin} onChange={set('durationMin')} disabled={!canManage} /></Field>
          <Field label="Website"><Input value={f.website} onChange={set('website')} placeholder="https://" disabled={!canManage} /></Field>
        </div>
      </Card>
      <Card className="space-y-4">
        <h3 className="font-bold">Facilities</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Sisters’ facilities"><TriSelect k="sisters" /></Field>
          <Field label="Step-free access"><TriSelect k="wheelchair" /></Field>
          <Field label="Parking"><TriSelect k="parking" /></Field>
        </div>
        <Field label="Sisters’ facilities note" hint="For example: separate entrance, first floor, creche"><Input value={f.sistersNote} onChange={set('sistersNote')} disabled={!canManage} /></Field>
        <Field label="Affiliation (optional)" hint="Only if the masjid wishes to state it, in its own words. Never required."><Input value={f.affiliation} onChange={set('affiliation')} disabled={!canManage} /></Field>
      </Card>
      <Card className="space-y-4">
        <div>
          <h3 className="font-bold">Congregation</h3>
          <p className="text-sm text-stone-500">Shown with its source. Please don’t enter live or app-based counts; give the figure you’re confident in.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Building capacity"><Input inputMode="numeric" value={f.capacity} onChange={set('capacity')} disabled={!canManage} /></Field>
          <Field label="Typical Taraweeh attendance"><Input inputMode="numeric" value={f.typicalAttendance} onChange={set('typicalAttendance')} disabled={!canManage} /></Field>
          <Field label="Where this figure comes from">
            <Select value={f.attendanceBasis} onChange={(e) => setF({ ...f, attendanceBasis: e.target.value as AttendanceBasis })} disabled={!canManage}>
              {(Object.keys(ATTENDANCE_BASIS_LABEL) as AttendanceBasis[]).map((k) => (
                <option key={k} value={k}>{k ? ATTENDANCE_BASIS_LABEL[k] : 'Choose…'}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Note on attendance" hint="For example: much busier on weekends and the 27th night"><Input value={f.attendanceNote} onChange={set('attendanceNote')} disabled={!canManage} /></Field>
        <ErrorText error={error} />
        {saved && <p className="text-sm font-medium text-brand">Saved. The public page shows the new details now.</p>}
        {canManage && (
          <Button
            disabled={pending}
            onClick={() =>
              run(async () => {
                await updateFacilities({
                  data: {
                    slug: m.slug,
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
                    website: f.website,
                    affiliation: f.affiliation,
                  },
                })
                setSaved(true)
                await router.invalidate()
              })
            }
          >
            Save practical information
          </Button>
        )}
      </Card>
      {canManage && m.verification !== 'verified' && (
        <Card className="space-y-3">
          <h3 className="font-bold">Get verified</h3>
          <p className="text-sm text-stone-600">
            A person from Taraweeh Tracker contacts the masjid committee to confirm this profile. Verified masajid show a badge, so people know the timetable
            comes from the masjid itself. {m.verification === 'pending' && <strong>Your request is pending.</strong>}
          </p>
          {m.verification === 'unverified' && (
            <>
              <Field label="Committee contact (email or phone)"><Input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
              <ErrorText error={verify.error} />
              <Button variant="secondary" disabled={verify.pending} onClick={() => verify.run(async () => (await requestVerification({ data: { slug: m.slug, contact, message: '' } }), router.invalidate()))}>
                Request verification
              </Button>
            </>
          )}
        </Card>
      )}
    </div>
  )
}
