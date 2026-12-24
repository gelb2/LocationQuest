import { publishedCopy } from '@/features/manage-argos-copy/web.server'
import { errorResponse } from '@/shared/http/response'
import { sameTag } from '@/shared/http/same-tag.mjs'

export const runtime = 'nodejs'

// The ticker copy the game reads while it loads. No sign-in and no database: the published file from the store, kept one minute
// (src/proxy.ts leaves this path out of no-store).
export async function GET(request: Request) {
  try {
    const found = await publishedCopy()
    const headers = { 'Cache-Control': 'public, max-age=60', 'Vercel-CDN-Cache-Control': 'public, max-age=60', ETag: found.tag,
      'X-Content-Type-Options': 'nosniff' }
    if (sameTag(request.headers.get('if-none-match'), found.tag)) return new Response(null, { status: 304, headers })
    return new Response(new Uint8Array(found.bytes), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })
  } catch (error) {
    return errorResponse(error)
  }
}
