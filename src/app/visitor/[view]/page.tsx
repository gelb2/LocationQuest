import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Home from '../../page'
import { readVisitorKey, shareMetadata } from '@/shared/server/share-card.mjs'
import { homeMetadata, siteDescription } from '@/shared/ui/site'

// The home of a visitor without a session, made on the first request and kept until visitors' data change or half an hour passes.
// The proxy marks such a request for `/` with the deployment and next.config.mjs rewrites it to /visitor/<deployment>-<language>;
// a request for this address itself gets 404 there.
// The preview card's language is part of that address, because a page made ahead cannot read the request.
// Made without a request: cookies, headers and the query read empty. [방문자 첫 화면](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
export const dynamic = 'force-static'
export const revalidate = 1800
// Each remake reads the database itself rather than the half-hour cache of visitors' rows, so the page is at most half an hour old.
export const fetchCache = 'force-no-store'
export const generateStaticParams = () => []

export async function generateMetadata({ params }: { params: Promise<{ view: string }> }): Promise<Metadata> {
  const key = readVisitorKey((await params).view)
  return { ...homeMetadata, description: siteDescription, ...shareMetadata(key?.tongue ?? 'en', !!key?.explicit) }
}

export default async function VisitorHome({ params }: { params: Promise<{ view: string }> }) {
  if (!readVisitorKey((await params).view)) notFound()
  return <Home searchParams={Promise.resolve({})} />
}
