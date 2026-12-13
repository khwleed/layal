import { createFileRoute, redirect } from '@tanstack/react-router'

/** Old address for setting up a masjid; the guided flow now lives at /setup. */
export const Route = createFileRoute('/admin/new')({
  beforeLoad: () => {
    throw redirect({ to: '/setup' })
  },
})
