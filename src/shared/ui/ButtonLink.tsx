'use client'

import Link, { useLinkStatus } from 'next/link'
import type { ReactNode } from 'react'

function Pending() {
  return useLinkStatus().pending ? <span className="pending" aria-hidden="true" /> : null
}

/** A link that looks like a button and shows that the next screen is on its way. The way to the next mission is read ahead. */
export function ButtonLink({ href, secondary, children }: { href: string; secondary?: boolean; children: ReactNode }) {
  const mission = !secondary && /^\/(runs|quests)\//u.test(href)
  return <Link className={secondary ? 'button secondary' : 'button'} href={href} prefetch={mission ? undefined : false}>{children}<Pending /></Link>
}
