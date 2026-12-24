import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { returnPath } from '@/shared/server/web-session/return-path'
import { signInUrl } from '@/shared/server/web-session/sign-in'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    const config = webSignInConfig()
    if (!config) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    if (request.headers.get('origin') !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
    const search = new URL(request.url).searchParams
    const mode = search.get('mode')
    // Operators sign in on the operator site with a username (/admin/login), not through the participant's provider.
    if (mode !== null && mode !== 'link') throw new HttpError(400, 'INVALID_SIGN_IN_MODE')
    const link = mode === 'link' ? (await requireActor()).accountId : undefined
    let location
    try {
      location = await signInUrl(config, returnPath(search.get('next')), link)
    } catch {
      location = '/?signin=retry'
    }
    return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
