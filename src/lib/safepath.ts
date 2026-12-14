/**
 * The one check for "send the browser to this path": only same-site paths, never another site.
 * Used for ?redirect=, ?next= and the Quran ID return paths, on the server and in the browser.
 */
export function safePath(r: string | null | undefined, fallback = '/'): string {
  // Browsers drop tabs and newlines inside URLs and treat "\" as "/", so "/\t/evil.com" or "/\evil.com" would become
  // "//evil.com": refuse control characters and backslashes outright.
  if (!r || /[\x00-\x1f\x7f\\]/.test(r) || !r.startsWith('/') || r.startsWith('//')) return fallback
  const u = new URL(r, 'http://same-origin.invalid')
  if (u.origin !== 'http://same-origin.invalid') return fallback
  // Check the normalised result too: "/.//evil.com" and "/a/..//evil.com" both come out as "//evil.com".
  const out = u.pathname + u.search + u.hash
  if (!out.startsWith('/') || out.startsWith('//')) return fallback
  return out
}
