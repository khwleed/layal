import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

/** Old address for the in-app masjid search; Discover now does this, with a map and filters. */
export const Route = createFileRoute('/masajid')({
  validateSearch: z.object({ q: z.string().optional() }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/discover', search: search.q ? { q: search.q } : {} })
  },
})
