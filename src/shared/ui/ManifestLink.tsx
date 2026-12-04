'use client'

import { usePathname } from 'next/navigation'

/** Asked for with the cookie, because the site may sit behind a sign-in. The operator pages are not an app to install. */
export function ManifestLink() {
  return !usePathname().startsWith('/admin') && <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
}
