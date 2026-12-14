/// <reference types="vite/client" />
import { HeadContent, Link, Outlet, Scripts, createRootRoute, useRouter, useRouterState } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'
import { getNavInfo, getViewer, logout } from '../fns/auth.functions'
import { BookIcon, LogInIcon, LogOutIcon, MapPinIcon, MasjidIcon, SettingsIcon, SlidersIcon } from '../components/icons'
import { LayalWordmark } from '../components/Brand'
import { THEME_SCRIPT } from '../components/ThemeToggle'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#0a0710' },
      { title: 'Layal · Every night, closer to the Quran' },
      {
        name: 'description',
        content: 'Every masjid’s Taraweeh. One Quran journey. Discover where to pray, prepare for tonight’s recitation and follow your Quran journey throughout Ramadan.',
      },
      { property: 'og:title', content: 'Layal (ليالٍ) · Every night, closer to the Quran' },
      {
        property: 'og:description',
        content: 'Every masjid’s Taraweeh. One Quran journey. Discover where to pray, prepare for tonight’s recitation and follow your Quran journey throughout Ramadan.',
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:image', content: '/og-image.svg' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: 'Layal · Every night, closer to the Quran' },
      { name: 'twitter:image', content: '/og-image.svg' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'apple-touch-icon', href: '/favicon.svg' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600;700;800&family=Noto+Nastaliq+Urdu:wght@400;600&display=swap',
      },
    ],
  }),
  beforeLoad: async () => {
    const [viewer, nav] = await Promise.all([getViewer(), getNavInfo()])
    return { viewer, ...nav }
  },
  component: RootComponent,
  errorComponent: ({ error }) => (
    <RootDocument>
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl">Something went wrong</h1>
        <p className="mt-2 text-stone-600">{error instanceof Error ? error.message : String(error)}</p>
        <a href="/" className="mt-4 inline-block text-brand underline">
          Go home
        </a>
      </div>
    </RootDocument>
  ),
})

type NavItem = {
  to: '/discover' | '/my-masjid' | '/me' | '/admin' | '/setup' | '/login'
  label: string
  short: string
  icon: ComponentType<{ size?: number }>
  exact?: boolean
}

function useNavItems(): NavItem[] {
  const { viewer, follows } = Route.useRouteContext()
  return viewer
    ? [
        { to: '/discover', label: 'Discover', short: 'Discover', icon: MapPinIcon },
        { to: '/my-masjid', label: 'My Masjid', short: 'Masjid', icon: MasjidIcon },
        { to: '/me', label: 'My Quran', short: 'Quran', icon: BookIcon },
        ...(viewer.manages ? [{ to: '/admin' as const, label: 'Imam dashboard', short: 'Manage', icon: SlidersIcon }] : []),
      ]
    : [
        { to: '/discover', label: 'Discover', short: 'Discover', icon: MapPinIcon },
        ...(follows.length ? [{ to: '/my-masjid' as const, label: 'My Masjid', short: 'Masjid', icon: MasjidIcon }] : []),
        { to: '/setup', label: 'Register a masjid', short: 'Register', icon: SlidersIcon },
        { to: '/login', label: 'Sign in', short: 'Sign in', icon: LogInIcon },
      ]
}

/** Pages that bring their own full-screen layout instead of the app's sidebar and tab bar. */
const STANDALONE = new Set(['/', '/setup', '/join', '/login', '/signup', '/connect'])

function RootComponent() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const path = pathname.replace(/\/+$/, '') || '/'
  // The masjid presentation screen fills the whole display.
  if (STANDALONE.has(path) || /^\/m\/[^/]+\/screen$/.test(path))
    return (
      <RootDocument>
        <Outlet />
      </RootDocument>
    )
  return (
    <RootDocument>
      <div className="md:flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <MobileTopBar />
          <main className="pb-28 md:pb-0">
            <Outlet />
          </main>
          <Footer />
        </div>
      </div>
      <MobileTabBar />
    </RootDocument>
  )
}

function Footer() {
  const { viewer } = Route.useRouteContext()
  const signOut = useSignOut()
  return (
    <footer className="no-print mx-auto max-w-6xl border-t border-stone-200/60 px-4 pb-32 pt-6 text-xs text-stone-500 md:px-8 md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="font-medium text-stone-700">Layal</strong> · Every night, closer to the Quran.
        </span>
        <div className="flex items-center gap-4">
          {viewer?.isDemo && (
            <button onClick={signOut} className="text-stone-500 transition hover:text-stone-900">
              Reset session
            </button>
          )}
          <Link to="/about" className="text-stone-600 transition hover:text-stone-900">
            About &amp; data
          </Link>
        </div>
      </div>
      {viewer?.isDemo && (
        <p className="mt-2 text-stone-400">
          Schedules in this interactive Ramadan workspace are illustrative. Real London directory details and sources are listed on{' '}
          <Link to="/about" className="underline underline-offset-2 hover:text-stone-700">
            About
          </Link>
          .
        </p>
      )}
      <p className="mt-2 leading-relaxed text-stone-400">
        Quran text, translations, tafsir and recitation from the{' '}
        <a className="underline underline-offset-2 hover:text-stone-700" href="https://api-docs.quran.foundation/" target="_blank" rel="noreferrer">
          Quran Foundation Content API
        </a>
        . Mushaf divisions follow the Madani mushaf (quran-meta, MIT). Map data and masjid listings © OpenStreetMap contributors (ODbL).
      </p>
    </footer>
  )
}

function Logo({ railLabel = false }: { railLabel?: boolean }) {
  const { viewer } = Route.useRouteContext()
  return <LayalWordmark to={viewer ? '/me' : '/'} railLabel={railLabel} />
}

function useSignOut() {
  const router = useRouter()
  return async () => {
    await logout()
    await router.invalidate()
    router.navigate({ to: '/' })
  }
}

/**
 * Laptop and tablet: a slim icon rail that expands over the page on hover or keyboard focus.
 */
function Sidebar() {
  const { viewer } = Route.useRouteContext()
  const items = useNavItems()
  const signOut = useSignOut()
  return (
    <div className="no-print sticky top-0 z-40 hidden h-screen w-16 shrink-0 md:block">
      <aside className="group absolute inset-y-0 left-0 flex w-16 flex-col overflow-hidden whitespace-nowrap border-r border-stone-200 bg-surface px-2 py-5 transition-[width,box-shadow] duration-200 ease-out hover:w-64 hover:shadow-2xl has-[:focus-visible]:w-64 has-[:focus-visible]:shadow-2xl">
        <div className="px-1.5">
          <Logo railLabel />
        </div>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Main">
          {items.map((it) => (
            <Link
              key={it.to}
              to={it.to}
              activeOptions={{ exact: it.exact }}
              className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
              activeProps={{ className: '!bg-emerald-100 !text-brand-strong' }}
            >
              <it.icon size={20} />
              <span className="rail-label">{it.label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-stone-200 pt-4">
          <Link
            to="/settings"
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            activeProps={{ className: '!bg-emerald-100 !text-brand-strong' }}
          >
            <SettingsIcon size={20} />
            <span className="rail-label">Settings</span>
          </Link>
          {viewer && (
            <button
              onClick={signOut}
              className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            >
              <LogOutIcon size={20} />
              <span className="rail-label">{viewer.isDemo ? 'Exit preview' : 'Sign out'}</span>
            </button>
          )}
          {viewer && !viewer.isDemo && (
            <div className="rail-label truncate px-3 pt-2 text-xs text-stone-500">{viewer.name}</div>
          )}
        </div>
      </aside>
    </div>
  )
}

/** Phone: a slim top bar (logo, settings, sign out) */
function MobileTopBar() {
  const { viewer } = Route.useRouteContext()
  const signOut = useSignOut()
  return (
    <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-page/90 px-4 py-2.5 backdrop-blur md:hidden">
      <Logo />
      <div className="flex items-center gap-1">
        <Link to="/settings" aria-label="Settings" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
          <SettingsIcon size={20} />
        </Link>
        {viewer && (
          <button
            onClick={signOut}
            aria-label={viewer.isDemo ? 'Exit preview' : 'Sign out'}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100"
          >
            <LogOutIcon size={20} />
          </button>
        )}
      </div>
    </header>
  )
}

/** Bottom tab bar within thumb reach on mobile. */
function MobileTabBar() {
  const items = useNavItems()
  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-30 grid border-t border-stone-200 bg-surface/95 px-2 pt-1.5 backdrop-blur md:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {items.map((it) => (
        <Link
          key={it.to}
          to={it.to}
          activeOptions={{ exact: it.exact }}
          className="flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-stone-500"
          activeProps={{ className: '!text-brand font-semibold' }}
        >
          <it.icon size={22} />
          {it.short}
        </Link>
      ))}
    </nav>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-screen">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
