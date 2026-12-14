import { useRouter, useRouterState } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { disconnectQuranId, syncQuranId, type QuranIdStatus } from '../fns/quranid.functions'
import { CheckCircleIcon, ShieldIcon } from './icons'
import { Badge, Button, Card, ErrorText, cx, useAction } from './ui'

/** What `?quranid=…` means when the browser comes back from Quran ID. Cancelling is silent on purpose. */
export const QURAN_ID_NOTICE: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  connected: { tone: 'ok', text: 'Quran ID connected. Your progress can now follow you.' },
  welcome: { tone: 'ok', text: 'Welcome! Your Quran ID is now your Taraweeh Tracker sign-in too.' },
  failed: { tone: 'warn', text: 'Sign-in didn’t work. Please try again.' },
  conflict: { tone: 'warn', text: 'That Quran ID is already connected to a different Taraweeh Tracker account.' },
  unavailable: { tone: 'warn', text: 'Quran ID isn’t available on this server right now.' },
  'not-approved': {
    tone: 'warn',
    text: 'Quran ID sign-in for this app is still waiting for Quran Foundation’s approval. Please use email for now.',
  },
}

export function QuranIdNotice({ code }: { code?: string }) {
  const n = code ? QURAN_ID_NOTICE[code] : undefined
  if (!n) return null
  return (
    <div role="status" className={cx('rounded-xl border px-4 py-3 text-sm', n.tone === 'ok' ? 'border-transparent bg-emerald-50 font-medium text-brand-strong' : 'border-amber-200 bg-amber-50 text-amber-900')}>
      {n.text}
    </div>
  )
}

/** `from` is the page the button is on: Cancel and failures come back there, with any message shown. */
export const quranIdStartHref = (returnTo: string, from?: string) =>
  `/auth/quran-id/start?${new URLSearchParams({ returnTo, ...(from ? { from } : {}) })}`

/** The "Continue with Quran ID" button. A real link, so it works before any JavaScript has loaded. */
export function QuranIdButton({
  returnTo,
  children = 'Continue with Quran ID',
  variant = 'primary',
  className,
}: {
  returnTo: string
  children?: React.ReactNode
  variant?: 'primary' | 'secondary'
  className?: string
}) {
  // The current page, without any old ?quranid=… message, so a failure comes back here rather than to returnTo.
  const from = useRouterState({ select: (s) => s.location.pathname + (s.location.searchStr ?? '') })
    .replace(/([?&])quranid=[^&]*&?/, '$1')
    .replace(/[?&]$/, '')
  return (
    <a
      href={quranIdStartHref(returnTo, from)}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold',
        variant === 'primary' ? 'bg-emerald-700 text-white hover:bg-emerald-800' : 'border border-stone-300 bg-surface text-stone-800 hover:bg-stone-100',
        className,
      )}
    >
      <ShieldIcon size={18} /> {children}
    </a>
  )
}

/**
 * Sign-in / sign-up with Quran ID as the main way in, like "Sign in with Google". Email and password stay available
 * behind "Use email instead", as a fallback. When Quran ID isn't configured on the server, the email form shows directly.
 */
export function QuranIdFirst({
  enabled,
  returnTo,
  notice,
  label,
  emailLabel,
  children,
}: {
  enabled: boolean
  returnTo: string
  notice?: string
  label: string
  emailLabel: string
  children: ReactNode
}) {
  // After a Quran ID problem, open the email form straight away: the message tells people to use it.
  const [showEmail, setShowEmail] = useState(() => !!notice && QURAN_ID_NOTICE[notice]?.tone === 'warn')
  if (!enabled) return <>{children}</>
  return (
    <div className="space-y-4">
      <QuranIdNotice code={notice} />
      <QuranIdButton returnTo={returnTo} className="w-full">{label}</QuranIdButton>
      <p className="text-center text-xs text-stone-500">Use your Quran.com account. No new password, and your progress can follow you.</p>
      <div className="flex items-center gap-3 pt-2 text-xs text-stone-500">
        <span className="h-px flex-1 bg-stone-200" />or<span className="h-px flex-1 bg-stone-200" />
      </div>
      {showEmail ? (
        children
      ) : (
        <button type="button" onClick={() => setShowEmail(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100">
          {emailLabel}
        </button>
      )}
    </div>
  )
}

/** For the demo: plain-language steps of what happens and where, so a judge can follow the OAuth2 flow. */
export function HowQuranIdWorks({ status }: { status: QuranIdStatus }) {
  return (
    <details className="group rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-700">
      <summary className="cursor-pointer font-semibold text-stone-900">How this works (OAuth2 + PKCE)</summary>
      <ol className="mt-3 list-decimal space-y-2 pl-5">
        <li>
          You tap the button. Our server makes a one-time <b>state</b>, <b>nonce</b> and <b>PKCE</b> code and sends you to Quran Foundation’s own sign-in page. Your Quran ID password is never typed into
          this app.
        </li>
        <li>
          You sign in and approve on Quran ID. We ask only for <code className="rounded bg-stone-200 px-1">{status.requestedScope}</code>. If Quran Foundation hasn’t approved a scope for this app yet, we
          quietly ask for less.
        </li>
        <li>Quran ID sends you back to us with a short-lived code. Our server checks the state matches, then swaps the code (plus the PKCE secret) for tokens. The client secret never reaches your browser.</li>
        <li>
          The ID token’s <code className="rounded bg-stone-200 px-1">sub</code> (your stable Quran ID) links to your account here. Tokens are stored encrypted on the server. No account yet? One is created, with
          no password to make up.
        </li>
        <li>When you record reading or a night you prayed, we save your latest position (surah:ayah) to your Quran ID as a reading session, so it shows in other Quran Foundation apps.</li>
      </ol>
      <p className="mt-3 text-xs text-stone-500">
        Environment: {status.env === 'production' ? 'Quran Foundation production' : 'Quran Foundation pre-live'}. Callback: <code className="break-all">{status.redirectUri}</code>
      </p>
    </details>
  )
}

/** Connect / manage Quran ID. Shown on My Quran, and as the heart of the post-onboarding step. */
export function QuranIdCard({ status, returnTo }: { status: QuranIdStatus; returnTo: string }) {
  const router = useRouter()
  const { pending, error, run } = useAction()
  const sync = useAction()

  if (!status.configured) {
    return (
      <Card>
        <h2 className="text-lg font-semibold">Quran ID</h2>
        <p className="mt-1 text-sm text-stone-600">Quran ID sign-in isn’t switched on for this server. Everything else works without it.</p>
      </Card>
    )
  }

  if (status.connected) {
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CheckCircleIcon size={20} className="text-emerald-700" /> Quran ID connected
          </h2>
          <Badge tone="emerald">{status.name || 'Connected'}</Badge>
        </div>
        {status.canSync ? (
          <p className="mt-2 text-sm text-stone-600">
            Your latest position is saved to your Quran ID whenever you record reading or a night you prayed.
            {status.lastSyncAt ? <> Last saved: <b>{status.lastSyncRef}</b> ({status.lastSyncAt} UTC).</> : ' Nothing saved yet.'}
          </p>
        ) : (
          <p className="mt-2 text-sm text-stone-600">
            You’re signed in with Quran ID. Saving reading progress to it needs a permission (<code className="rounded bg-stone-100 px-1">reading_session</code>) that Quran Foundation hasn’t approved for this app yet.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {status.canSync && (
            <Button
              disabled={sync.pending}
              onClick={async () => {
                if (await sync.run(() => syncQuranId())) await router.invalidate()
              }}
            >
              {sync.pending ? 'Saving…' : 'Save my progress now'}
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={pending}
            onClick={async () => {
              if (await run(() => disconnectQuranId())) await router.invalidate()
            }}
          >
            Disconnect
          </Button>
        </div>
        <div className="mt-3"><ErrorText error={sync.error ?? error} /></div>
        <div className="mt-4"><HowQuranIdWorks status={status} /></div>
      </Card>
    )
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Keep your progress with Quran ID</h2>
        <Badge>Optional</Badge>
      </div>
      <p className="mt-1 text-sm text-stone-600">
        {status.expired ? 'Your Quran ID connection expired. Connect again to keep saving your progress.' : 'Use your Quran.com account so your place in the Quran follows you between apps. You can use Taraweeh Tracker fully without it.'}
      </p>
      {status.isDemoGuest && <p className="mt-2 text-xs text-amber-800">You’re in a throwaway demo. Connecting signs you in to a real account instead, and the demo copy stays as it is.</p>}
      <div className="mt-4"><QuranIdButton returnTo={returnTo} className="w-full sm:w-auto" /></div>
      <div className="mt-4"><HowQuranIdWorks status={status} /></div>
    </Card>
  )
}
