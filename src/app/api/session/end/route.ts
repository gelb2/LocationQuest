import { errorResponse, HttpError } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { closeWebSession } from '@/shared/server/web-session/store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = webSignInConfig()
    if (!config) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    if (request.headers.get('origin') !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
    await closeWebSession(config)
    return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
