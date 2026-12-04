import NextLink from 'next/link'
import type { ComponentProps } from 'react'

/** Asks the server for the next screen only when it is tapped. ButtonLink reads the next mission ahead. */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />
}
