/// <reference types="vite/client" />
import { HeadContent, Link, Outlet, Scripts, createRootRoute, useRouter } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'
import { getViewer, logout } from '../fns/auth.functions'
import { BookIcon, LogInIcon, LogOutIcon, MapPinIcon, MasjidIcon, MoonIcon, SlidersIcon } from '../components/icons'
import { THEME_SCRIPT, ThemeToggle } from '../components/ThemeToggle'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#0e0a17' },
      { title: 'Taraweeh Tracker' },
      { name: 'description', content: 'Follow the surahs and ayat recited each night of Taraweeh at your masjid.' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600;700;800&family=Noto+Nastaliq+Urdu:wght@400;600&display=swap' },
    ],
  }),
  beforeLoad: async () => ({ viewer: await getViewer() }),
  component: RootComponent,
  errorComponent: ({ error }) => (
    <RootDocument>
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-stone-600">{error instanceof Error ? error.message : String(error)}</p>
        <a href="/" className="mt-4 inline-block text-brand underline">Go home</a>
      </div>
    </RootDocument>
  ),
})

type NavItem = { to: '/' | '/me' | '/admin' | '/login' | '/my-masjid'; label: string; short: string; icon: ComponentType<{ size?: number }>; exact?: boolean }

function useNavItems(): NavItem[] {
  const { viewer } = Route.useRouteContext()
  return viewer
    ? [
        { to: '/', label: 'Discover', short: 'Discover', icon: MapPinIcon, exact: true },
        { to: '/my-masjid', label: 'My Masjid', short: 'Masjid', icon: MasjidIcon },
        { to: '/me', label: 'My Quran', short: 'Quran', icon: BookIcon },
        ...(viewer.manages ? [{ to: '/admin' as const, label: 'Masjid management', short: 'Manage', icon: SlidersIcon }] : []),
      ]
    : [
        { to: '/', label: 'Discover', short: 'Discover', icon: MapPinIcon, exact: true },
        { to: '/admin', label: 'For masajid', short: 'Masajid', icon: MasjidIcon },
        { to: '/login', label: 'Sign in', short: 'Sign in', icon: LogInIcon },
      ]
}

function RootComponent() {
  return (
    <RootDocument>
      <div className="md:flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <MobileTopBar />
          <main className="pb-28 md:pb-0">
            <Outlet />
          </main>
          <footer className="no-print mx-auto max-w-6xl px-4 pb-32 pt-6 text-xs text-stone-500 md:px-8 md:pb-10">
            Quran text, translations, tafsir and recitation from the{' '}
            <a className="underline" href="https://api-docs.quran.foundation/" target="_blank" rel="noreferrer">Quran Foundation Content API</a>. Page, juz and
            ruku divisions follow the Madani mushaf (quran-meta, MIT). Map data and masjid listings © OpenStreetMap contributors (ODbL).{' '}
            <Link to="/about" className="underline">About the data and privacy</Link>
          </footer>
        </div>
      </div>
      <MobileTabBar />
    </RootDocument>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-bold text-stone-900">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-hero text-gold ring-1 ring-gold/30">
        <MoonIcon size={18} />
      </span>
      <span className="font-display text-[17px] tracking-tight">Taraweeh Tracker</span>
    </Link>
  )
}

function useSignOut() {
  const router = useRouter()
  return async () => {
    await logout()
    await router.invalidate()
    router.navigate({ to: '/' })
  }
}

/** Laptop and tablet: a fixed sidebar. */
function Sidebar() {
  const { viewer } = Route.useRouteContext()
  const items = useNavItems()
  const signOut = useSignOut()
  return (
    <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-stone-200 bg-surface px-4 py-5 md:flex">
      <div className="px-2">
        <Logo />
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
            {it.label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1 border-t border-stone-200 pt-4">
        <ThemeToggle withLabel />
        {viewer && (
          <button
            onClick={signOut}
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
          >
            <LogOutIcon size={20} />
            Sign out
          </button>
        )}
        {viewer && <div className="truncate px-3 pt-2 text-xs text-stone-500">Signed in as {viewer.name}{viewer.isDemo ? ' · demo' : ''}</div>}
      </div>
    </aside>
  )
}

/** Phone: a slim top bar (logo, theme) … */
function MobileTopBar() {
  const { viewer } = Route.useRouteContext()
  const signOut = useSignOut()
  return (
    <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-page/90 px-4 py-2 backdrop-blur md:hidden">
      <Logo />
      <div className="flex items-center gap-1">
        <ThemeToggle />
        {viewer && (
          <button onClick={signOut} aria-label="Sign out" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100">
            <LogOutIcon size={20} />
          </button>
        )}
      </div>
    </header>
  )
}

/** … and a bottom tab bar within thumb reach. */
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
