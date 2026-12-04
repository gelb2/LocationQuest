import { errorResponse, HttpError } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { signInUrl } from '@/shared/server/web-session/sign-in'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = webSignInConfig()
    if (!config) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    if (request.headers.get('origin') !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
    let location
    try {
      location = await signInUrl(config)
    } catch {
      location = '/?signin=retry'
    }
    return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
