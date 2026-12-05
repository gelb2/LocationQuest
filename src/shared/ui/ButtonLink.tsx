'use client'

import Link, { useLinkStatus } from 'next/link'
import type { ReactNode } from 'react'
import { cameraPage } from './camera-page'

function Pending() {
  return useLinkStatus().pending ? <span className="pending" aria-hidden="true" /> : null
}

/**
 * A link that looks like a button and shows that the next screen is on its way. The way to the next mission is read ahead.
 * The camera screens (a mission, the phone check) open as a new page, so the camera permission of that page applies.
 */
export function ButtonLink({ href, secondary, children }: { href: string; secondary?: boolean; children: ReactNode }) {
  if (cameraPage(href)) return <a className={secondary ? 'button secondary' : 'button'} href={href}>{children}</a>
  const mission = !secondary && /^\/runs\//u.test(href)
  return <Link className={secondary ? 'button secondary' : 'button'} href={href} prefetch={mission ? undefined : false}>{children}<Pending /></Link>
}
