import { publishedFile } from '@/features/manage-buildings/web.server'
import { errorResponse, HttpError } from '@/shared/http/response'

export const runtime = 'nodejs'

// Published building settings for the map. No sign-in and no database: the files come from the store, and a file named by its
// content is kept a year, the list one minute (src/proxy.ts leaves this path out of no-store).
export async function GET(_request: Request, { params }: { params: Promise<{ city: string; file: string[] }> }) {
  try {
    const { city, file } = await params
    const found = await publishedFile(city, file)
    if (!found) throw new HttpError(404, 'NOT_FOUND')
    const cache = found.hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=60'
    return new Response(new Uint8Array(found.bytes), { headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cache, 'Vercel-CDN-Cache-Control': cache, 'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
