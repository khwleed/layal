import { useRouter } from '@tanstack/react-router'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import {
  addAnnouncement,
  addMember,
  deleteAnnouncement,
  removeMember,
  setNote,
  updateSettings,
} from '../../fns/masjid.functions'
import { formatDate } from '../../lib/dates'
import type { Change, MasjidView } from '../../lib/types'
import { buildNights } from '../../lib/view'
import { rangeLabel } from '../NightBits'
import { Badge, Button, Card, ErrorText, Field, Input, Select, Textarea, useAction } from '../ui'
import { DetailsForm, type Details } from './DetailsForm'

// ------------------------------------------------------------------------------------------
// Imam notes
// ------------------------------------------------------------------------------------------

export function NotesPanel({ view }: { view: MasjidView }) {
  const { masjid } = view
  const router = useRouter()
  const nights = buildNights(masjid, view.nights, view.todayNight)
  const [n, setN] = useState(Math.max(1, Math.min(30, view.todayNight)))
  const night = nights[n - 1]
  const [text, setText] = useState(night.note ?? '')
  const { pending, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    setText(nights[n - 1].note ?? '')
    setSaved(false)
  }, [n, view])

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <Card>
        <Field label="Night">
          <Select value={n} onChange={(e) => setN(Number(e.target.value))} className="max-w-xs">
            {nights.map((x) => (
              <option key={x.n} value={x.n}>
                Night {x.n} · {formatDate(x.date)}{x.note ? ' ✎' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <p className="mt-2 text-sm text-stone-600">{night.cancelled ? 'Cancelled' : rangeLabel(night)}</p>
        <div className="mt-4">
          <Field label="Your note" hint="Shown on the night’s page above the prepared summary — reflections, context, ayat to ponder, reminders.">
            <Textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setSaved(false) }} maxLength={5000} />
          </Field>
        </div>
        <ErrorText error={error} />
        <div className="mt-3 flex items-center gap-3">
          <Button
            disabled={pending}
            onClick={() =>
              run(async () => {
                await setNote({ data: { slug: masjid.slug, n, note: text } })
                await router.invalidate()
                setSaved(true)
              })
            }
          >
            {pending ? 'Saving…' : 'Save note'}
          </Button>
          {saved && <span className="text-sm text-brand">Saved</span>}
        </div>
      </Card>
      <Card>
        <h3 className="mb-2 text-sm font-semibold">Nights with notes</h3>
        <ul className="space-y-1 text-sm">
          {nights.filter((x) => x.note).map((x) => (
            <li key={x.n}>
              <button className="text-left text-brand hover:underline" onClick={() => setN(x.n)}>
                Night {x.n}
              </button>{' '}
              <span className="text-stone-500">by {x.noteAuthor}</span>
            </li>
          ))}
          {!nights.some((x) => x.note) && <li className="text-stone-500">None yet.</li>}
        </ul>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------------------------------
// Announcements
// ------------------------------------------------------------------------------------------

export function AnnouncementsPanel({ view }: { view: MasjidView }) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const { pending, error, run } = useAction()
  return (
    <div className="space-y-4">
      <Card>
        <Field label="New announcement" hint="e.g. “Khatm du’a on the 27th night — bring the family.”">
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
        </Field>
        <ErrorText error={error} />
        <Button
          className="mt-3"
          disabled={pending || !body.trim()}
          onClick={() =>
            run(async () => {
              await addAnnouncement({ data: { slug: view.masjid.slug, body } })
              setBody('')
              await router.invalidate()
            })
          }
        >
          Post
        </Button>
      </Card>
      {view.announcements.map((a) => (
        <Card key={a.id} className="flex items-start justify-between gap-4">
          <div>
            <p className="whitespace-pre-wrap">{a.body}</p>
            <p className="mt-1 text-xs text-stone-500">{a.author} · {formatDate(a.createdAt.slice(0, 10))}</p>
          </div>
          <Button
            variant="danger"
            onClick={() =>
              run(async () => {
                await deleteAnnouncement({ data: { slug: view.masjid.slug, id: a.id } })
                await router.invalidate()
              })
            }
          >
            Delete
          </Button>
        </Card>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------------------------------
// Team
// ------------------------------------------------------------------------------------------

type Member = { id: number; name: string; email: string; role: 'admin' | 'imam' }

export function TeamPanel({ slug, members, canManage }: { slug: string; members: Member[]; canManage: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'imam'>('imam')
  const { pending, error, run } = useAction()
  return (
    <div className="space-y-4">
      <Card>
        <h3 className="font-semibold">Team</h3>
        <p className="mt-1 text-sm text-stone-600">
          <strong>Admins</strong> can change everything. <strong>Imams</strong> can record nights, adjust the schedule, write notes and post announcements.
        </p>
        <ul className="mt-4 divide-y divide-stone-100">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between py-2">
              <div>
                <div className="font-medium">{m.name}</div>
                <div className="text-xs text-stone-500">{m.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={m.role === 'admin' ? 'emerald' : 'sky'}>{m.role}</Badge>
                {canManage && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      run(async () => {
                        await removeMember({ data: { slug, userId: m.id } })
                        await router.invalidate()
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {canManage && (
        <Card>
          <h3 className="mb-3 font-semibold">Add someone</h3>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                await addMember({ data: { slug, email, role } })
                setEmail('')
                await router.invalidate()
              })
            }}
          >
            <Field label="Their account email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-72" /></Field>
            <Field label="Role">
              <Select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'imam')}>
                <option value="imam">Imam</option>
                <option value="admin">Admin</option>
              </Select>
            </Field>
            <Button type="submit" disabled={pending}>Add</Button>
          </form>
          <p className="mt-2 text-xs text-stone-500">They need to create a free account first.</p>
        </Card>
      )}
      <ErrorText error={error} />
    </div>
  )
}

// ------------------------------------------------------------------------------------------
// Settings and sharing
// ------------------------------------------------------------------------------------------

export function SettingsPanel({ view, canManage }: { view: MasjidView; canManage: boolean }) {
  const { masjid } = view
  const router = useRouter()
  const [details, setDetails] = useState<Details>({
    name: masjid.name,
    city: masjid.city,
    address: masjid.address,
    timezone: masjid.timezone,
    taraweehTime: masjid.taraweehTime,
    rakaat: masjid.rakaat,
    witr: masjid.witr,
    ramadanYear: masjid.ramadanYear,
    firstNightDate: masjid.firstNightDate,
  })
  const { pending, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  return (
    <div className="space-y-4">
      <SharePanel slug={masjid.slug} name={masjid.name} />
      <Card>
        <h3 className="mb-4 font-semibold">Masjid details</h3>
        {canManage ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                await updateSettings({ data: { ...details, slug: masjid.slug } })
                await router.invalidate()
                setSaved(true)
              })
            }}
          >
            <DetailsForm value={details} onChange={(d) => { setDetails(d); setSaved(false) }} />
            <ErrorText error={error} />
            <div className="mt-4 flex items-center gap-3">
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save details'}</Button>
              {saved && <span className="text-sm text-brand">Saved</span>}
            </div>
          </form>
        ) : (
          <p className="text-sm text-stone-600">Only admins can change the masjid’s details.</p>
        )}
      </Card>
    </div>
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

// ------------------------------------------------------------------------------------------
// Change history
// ------------------------------------------------------------------------------------------

export function HistoryPanel({ history }: { history: Change[] }) {
  return (
    <Card>
      <h3 className="mb-3 font-semibold">Change history</h3>
      {history.length === 0 ? (
        <p className="text-sm text-stone-500">No changes yet.</p>
      ) : (
        <ul className="divide-y divide-stone-100 text-sm">
          {history.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span>
                {c.public && <Badge tone="sky">Shown to followers</Badge>} {c.summary}
              </span>
              <span className="text-xs text-stone-500">
                {c.author} · {c.createdAt.replace('T', ' ').slice(0, 16)} UTC
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
